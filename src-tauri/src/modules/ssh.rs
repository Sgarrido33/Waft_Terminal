//! The servers named in the person's ssh configuration. Only what a list needs
//! leaves this module, never a key path or another option.

use std::path::{Path, PathBuf};

use serde::Serialize;
use terax_state::settings::ssh_word;

use super::fs;

const FILE_LIMIT: u64 = 256 * 1024;
const HOST_LIMIT: usize = 500;
const INCLUDE_DEPTH: usize = 4;

#[derive(Clone, Debug, Default, PartialEq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SshHost {
    /// What `ssh` takes. It finds everything else in the configuration.
    alias: String,
    host_name: Option<String>,
    user: Option<String>,
    port: Option<u16>,
}

#[tauri::command]
#[specta::specta]
pub async fn ssh_hosts() -> Result<Vec<SshHost>, String> {
    fs::blocking(|| {
        let home = dirs::home_dir().ok_or("Could not find the home folder")?;
        Ok(hosts(&home.join(".ssh")))
    })
    .await
}

fn hosts(folder: &Path) -> Vec<SshHost> {
    let mut found = Vec::new();
    let mut open = Vec::new();
    read(
        folder,
        &folder.join("config"),
        INCLUDE_DEPTH,
        &mut open,
        &mut found,
    );
    // Git servers give no shell.
    found.retain(|host| host.user.as_deref() != Some("git"));
    found
}

/// `open` has the places in `found` of the block that is being read.
fn read(folder: &Path, file: &Path, depth: usize, open: &mut Vec<usize>, found: &mut Vec<SshHost>) {
    let small = std::fs::metadata(file).is_ok_and(|m| m.is_file() && m.len() <= FILE_LIMIT);
    let Some(text) = small.then(|| std::fs::read_to_string(file).ok()).flatten() else {
        return;
    };
    for line in text.trim_start_matches('\u{feff}').lines() {
        let Some((key, values)) = directive(line) else {
            continue;
        };
        match key.as_str() {
            "host" => {
                open.clear();
                for alias in values {
                    if !ssh_word(&alias) || found.len() >= HOST_LIMIT {
                        continue;
                    }
                    let place = found.iter().position(|host| host.alias == alias);
                    open.push(place.unwrap_or_else(|| {
                        found.push(SshHost {
                            alias,
                            ..SshHost::default()
                        });
                        found.len() - 1
                    }));
                }
            }
            "match" => open.clear(),
            "include" if depth > 0 => {
                for pattern in values {
                    for path in included(folder, &pattern) {
                        // What an included file opens ends with that file.
                        read(folder, &path, depth - 1, &mut open.clone(), found);
                    }
                }
            }
            "hostname" | "user" | "port" => {
                let Some(value) = values.into_iter().next() else {
                    continue;
                };
                // ssh keeps the first value it finds.
                for &place in open.iter() {
                    let host = &mut found[place];
                    match key.as_str() {
                        "hostname" if host.host_name.is_none() => {
                            host.host_name = Some(value.replace("%h", &host.alias));
                        }
                        "user" if host.user.is_none() => host.user = Some(value.clone()),
                        "port" if host.port.is_none() => host.port = value.parse().ok(),
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
}

/// `Key value "another value"` or `Key=value`, with the key in lower case.
fn directive(line: &str) -> Option<(String, Vec<String>)> {
    let line = line.trim();
    if line.is_empty() || line.starts_with('#') {
        return None;
    }
    let end = line.find(|c: char| c.is_whitespace() || c == '=')?;
    let rest = line[end..].trim_start();
    let rest = rest.strip_prefix('=').unwrap_or(rest);
    let mut values = Vec::new();
    let mut value = String::new();
    let mut quoted = false;
    for c in rest.chars() {
        match c {
            '"' => quoted = !quoted,
            '#' if !quoted && value.is_empty() => break,
            c if c.is_whitespace() && !quoted => {
                if !value.is_empty() {
                    values.push(std::mem::take(&mut value));
                }
            }
            c => value.push(c),
        }
    }
    if !value.is_empty() {
        values.push(value);
    }
    (!values.is_empty()).then(|| (line[..end].to_ascii_lowercase(), values))
}

/// Wildcards only in the file name, as in the usual `config.d/*`.
fn included(folder: &Path, pattern: &str) -> Vec<PathBuf> {
    let path = match pattern
        .strip_prefix("~/")
        .or_else(|| pattern.strip_prefix("~\\"))
    {
        Some(rest) => folder.parent().unwrap_or(folder).join(rest),
        None => folder.join(pattern),
    };
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    if !name.contains(['*', '?', '[']) {
        return vec![path];
    }
    let Ok(glob) = globset::Glob::new(&name).map(|glob| glob.compile_matcher()) else {
        return Vec::new();
    };
    let Some(entries) = path.parent().and_then(|dir| std::fs::read_dir(dir).ok()) else {
        return Vec::new();
    };
    let mut paths: Vec<_> = entries
        .flatten()
        .filter(|entry| glob.is_match(entry.file_name()))
        .map(|entry| entry.path())
        .collect();
    paths.sort();
    paths
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(files: &[(&str, &str)]) -> tempfile::TempDir {
        let home = tempfile::tempdir().unwrap();
        for (name, text) in files {
            let path = home.path().join(".ssh").join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        home
    }

    fn found(files: &[(&str, &str)]) -> Vec<SshHost> {
        hosts(&folder(files).path().join(".ssh"))
    }

    fn names(files: &[(&str, &str)]) -> Vec<String> {
        found(files).into_iter().map(|host| host.alias).collect()
    }

    #[test]
    fn reads_names_and_the_first_value_of_each() {
        let hosts = found(&[(
            "config",
            "\u{feff}# mine\r\nHost web staging\r\n  HostName=10.0.0.5\r\n  User \"deploy\"\r\n  Port 2222\r\n  IdentityFile ~/.ssh/secret\r\n\
             Host web\n  User other\nHost plain\n\tport = nope\n",
        )]);
        let web = SshHost {
            alias: "web".into(),
            host_name: Some("10.0.0.5".into()),
            user: Some("deploy".into()),
            port: Some(2222),
        };
        let staging = SshHost {
            alias: "staging".into(),
            ..web.clone()
        };
        let plain = SshHost {
            alias: "plain".into(),
            ..SshHost::default()
        };
        assert_eq!(hosts, [web, staging, plain]);
        assert!(!serde_json::to_string(&hosts).unwrap().contains("secret"));
    }

    #[test]
    fn leaves_out_patterns_git_servers_and_what_could_be_an_option() {
        let text = "Host * !no *.corp ok\nHost -oProxyCommand=calc a;b $(x) `y` a&b\n\
                    Host github.com\n User git\nMatch host later\n User git\n";
        assert_eq!(names(&[("config", text)]), ["ok"]);
        assert!(names(&[]).is_empty());
    }

    #[test]
    fn follows_includes_without_going_in_circles() {
        let files = [
            (
                "config",
                "Include config.d/*.conf\nInclude ~/.ssh/config\nHost last\n",
            ),
            ("config.d/b.conf", "Host b\n  User me\n"),
            ("config.d/a.conf", "Host a\n"),
            ("config.d/a.txt", "Host unseen\n"),
        ];
        assert_eq!(names(&files), ["a", "b", "last"]);
    }
}
