fn main() {
    configure_sidecar();
    configure_console();
    configure_test_manifest();
    tauri_build::build()
}

fn configure_test_manifest() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows")
        && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc")
    {
        // The library's unit test harness needs general link args. Tauri embeds the app manifest separately.
        println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
        println!(
            "cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' \
             name='Microsoft.Windows.Common-Controls' version='6.0.0.0' \
             processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'"
        );
        println!("cargo:rustc-link-arg-bins=/MANIFEST:NO");
        println!("cargo:rustc-link-arg-cdylib=/MANIFEST:NO");
    }
}

fn configure_sidecar() {
    let Ok(target) = std::env::var("TARGET") else {
        return;
    };
    let extension = if target.contains("windows") {
        ".exe"
    } else {
        ""
    };
    let path = std::path::PathBuf::from("binaries").join(format!("terax-cli-{target}{extension}"));
    let valid =
        std::fs::metadata(&path).is_ok_and(|metadata| metadata.is_file() && metadata.len() > 0);
    if valid {
        return;
    }
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        panic!(
            "release sidecar {} is missing or empty; run pnpm build:cli before packaging",
            path.display()
        );
    }

    change_config(|config| config["bundle"]["externalBin"] = serde_json::json!([]));
}

/// Without its files a debug build uses the console of Windows, but a release
/// must not lose it by accident.
fn configure_console() {
    println!("cargo:rerun-if-changed=console");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let files = ["console/conpty.dll", "console/OpenConsole.exe"];
    if files.iter().all(|file| std::path::Path::new(file).is_file()) {
        return;
    }
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        panic!("the Windows console is missing; run python scripts/provision-native-vt.py");
    }
    change_config(|config| {
        for file in files {
            config["bundle"]["resources"][file] = serde_json::Value::Null;
        }
    });
}

fn change_config(change: impl FnOnce(&mut serde_json::Value)) {
    let mut config = std::env::var("TAURI_CONFIG")
        .map(|value| serde_json::from_str(&value).expect("parse TAURI_CONFIG"))
        .unwrap_or_else(|_| serde_json::json!({}));
    change(&mut config);
    std::env::set_var(
        "TAURI_CONFIG",
        serde_json::to_string(&config).expect("serialize TAURI_CONFIG"),
    );
}
