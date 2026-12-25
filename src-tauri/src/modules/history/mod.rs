mod index;
mod parse;

use index::{HistoryIndex, Shells, ANY, POSIX, POWERSHELL};
use parse::{dated, demetafy, parse_bash, parse_fish, parse_powershell, parse_zsh};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

struct Loaded {
    index: HistoryIndex,
    /// When each history file was saved, as it was read.
    saved: [Option<SystemTime>; SOURCES],
    /// What ran in block tabs since the start, which may be in no file yet.
    recorded: Vec<(String, i64, Shells)>,
}

#[derive(Default)]
struct Inner {
    index: Mutex<Option<Loaded>>,
    /// Flips once the (slow) first build has finished; later calls are cheap
    /// enough to answer without leaving the async worker.
    ready: AtomicBool,
    /// PATH executables, scanned only when command-name completion asks.
    path_cmds: OnceLock<Vec<String>>,
}

#[derive(Default, Clone)]
pub struct HistoryState(Arc<Inner>);

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

type Parser = fn(&[u8]) -> Vec<(String, i64)>;
const SOURCES: usize = 4;

fn text(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}

fn sources() -> [(Option<PathBuf>, Shells, Parser); SOURCES] {
    let home = dirs::home_dir();
    [
        (zsh_histfile(home.as_ref()), POSIX, |b| {
            parse_zsh(&text(&demetafy(b)))
        }),
        (home.as_ref().map(|h| h.join(".bash_history")), POSIX, |b| {
            parse_bash(&text(b))
        }),
        (fish_histfile(home.as_ref()), POSIX, |b| {
            parse_fish(&text(b))
        }),
        (powershell_histfile(), POWERSHELL, |b| {
            parse_powershell(&text(b))
        }),
    ]
}

fn saved_at(path: &Option<PathBuf>) -> Option<SystemTime> {
    std::fs::metadata(path.as_ref()?).ok()?.modified().ok()
}

impl Loaded {
    fn read(recorded: Vec<(String, i64, Shells)>) -> Self {
        let mut all = recorded.clone();
        let saved = sources().map(|(path, shells, parse)| {
            let saved = saved_at(&path)?;
            let bytes = std::fs::read(path?).ok()?;
            let at = saved
                .duration_since(UNIX_EPOCH)
                .map_or(0, |time| time.as_secs() as i64);
            all.extend(
                dated(parse(&bytes), at)
                    .into_iter()
                    .map(|(command, time)| (command, time, shells)),
            );
            Some(saved)
        });
        Self {
            index: HistoryIndex::build(all),
            saved,
            recorded,
        }
    }

    /// Other terminals, and other programs, add to the same files.
    fn refresh(&mut self) {
        if sources().map(|(path, ..)| saved_at(&path)) != self.saved {
            *self = Self::read(std::mem::take(&mut self.recorded));
        }
    }
}

/// Without a shell that is known, everything.
fn shells(program: Option<&str>) -> Shells {
    let name = program
        .and_then(|p| p.rsplit(['/', '\\']).next())
        .unwrap_or_default()
        .to_ascii_lowercase();
    match name.trim_end_matches(".exe") {
        "powershell" | "pwsh" => POWERSHELL,
        "bash" | "zsh" | "sh" | "fish" => POSIX,
        _ => ANY,
    }
}

/// Where PSReadLine keeps the history that Windows PowerShell and PowerShell 7
/// share.
fn powershell_histfile() -> Option<PathBuf> {
    let base = if cfg!(windows) {
        dirs::data_dir()?.join("Microsoft/Windows/PowerShell")
    } else {
        dirs::data_dir()?.join("powershell")
    };
    Some(base.join("PSReadLine/ConsoleHost_history.txt"))
}

fn zsh_histfile(home: Option<&PathBuf>) -> Option<PathBuf> {
    if let Ok(p) = std::env::var("HISTFILE") {
        let pb = PathBuf::from(p);
        if pb.exists() {
            return Some(pb);
        }
    }
    home.map(|h| h.join(".zsh_history"))
}

fn fish_histfile(home: Option<&PathBuf>) -> Option<PathBuf> {
    if let Ok(data) = std::env::var("XDG_DATA_HOME") {
        let pb = PathBuf::from(data).join("fish/fish_history");
        if pb.exists() {
            return Some(pb);
        }
    }
    home.map(|h| h.join(".local/share/fish/fish_history"))
}

fn scan_path() -> Vec<String> {
    use std::collections::HashSet;
    let mut set: HashSet<String> = HashSet::new();
    if let Ok(path) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path) {
            let Ok(rd) = std::fs::read_dir(&dir) else {
                continue;
            };
            for entry in rd.flatten() {
                if entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                    continue;
                }
                if is_executable(&entry) {
                    if let Some(name) = entry.file_name().to_str() {
                        set.insert(command_name(name).to_string());
                    }
                }
            }
        }
    }
    let mut v: Vec<String> = set.into_iter().collect();
    v.sort();
    v
}

/// Windows runs `git.exe` as `git`, and that is what people type.
fn command_name(file: &str) -> &str {
    match file.rsplit_once('.') {
        Some((name, extension)) if cfg!(windows) && !extension.eq_ignore_ascii_case("ps1") => name,
        _ => file,
    }
}

