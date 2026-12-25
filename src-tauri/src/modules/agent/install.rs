//! Installs or updates an agent with the command of its own documentation, for
//! a person who pressed the button that shows it.
use super::status;
use crate::modules::proc::capture;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;
use tauri::Emitter;

/// A slow connection still gets its download.
const TIMEOUT: Duration = Duration::from_secs(15 * 60);
const OUTPUT: usize = 256 * 1024;
const REASON_LINES: usize = 6;

#[derive(serde::Deserialize, specta::Type, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum InstallAction {
    Install,
    Update,
}

/// The same text as in `install.ts`, which shows it. Never built from input.
fn command(agent: &str, action: InstallAction, windows: bool) -> Option<&'static str> {
    use InstallAction::{Install, Update};
    Some(match (agent, action, windows) {
        ("claude", Install, true) => "irm https://claude.ai/install.ps1 | iex",
        ("claude", Install, false) => "curl -fsSL https://claude.ai/install.sh | bash",
        ("claude", Update, _) => "claude update",
        ("codex", Install, true) => "npm install -g @openai/codex",
        ("codex", Update, true) => "npm install -g @openai/codex@latest",
        ("codex", _, false) => "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
        _ => return None,
    })
}

#[cfg(windows)]
fn shell(line: &str) -> Command {
    // The progress bar slows a download down a lot and is not shown anyway.
    // npm's own launchers are scripts, which the default policy refuses.
    let script = format!(
        "$ProgressPreference='SilentlyContinue'; $ErrorActionPreference='Stop'; \
         [Net.ServicePointManager]::SecurityProtocol = \
         [Net.ServicePointManager]::SecurityProtocol -bor 3072; \
         try {{ [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false }} catch {{}}; \
         {line}; exit $LASTEXITCODE"
    );
    let mut cmd = Command::new("powershell.exe");
    cmd.args(["-NoLogo", "-NoProfile", "-NonInteractive"])
        .args(["-ExecutionPolicy", "Bypass", "-Command", &script]);
    cmd
}

#[cfg(unix)]
fn shell(line: &str) -> Command {
    let mut cmd = Command::new("/bin/sh");
    cmd.args(["-c", line]);
    cmd
}

fn run(line: &str, home: &Path, timeout: Duration) -> Result<String, String> {
    let mut cmd = shell(line);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .current_dir(home)
        .envs(crate::modules::lsp::env::server_env_overlay().iter())
        .env("NO_COLOR", "1");
    let out = capture::run(
        &mut cmd,
        timeout,
        capture::Limits {
            stdout: OUTPUT,
            stderr: OUTPUT,
            stop_on_stdout_cap: false,
        },
    )
    .map_err(|error| format!("Could not start the command. {error}"))?;
    let (said, failed) = (reason(&out.stdout), reason(&out.stderr));
    if out.timed_out {
        return Err("The command took too long and was stopped. Parts of it may still run.".into());
    }
    if out.exit_code != Some(0) {
        let why = if failed.is_empty() { said } else { failed };
        return Err(if why.is_empty() {
            "The command failed without a message.".into()
        } else {
            why
        });
    }
    Ok(if said.is_empty() { failed } else { said })
}

/// The end of what a command wrote, without colours and redrawn lines.
fn reason(output: &[u8]) -> String {
    let text = String::from_utf8_lossy(output);
    let mut plain = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '\u{1b}' => {
                if chars.next_if_eq(&'[').is_some() {
                    for c in chars.by_ref() {
                        if ('@'..='~').contains(&c) {
                            break;
                        }
                    }
                }
            }
            '\r' => plain.push('\n'),
            c if c == '\n' || !c.is_control() => plain.push(c),
            _ => {}
        }
    }
    let lines: Vec<_> = plain
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    lines[lines.len().saturating_sub(REASON_LINES)..].join("\n")
}

/// Success of the command is not enough: an agent of a package manager answers
/// that it is up to date while the version that is needed is not there yet.
fn verdict(found: status::Availability, said: &str) -> Result<(), String> {
    let still = match found {
        status::Availability::Missing => {
            "The command finished, but the agent is not found yet. Open Warp_Alt again."
        }
        status::Availability::Old => {
            "The command finished, but the version is still too old. Update it the way it was installed."
        }
        _ => return Ok(()),
    };
    Err(if said.is_empty() {
        still.into()
    } else {
        format!("{still}\n{said}")
    })
}

#[tauri::command]
#[specta::specta]
pub async fn settings_agent_install(
    app: tauri::AppHandle,
    agent: String,
    action: InstallAction,
) -> Result<(), String> {
    /// npm and the installers do not expect a second one beside them.
    static ONE: Mutex<()> = Mutex::new(());
    crate::modules::fs::blocking(move || {
        let line = command(&agent, action, cfg!(windows)).ok_or("Unknown agent.")?;
        let home = dirs::home_dir().ok_or("Could not find the home folder.")?;
        let _one = ONE.lock().unwrap_or_else(PoisonError::into_inner);
        let done = run(line, &home, TIMEOUT);
        status::forget();
        let _ = app.emit("terax:agent-setup-changed", &agent);
        verdict(status::availability(&agent), &done?)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use status::Availability;

    const LONG: Duration = Duration::from_secs(60);

    #[test]
    fn runs_what_the_window_shows() {
        let shown = include_str!("../../../../web/src/features/settings/agents/install.ts");
        for agent in ["claude", "codex"] {
            for action in [InstallAction::Install, InstallAction::Update] {
                for windows in [true, false] {
                    let line = command(agent, action, windows).unwrap();
                    assert!(shown.contains(&format!("\"{line}\"")), "{line}");
                }
            }
        }
        assert!(command("claude; calc", InstallAction::Update, true).is_none());
    }

    #[test]
    fn reports_the_output_and_the_reason_of_a_failure() {
        let home = tempfile::tempdir().unwrap();
        assert_eq!(run("echo done", home.path(), LONG).unwrap(), "done");
        let fail = if cfg!(windows) {
            "cmd /c 'echo no space 1>&2& exit 3'"
        } else {
            "echo no space >&2; exit 3"
        };
        assert_eq!(run(fail, home.path(), LONG).unwrap_err(), "no space");
        // PowerShell itself does not end with an error for this.
        let unknown = run("surely-not-a-command", home.path(), LONG).unwrap_err();
        assert!(unknown.contains("surely-not-a-command"), "{unknown}");
    }

    #[test]
    fn stops_a_command_that_never_ends() {
        let home = tempfile::tempdir().unwrap();
        let wait = if cfg!(windows) {
            "Start-Sleep 60"
        } else {
            "sleep 60"
        };
        let error = run(wait, home.path(), Duration::from_millis(300)).unwrap_err();
        assert!(error.contains("too long"), "{error}");
    }

    #[test]
    fn keeps_the_last_lines_without_colours() {
        let output = b"1\n2\n3\n4\n5\n\n10%\r99%\r\n\x1b[31mBroken\x1b[0m\n";
        assert_eq!(reason(output), "3\n4\n5\n10%\n99%\nBroken");
    }

    #[test]
    fn a_finished_command_that_changed_nothing_is_no_success() {
        assert!(verdict(Availability::Ready, "").is_ok());
        let old = verdict(Availability::Old, "Claude is up to date!").unwrap_err();
        assert!(old.contains("still too old") && old.ends_with("up to date!"));
        assert!(verdict(Availability::Missing, "").is_err());
    }
}
