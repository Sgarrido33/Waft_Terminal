//! `remoteControlAtStartup` in Claude's own settings: every new session can be
//! continued from the phone. Warp_Alt adds no server of its own for that.
use super::*;

const KEY: &[&str] = &["remoteControlAtStartup"];

fn state(text: Option<&str>) -> Result<Option<bool>, String> {
    let Some(text) = text.filter(|text| !text.trim().is_empty()) else {
        return Ok(None);
    };
    Ok(agent_json::member(text, KEY)?.and_then(|value| value.as_bool()))
}

/// Off is written down too. Without the entry Claude decides by itself.
fn with(text: &str, on: bool) -> Result<String, String> {
    let text = if text.trim().is_empty() { "{}\n" } else { text };
    let cleared = match agent_json::member(text, KEY)? {
        Some(old) => agent_json::set_member(text, KEY, &old, true, None)?,
        None => text.to_owned(),
    };
    agent_json::set_member(&cleared, KEY, &json!(on), false, None)
}

fn look(path: &Path, wanted: Option<bool>) -> Result<Option<bool>, String> {
    let named = |error: String| format!("{}: {error}", path.display());
    let text = read_existing(path)?;
    let current = state(text.as_deref()).map_err(named)?;
    let Some(on) = wanted.filter(|on| current != Some(*on)) else {
        return Ok(current);
    };
    let out = with(text.as_deref().unwrap_or_default(), on).map_err(named)?;
    write_checked(path, &out, || {
        if read_existing(path)? == text {
            Ok(())
        } else {
            Err("Claude’s settings changed meanwhile. Try again.".into())
        }
    })?;
    Ok(Some(on))
}

/// `enabled` of null only reads. The answer is null while nothing is chosen.
#[tauri::command]
#[specta::specta]
pub async fn settings_claude_remote_control(
    app: tauri::AppHandle,
    enabled: Option<bool>,
) -> Result<Option<bool>, String> {
    crate::modules::fs::blocking(move || {
        let _lock = enabled.is_some().then(|| setup::lock(&app)).transpose()?;
        look(&config_path("claude")?, enabled)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changes_only_its_own_entry() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        assert_eq!(look(&path, None), Ok(None));
        assert!(!path.exists());

        let before = "{\n\t// mine\n\t\"model\": \"opus\",\n\t\"env\": {\"A\": \"1\"}\n}\n";
        std::fs::write(&path, before).unwrap();
        for on in [true, false, true] {
            assert_eq!(look(&path, Some(on)), Ok(Some(on)));
            assert_eq!(look(&path, None), Ok(Some(on)));
            let text = std::fs::read_to_string(&path).unwrap();
            assert!(text.contains("// mine") && text.contains("\"model\": \"opus\""));
            assert_eq!(text.matches("remoteControlAtStartup").count(), 1);
        }
    }

    #[test]
    fn starts_a_file_and_leaves_a_broken_one_alone() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        assert_eq!(look(&path, Some(true)), Ok(Some(true)));
        let text = std::fs::read_to_string(&path).unwrap();
        assert_eq!(
            serde_json::from_str::<Value>(&text).unwrap(),
            json!({ "remoteControlAtStartup": true })
        );
        std::fs::write(&path, "{\"model\":").unwrap();
        assert!(look(&path, Some(false)).is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{\"model\":");
    }
}