#[cfg(unix)]
fn is_executable(entry: &std::fs::DirEntry) -> bool {
    use std::os::unix::fs::PermissionsExt;
    entry
        .metadata()
        .map(|m| m.permissions().mode() & 0o111 != 0)
        .unwrap_or(false)
}

#[cfg(windows)]
fn is_executable(entry: &std::fs::DirEntry) -> bool {
    match entry.file_name().to_str() {
        Some(name) => {
            let lower = name.to_ascii_lowercase();
            [".exe", ".cmd", ".bat", ".com", ".ps1"]
                .iter()
                .any(|e| lower.ends_with(e))
        }
        None => false,
    }
}

impl HistoryState {
    pub(crate) fn list(&self, query: &str, limit: usize) -> Vec<String> {
        self.with_index(|i| i.list(query, limit, ANY))
    }

    fn with_loaded<T>(&self, f: impl FnOnce(&mut Loaded) -> T) -> T {
        let mut guard = self.0.index.lock().unwrap_or_else(|e| e.into_inner());
        let loaded = guard.get_or_insert_with(|| Loaded::read(Vec::new()));
        self.0.ready.store(true, Ordering::Release);
        f(loaded)
    }

    fn with_index<T>(&self, f: impl FnOnce(&HistoryIndex) -> T) -> T {
        self.with_loaded(|loaded| f(&loaded.index))
    }

    fn path_commands(&self) -> &[String] {
        self.0.path_cmds.get_or_init(scan_path)
    }

    /// Whether a query can be answered without a slow first-time build.
    fn is_warm(&self, needs_path: bool) -> bool {
        self.0.ready.load(Ordering::Acquire) && (!needs_path || self.0.path_cmds.get().is_some())
    }
}

/// The first call parses every history file; once warm, queries are
/// microseconds and run inline instead of paying for a pool hop per keystroke.
async fn run<T, F>(state: &HistoryState, needs_path: bool, work: F) -> Option<T>
where
    T: Send + 'static,
    F: FnOnce(&HistoryState) -> T + Send + 'static,
{
    if state.is_warm(needs_path) {
        return Some(work(state));
    }
    let state = state.clone();
    tauri::async_runtime::spawn_blocking(move || work(&state))
        .await
        .ok()
}

#[tauri::command]
#[specta::specta]
pub async fn history_suggest(
    state: tauri::State<'_, HistoryState>,
    line: String,
    shell: Option<String>,
) -> Result<Option<String>, String> {
    Ok(run(state.inner(), false, move |s| {
        s.with_index(|i| i.suggest(&line, shells(shell.as_deref())))
    })
    .await
    .flatten())
}

#[tauri::command]
#[specta::specta]
pub async fn history_commands(
    state: tauri::State<'_, HistoryState>,
    prefix: String,
    limit: Option<usize>,
) -> Result<Vec<String>, String> {
    Ok(run(state.inner(), true, move |s| {
        // Warm the index first so the PATH scan is the only cold cost left.
        s.with_index(|_| ());
        let path = s.path_commands();
        s.with_index(|i| i.complete_commands(path, &prefix, limit.unwrap_or(50)))
    })
    .await
    .unwrap_or_default())
}

#[tauri::command]
#[specta::specta]
pub async fn history_list(
    state: tauri::State<'_, HistoryState>,
    query: String,
    limit: Option<usize>,
    shell: Option<String>,
) -> Result<Vec<String>, String> {
    // It may read the files again, so it never runs on the async worker.
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        state.with_loaded(|loaded| {
            // The list opens with an empty query.
            if query.is_empty() {
                loaded.refresh();
            }
            let shells = shells(shell.as_deref());
            loaded.index.list(&query, limit.unwrap_or(200), shells)
        })
    })
    .await
    .map_err(|e| e.to_string())
}

// Called on every accepted command so in-memory history stays hot without a
// re-read. Only ever fed prompt-mode commands, never raw running-mode input,
// so passwords typed into a running command never enter history.
#[tauri::command]
#[specta::specta]
pub async fn history_record(
    state: tauri::State<'_, HistoryState>,
    command: String,
    shell: Option<String>,
) -> Result<(), String> {
    run(state.inner(), false, move |s| {
        s.with_loaded(|loaded| {
            let (time, shells) = (now(), shells(shell.as_deref()));
            loaded.index.record(&command, time, shells);
            loaded
                .recorded
                .push((command.trim().to_owned(), time, shells));
        })
    })
    .await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_shell_is_known_by_its_program() {
        assert_eq!(
            shells(Some(r"C:\Program Files\PowerShell\7\pwsh.EXE")),
            POWERSHELL
        );
        assert_eq!(shells(Some("powershell.exe")), POWERSHELL);
        assert_eq!(shells(Some(r"C:\Program Files\Git\bin\bash.exe")), POSIX);
        assert_eq!(shells(Some("/usr/bin/zsh")), POSIX);
        assert_eq!(shells(Some("cmd.exe")), ANY);
        assert_eq!(shells(None), ANY);
    }

    #[test]
    fn only_cold_builds_leave_the_async_worker() {
        let state = HistoryState::default();
        assert!(!state.is_warm(false), "nothing parsed yet");
        state.0.ready.store(true, Ordering::Release);
        assert!(state.is_warm(false));
        assert!(
            !state.is_warm(true),
            "command-name completion also needs the PATH scan"
        );
        state.0.path_cmds.set(Vec::new()).unwrap();
        assert!(state.is_warm(true));
    }
}
