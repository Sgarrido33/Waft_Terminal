//! Until 2026 this app was called Warp_Alt, and inside Terax. The first start of
//! Waft copies the settings, sessions and agent setup that Warp_Alt left on the
//! computer. It never moves or deletes them, so going back stays possible.
use std::fs::{self, File, TryLockError};
use std::io::{self, Write};
use std::path::Path;

use serde_json::Value;

const OLD: &str = "io.github.sgarrido33.warpalt";
const OLD_LOCK: &str = ".terax.lock";
/// The address of the copy that ran last, the program itself and files of the
/// web view that it makes again.
const LEFT_BEHIND: &[&str] = &[
    OLD_LOCK,
    crate::instance::ENDPOINT,
    "setup.lock",
    "terax",
    "logs",
    "lockfile",
    "Cache",
    "Code Cache",
    "GPUCache",
    "DawnCache",
    "DawnGraphiteCache",
    "DawnWebGPUCache",
    "GrShaderCache",
    "GraphiteDawnCache",
    "ShaderCache",
    "Crashpad",
];

#[derive(Debug, PartialEq)]
pub(crate) enum Blocked {
    /// Warp_Alt still runs, and may still save.
    Open,
    Failed(String),
}

impl Blocked {
    pub(crate) fn text(&self) -> String {
        match self {
            Self::Open => {
                "Warp_Alt, the old name of Waft, is still open. Quit it first, then start Waft."
                    .into()
            }
            Self::Failed(why) => format!(
                "Waft could not copy your settings from Warp_Alt. They are still where they were. \
                 Start Waft again to retry.\n\n{why}"
            ),
        }
    }
}

/// `roaming` and `local` are the folders that hold the data of every app.
pub(crate) fn adopt(roaming: &Path, local: &Path, new: &str) -> Result<(), Blocked> {
    let old = roaming.join(OLD);
    let target = roaming.join(new);
    if !old.is_dir() || target.exists() {
        return Ok(());
    }
    // Held until everything is copied, so Warp_Alt cannot start meanwhile.
    let lock = File::open(old.join(OLD_LOCK)).ok();
    if lock
        .as_ref()
        .is_some_and(|lock| matches!(lock.try_lock(), Err(TryLockError::WouldBlock)))
    {
        return Err(Blocked::Open);
    }
    // These two only hold what the next start can do without: the width of the
    // sidebar and the like, and how to undo the setup of the agents.
    if local != roaming {
        report(copy_folder(&local.join(OLD), &local.join(new)));
    }
    report(adopt_agent_setup(local, new));
    // The settings go last: once they are there, nothing is copied again.
    copy_folder(&old, &target).map_err(|e| Blocked::Failed(e.to_string()))
}

fn report(result: io::Result<()>) {
    if let Err(error) = result {
        eprintln!("Waft could not copy everything from Warp_Alt: {error}");
    }
}

/// The receipts name their backups by full path.
fn adopt_agent_setup(local: &Path, new: &str) -> io::Result<()> {
    let target = local.join("Waft/bridges").join(new);
    if target.exists() {
        return Ok(());
    }
    copy_folder(&local.join("Warp_Alt/bridges").join(OLD), &target)?;
    for agent in ["claude", "codex"] {
        let path = target.join(format!("{agent}.receipt"));
        let Ok(text) = fs::read_to_string(&path) else {
            continue;
        };
        let mut records: Value = serde_json::from_str(&text)?;
        for backup in records
            .as_array_mut()
            .into_iter()
            .flatten()
            .filter_map(|record| record.get_mut("backup"))
        {
            let name = backup
                .as_str()
                .and_then(|path| path.rsplit(['/', '\\']).next())
                .map(|name| target.join("backups").join(name));
            if let Some(name) = name {
                *backup = serde_json::to_value(name)?;
            }
        }
        fs::write(&path, records.to_string())?;
    }
    Ok(())
}

/// All of it or nothing: a copy that stops halfway leaves no folder at `to`.
fn copy_folder(from: &Path, to: &Path) -> io::Result<()> {
    if !from.is_dir() || to.exists() {
        return Ok(());
    }
    let parent = to.parent().ok_or(io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(parent)?;
    let partial = tempfile::Builder::new()
        .prefix(".waft-copy-")
        .tempdir_in(parent)?;
    let whole = partial.path().join("whole");
    copy_entries(from, &whole)?;
    fs::rename(&whole, to)
}

fn copy_entries(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if LEFT_BEHIND.contains(&name.as_ref()) {
            continue;
        }
        let path = entry.path();
        let target = to.join(new_name(&name));
        let kind = entry.file_type()?;
        if kind.is_dir() {
            copy_entries(&path, &target)?;
        } else if kind.is_file() {
            if matches!(
                name.as_ref(),
                "terax-settings.json" | "terax-custom-themes.json"
            ) {
                let text = fs::read(&path)?;
                let text = String::from_utf8_lossy(&text);
                let mut file = File::create(&target)?;
                file.write_all(
                    text.replace("\"terax-default\"", "\"waft-default\"")
                        .as_bytes(),
                )?;
                file.sync_all()?;
            } else {
                fs::copy(&path, &target)?;
            }
        }
    }
    Ok(())
}

