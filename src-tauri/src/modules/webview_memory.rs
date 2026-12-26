//! Asks WebView2 to give memory back: what it can while nobody sees the window,
//! and the garbage of the page once a terminal has gone quiet. The page goes on
//! working, so terminals and agents do not notice.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Manager, Webview, WebviewWindow};
use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2, ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
};
use windows_core::{w, Interface};

use super::pty::PtyState;

static LOW: AtomicBool = AtomicBool::new(false);

const LOOK_EVERY: Duration = Duration::from_secs(5);
/// Less than this between two looks is a prompt or some typing.
const QUIET_BYTES: u64 = 64 * 1024;
/// Every answer with terminal output leaves garbage in the page. Its collector
/// runs when the page asks for memory, and one that is idle does not ask.
const WORTH_BYTES: u64 = 1024 * 1024;

/// When to collect, from how much the terminals have sent to the page so far.
#[derive(Default)]
struct Tidy {
    seen: u64,
    /// None until the first time, which takes away what starting left.
    collected: Option<u64>,
}

impl Tidy {
    fn look(&mut self, sent: u64) -> bool {
        let quiet = sent.saturating_sub(self.seen) < QUIET_BYTES;
        self.seen = sent;
        let worth = match self.collected {
            Some(collected) => sent.saturating_sub(collected) >= WORTH_BYTES,
            None => sent > 0,
        };
        if quiet && worth {
            self.collected = Some(sent);
        }
        quiet && worth
    }
}

pub(crate) fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut tidy = Tidy::default();
        let mut ticks = tokio::time::interval(LOOK_EVERY);
        ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            ticks.tick().await;
            if tidy.look(app.state::<PtyState>().sent_bytes()) {
                if let Some(main) = app.get_webview_window("main") {
                    collect(&main);
                }
            }
        }
    });
}

/// Stops the page for 15 to 40 ms, which is why it waits for a quiet moment.
fn collect(main: &WebviewWindow) {
    with_page(main, "collect the garbage of the page", |page| unsafe {
        page.CallDevToolsProtocolMethod(
            w!("HeapProfiler.collectGarbage"),
            w!("{}"),
            &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_, _| Ok(()))),
        )
    });
}

fn with_page(
    main: &WebviewWindow,
    what: &'static str,
    act: impl FnOnce(&ICoreWebView2) -> windows_core::Result<()> + Send + 'static,
) {
    let asked = main.with_webview(move |webview| {
        let done = unsafe { webview.controller().CoreWebView2() }.and_then(|page| act(&page));
        if let Err(error) = done {
            log::warn!("Could not {what}: {error}");
        }
    });
    if let Err(error) = asked {
        log::warn!("Could not {what}: {error}");
    }
}

/// Windows says that a window was minimized or restored as a change of size.
/// WebView2 does not notice by itself, and the page would go on drawing.
pub(crate) fn resized(app: &AppHandle, label: &str) {
    if label != "main" {
        return;
    }
    let Some(main) = app.get_webview_window(label) else {
        return;
    };
    let minimized = main.is_minimized().unwrap_or(false);
    // One that is put away may change its size too, and still nobody sees it.
    if minimized == LOW.load(Ordering::Relaxed) || !main.is_visible().unwrap_or(true) {
        return;
    }
    let page = AsRef::<Webview>::as_ref(&main);
    if minimized {
        let _ = page.hide();
        set_low(&main, true);
    } else {
        set_low(&main, false);
        let _ = page.show();
        // The window got the keyboard while its page could not take it.
        if main.is_focused().unwrap_or(false) {
            let _ = page.set_focus();
        }
    }
}

pub(crate) fn set_low(main: &WebviewWindow, low: bool) {
    if LOW.swap(low, Ordering::Relaxed) == low {
        return;
    }
    let level = if low {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
    } else {
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
    };
    // A WebView2 from before 2023 does not have it.
    with_page(
        main,
        "change how much memory the page may use",
        move |page| unsafe {
            page.cast::<ICoreWebView2_19>()?
                .SetMemoryUsageTargetLevel(level)
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    const MB: u64 = 1024 * 1024;

    #[test]
    fn collects_once_after_the_start_and_then_after_much_output() {
        let mut tidy = Tidy::default();
        assert!(!tidy.look(0), "no terminal has drawn yet");
        assert!(tidy.look(9_000));
        assert!(!tidy.look(9_000));
        assert!(!tidy.look(20_000), "typing is not worth it");
        assert!(!tidy.look(30 * MB), "output is still coming");
        assert!(!tidy.look(60 * MB));
        assert!(tidy.look(60 * MB + 10));
        assert!(!tidy.look(60 * MB + 20));
    }

    #[test]
    fn little_by_little_adds_up() {
        let mut tidy = Tidy::default();
        assert!(tidy.look(1));
        let times = (1..=64).filter(|n| tidy.look(1 + n * 32 * 1024)).count();
        assert_eq!(times, 2);
    }
}
