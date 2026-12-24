//! A level-triggered wakeup for the hub thread. Producers (PTY readers, the
//! protocol handler) call [`Wake::poke`] after changing state; the hub calls
//! [`Wake::wait`] with the next deadline. A poke is never lost: it either lands
//! before the hub's check under the lock, or the hub is already parked and gets
//! the notification.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

#[cfg(windows)]
use precise::Signal;
#[cfg(not(windows))]
use shared::Signal;

#[derive(Default)]
pub(super) struct Wake {
    dirty: AtomicBool,
    signal: Signal,
}

impl Wake {
    pub fn poke(&self) {
        // A poke already in flight covers this one: the hub drains all state
        // after it clears `dirty`, and our state change precedes this swap.
        if !self.dirty.swap(true, Ordering::AcqRel) {
            self.signal.notify();
        }
    }

    /// Parks until poked or `timeout` elapses; `None` parks until poked. A
    /// poke that arrived since the last call returns immediately.
    pub fn wait(&self, timeout: Option<Duration>) {
        self.signal.wait(&self.dirty, timeout);
    }
}

#[cfg(not(windows))]
mod shared {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Condvar, Mutex, PoisonError};
    use std::time::Duration;

    #[derive(Default)]
    pub struct Signal {
        lock: Mutex<()>,
        changed: Condvar,
    }

    impl Signal {
        pub fn notify(&self) {
            drop(self.lock.lock().unwrap_or_else(PoisonError::into_inner));
            self.changed.notify_one();
        }

        pub fn wait(&self, dirty: &AtomicBool, timeout: Option<Duration>) {
            let guard = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
            if dirty.swap(false, Ordering::AcqRel) {
                return;
            }
            let _guard = match timeout {
                Some(timeout) => {
                    self.changed
                        .wait_timeout(guard, timeout)
                        .unwrap_or_else(PoisonError::into_inner)
                        .0
                }
                None => self
                    .changed
                    .wait(guard)
                    .unwrap_or_else(PoisonError::into_inner),
            };
            dirty.store(false, Ordering::Release);
        }
    }
}

/// Windows ends an ordinary timed wait on its 15.6 ms clock, which turned the
/// 4 ms an echo waits here into a whole frame. A high-resolution timer keeps
/// the deadline without speeding up the clock of the process.
#[cfg(windows)]
mod precise {
    use std::ptr::null;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::{Duration, Instant};
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, WAIT_OBJECT_0};
    use windows_sys::Win32::System::Threading::{
        CreateEventW, CreateWaitableTimerExW, SetEvent, SetWaitableTimer, WaitForMultipleObjects,
        CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, INFINITE, TIMER_ALL_ACCESS,
    };

    pub struct Signal {
        event: HANDLE,
        /// Null before Windows 10 1803, where the ordinary clock has to do.
        timer: HANDLE,
    }

    // Both handles are kernel objects that any thread may use.
    unsafe impl Send for Signal {}
    unsafe impl Sync for Signal {}

    impl Default for Signal {
        fn default() -> Self {
            let event = unsafe { CreateEventW(null(), 0, 0, null()) };
            assert!(!event.is_null(), "no event for the terminal hub");
            let coarse = std::env::var("WARP_ALT_EXP").is_ok_and(|v| v.contains("coarse"));
            let timer = if coarse { std::ptr::null_mut() } else { unsafe {
                CreateWaitableTimerExW(
                    null(),
                    null(),
                    CREATE_WAITABLE_TIMER_HIGH_RESOLUTION,
                    TIMER_ALL_ACCESS,
                )
            } };
            Self { event, timer }
        }
    }

    impl Drop for Signal {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.event);
                if !self.timer.is_null() {
                    CloseHandle(self.timer);
                }
            }
        }
    }

    impl Signal {
        pub fn notify(&self) {
            unsafe { SetEvent(self.event) };
        }

        pub fn wait(&self, dirty: &AtomicBool, timeout: Option<Duration>) {
            let deadline = timeout.map(|timeout| Instant::now() + timeout);
            // The event of a poke that was already seen can still be set, so
            // only `dirty` or the deadline ends the wait.
            while !dirty.swap(false, Ordering::AcqRel) {
                let left = deadline.map(|at| at.saturating_duration_since(Instant::now()));
                if left == Some(Duration::ZERO) {
                    return;
                }
                self.park(left);
            }
        }

        fn park(&self, left: Option<Duration>) {
            let handles = [self.event, self.timer];
            let mut count = 1;
            let mut millis = INFINITE;
            if let Some(left) = left {
                // Negative means from now, in steps of 100 ns.
                let due = -(i64::try_from(left.as_nanos() / 100).unwrap_or(i64::MAX)).max(1);
                if !self.timer.is_null()
                    && unsafe { SetWaitableTimer(self.timer, &due, 0, None, null(), 0) } != 0
                {
                    count = 2;
                } else {
                    millis = u32::try_from(left.as_millis() + 1).unwrap_or(INFINITE - 1);
                }
            }
            let woke = unsafe { WaitForMultipleObjects(count, handles.as_ptr(), 0, millis) };
            debug_assert!(woke == WAIT_OBJECT_0 || count == 2 || millis != INFINITE);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use std::thread;
    use std::time::Instant;

    #[test]
    fn a_poke_before_the_wait_is_not_lost() {
        let wake = Wake::default();
        wake.poke();
        let start = Instant::now();
        wake.wait(Some(Duration::from_secs(5)));
        assert!(start.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn a_poke_wakes_a_parked_waiter() {
        let wake = Arc::new(Wake::default());
        let waiter = {
            let wake = wake.clone();
            thread::spawn(move || {
                let start = Instant::now();
                wake.wait(None);
                start.elapsed()
            })
        };
        thread::sleep(Duration::from_millis(30));
        wake.poke();
        assert!(waiter.join().unwrap() < Duration::from_secs(2));
    }

    #[test]
    fn the_wait_times_out_without_a_poke() {
        let wake = Wake::default();
        let start = Instant::now();
        wake.wait(Some(Duration::from_millis(20)));
        assert!(start.elapsed() >= Duration::from_millis(15));
        // And the next poke is not swallowed by the earlier timeout.
        wake.poke();
        wake.wait(Some(Duration::from_secs(5)));
    }

    #[test]
    fn repeated_pokes_coalesce_into_one_wakeup() {
        let wake = Wake::default();
        for _ in 0..1000 {
            wake.poke();
        }
        wake.wait(Some(Duration::from_secs(5)));
        let start = Instant::now();
        wake.wait(Some(Duration::from_millis(20)));
        assert!(start.elapsed() >= Duration::from_millis(15));
    }

    // One clock step of Windows is 15.6 ms; the hub counts on far less.
    #[test]
    fn a_short_wait_does_not_last_a_whole_frame() {
        let wake = Wake::default();
        let mut waits: Vec<_> = (0..21)
            .map(|_| {
                let start = Instant::now();
                wake.wait(Some(Duration::from_millis(4)));
                start.elapsed()
            })
            .collect();
        waits.sort();
        assert!(waits[0] >= Duration::from_micros(3900), "{waits:?}");
        assert!(waits[10] < Duration::from_millis(9), "{waits:?}");
    }
}