fn new_name(name: &str) -> String {
    if let Some(theme) = name.strip_suffix(".terax-theme") {
        return format!("{theme}.waft-theme");
    }
    match name.strip_prefix("terax-") {
        // Stores of the assistant that Terax had. Nothing reads them by a new name.
        Some(rest) if !rest.starts_with("ai-") => format!("waft-{rest}"),
        _ => name.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NEW: &str = "io.github.sgarrido33.waft";

    struct Old {
        _dir: tempfile::TempDir,
        roaming: std::path::PathBuf,
        local: std::path::PathBuf,
    }

    impl Old {
        fn new() -> Self {
            let dir = tempfile::tempdir().unwrap();
            let (roaming, local) = (dir.path().join("Roaming"), dir.path().join("Local"));
            let old = Self {
                _dir: dir,
                roaming,
                local,
            };
            old.write(
                &old.roaming,
                "terax-settings.json",
                r#"{"themeId":"terax-default"}"#,
            );
            old.write(&old.roaming, "terax-spaces.json", "{}");
            old.write(&old.roaming, "terax-ai-todos.json", "{}");
            old.write(&old.roaming, "themes/night.terax-theme", "{}");
            old.write(&old.roaming, OLD_LOCK, "");
            old.write(&old.local, "EBWebView/Default/Local Storage/1.log", "keys");
            old.write(&old.local, "EBWebView/Default/Code Cache/big", "cache");
            old
        }

        fn write(&self, base: &Path, name: &str, text: &str) {
            let path = base.join(OLD).join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        }

        fn adopt(&self) -> Result<(), Blocked> {
            adopt(&self.roaming, &self.local, NEW)
        }
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<_> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn the_first_start_copies_everything_under_the_new_names() {
        let old = Old::new();
        let before = names(&old.roaming.join(OLD));
        old.adopt().unwrap();
        let new = old.roaming.join(NEW);
        assert_eq!(
            names(&new),
            [
                "terax-ai-todos.json",
                "themes",
                "waft-settings.json",
                "waft-spaces.json"
            ]
        );
        assert_eq!(names(&new.join("themes")), ["night.waft-theme"]);
        assert_eq!(
            fs::read_to_string(new.join("waft-settings.json")).unwrap(),
            r#"{"themeId":"waft-default"}"#
        );
        let web = old.local.join(NEW).join("EBWebView/Default");
        assert_eq!(names(&web), ["Local Storage"]);
        // Warp_Alt can still be used, and no half copy is left.
        assert_eq!(names(&old.roaming.join(OLD)), before);
        assert_eq!(names(&old.roaming), [NEW, OLD]);
        assert_eq!(names(&old.local), [NEW, OLD]);
    }

    #[test]
    fn what_waft_saved_is_never_replaced() {
        let old = Old::new();
        old.adopt().unwrap();
        let settings = old.roaming.join(NEW).join("waft-settings.json");
        fs::write(&settings, "mine").unwrap();
        old.adopt().unwrap();
        assert_eq!(fs::read_to_string(settings).unwrap(), "mine");
    }

    #[test]
    fn nothing_is_copied_while_warp_alt_is_open() {
        let old = Old::new();
        let lock = File::open(old.roaming.join(OLD).join(OLD_LOCK)).unwrap();
        lock.lock().unwrap();
        assert_eq!(old.adopt(), Err(Blocked::Open));
        assert_eq!(names(&old.roaming), [OLD]);
        assert_eq!(names(&old.local), [OLD]);
        drop(lock);
        old.adopt().unwrap();
        assert!(old.roaming.join(NEW).is_dir());
    }

    #[test]
    fn a_computer_without_warp_alt_stays_as_it_is() {
        let dir = tempfile::tempdir().unwrap();
        adopt(dir.path(), dir.path(), NEW).unwrap();
        assert!(names(dir.path()).is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn a_copy_that_fails_leaves_the_old_data_and_no_half_folder() {
        let old = Old::new();
        // A name that cannot be created twice stands in for a full disk.
        old.write(&old.roaming, "waft-spaces.json/x", "");
        assert!(matches!(old.adopt(), Err(Blocked::Failed(_))));
        assert_eq!(names(&old.roaming), [OLD]);
        assert!(old.roaming.join(OLD).join("terax-settings.json").exists());
    }

    #[test]
    fn the_receipts_of_the_agent_setup_name_the_copied_backups() {
        let old = Old::new();
        let bridge = old.local.join("Warp_Alt/bridges").join(OLD);
        fs::create_dir_all(bridge.join("backups")).unwrap();
        fs::write(bridge.join("backups/original-1.bak"), "{}").unwrap();
        fs::write(bridge.join("terax"), "program").unwrap();
        let receipt = serde_json::json!([
            {"target": "/home/me/.claude/settings.json",
             "backup": bridge.join("backups/original-1.bak"), "digest": "a", "installed": "b"},
            {"target": "/home/me/.claude.json", "backup": null, "digest": "", "installed": "b"}
        ]);
        fs::write(bridge.join("claude.receipt"), receipt.to_string()).unwrap();
        old.adopt().unwrap();
        let new = old.local.join("Waft/bridges").join(NEW);
        assert_eq!(names(&new), ["backups", "claude.receipt"]);
        let copied: Value =
            serde_json::from_str(&fs::read_to_string(new.join("claude.receipt")).unwrap()).unwrap();
        let backup = copied[0]["backup"].as_str().unwrap();
        assert_eq!(Path::new(backup), new.join("backups/original-1.bak"));
        assert!(Path::new(backup).exists());
        assert!(copied[1]["backup"].is_null());
        assert_eq!(copied[0]["target"], receipt[0]["target"]);
    }
}
