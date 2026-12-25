//! Only for the branch that measures: switches from `TERAX_LAT` and the moment
//! of each step between a key and its pixels, on the clock of the whole system.
use std::fmt::Write;
use std::sync::{Mutex, OnceLock};

fn flags() -> &'static str {
    static FLAGS: OnceLock<String> = OnceLock::new();
    FLAGS.get_or_init(|| std::env::var("TERAX_LAT").unwrap_or_default())
}

pub(super) fn on(name: &str) -> bool {
    flags().split(',').any(|flag| flag == name)
}

/// Microseconds of the counter that Stopwatch also reads.
pub(super) fn now_us() -> i64 {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::Performance::{
            QueryPerformanceCounter, QueryPerformanceFrequency,
        };
        static FREQUENCY: OnceLock<i64> = OnceLock::new();
        let frequency = *FREQUENCY.get_or_init(|| {
            let mut value = 0;
            unsafe { QueryPerformanceFrequency(&mut value) };
            value.max(1)
        });
        let mut ticks = 0;
        unsafe { QueryPerformanceCounter(&mut ticks) };
        (i128::from(ticks) * 1_000_000 / i128::from(frequency)) as i64
    }
    #[cfg(not(windows))]
    {
        static START: OnceLock<std::time::Instant> = OnceLock::new();
        START
            .get_or_init(std::time::Instant::now)
            .elapsed()
            .as_micros() as i64
    }
}

static MARKS: Mutex<String> = Mutex::new(String::new());

pub(super) fn mark(stage: &str, value: usize) {
    if on("trace") {
        let at = now_us();
        let _ = writeln!(MARKS.lock().unwrap(), "{at} {stage} {value}");
    }
}

/// The page asks for the switches and the clock, and hands in its own marks.
#[tauri::command]
pub fn pty_latency_trace(marks: String) -> (i64, String) {
    let now = now_us();
    if !marks.is_empty() {
        let mut all = MARKS.lock().unwrap();
        all.push_str(&marks);
        if let Ok(path) = std::env::var("TERAX_LAT_FILE") {
            use std::io::Write;
            if let Ok(mut file) = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(path)
            {
                let _ = file.write_all(all.as_bytes());
                all.clear();
            }
        }
    }
    (now, flags().to_owned())
}
