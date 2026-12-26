//! Closing the window while something runs puts Waft away instead of ending
//! it. The same process goes on, so nothing in the terminals notices.

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{AppHandle, Manager, Webview, WebviewWindow};
use tauri_plugin_notification::NotificationExt;
use waft_state::settings_store::SettingsStore;

use super::{fs, workspace_state};

/// The page asks what would be lost, then quits.
#[cfg(windows)]
const QUIT_EVENT: &str = "waft:quit";

/// False when nothing runs, or the person chose that closing quits.
#[tauri::command]
#[specta::specta]
pub async fn window_put_away(webview: Webview) -> Result<bool, String> {
    let app = workspace_state::main_app(&webview)?;
    fs::blocking(move || {
        let wanted = app
            .state::<SettingsStore>()
            .read_settings(|settings| settings.keep_running);
        if !wanted || !workspace_state::keeps_running(&app) {
            return Ok(false);
        }
        // Nothing guarantees a proper exit later, such as at a shutdown.
        crate::save_everything(&app);
        let handle = app.clone();
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        app.run_on_main_thread(move || {
            let _ = tx.send(put_away(&handle));
        })
        .map_err(|error| error.to_string())?;
        rx.recv()
            .map_err(|error| error.to_string())?
            .map_err(|error| error.to_string())?;
        say(&app);
        Ok(true)
    })
    .await
}

fn put_away(app: &AppHandle) -> tauri::Result<()> {
    let Some(main) = app.get_webview_window("main") else {
        return Err(tauri::Error::WindowNotFound);
    };
    // First the way back. Without it the window stays.
    #[cfg(windows)]
    tray::show(app)?;
    if let Some(settings) = app.get_webview_window("settings") {
        let _ = settings.close();
    }
    main.hide()?;
    // A page that knows it is hidden stops drawing.
    let _ = AsRef::<Webview>::as_ref(&main).hide();
    #[cfg(windows)]
    super::webview_memory::set_low(&main, true);
    Ok(())
}

/// On the main thread.
pub(crate) fn bring_back(app: &AppHandle, main: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    super::webview_memory::set_low(main, false);
    let _ = AsRef::<Webview>::as_ref(main).show();
    let _ = main.unminimize();
    main.show()?;
    #[cfg(windows)]
    tray::hide(app);
    #[cfg(not(windows))]
    let _ = app;
    main.set_focus()?;
    // Showing the window already made it the active one, while its page was not
    // ready to take the keyboard. Windows does not offer it a second time.
    let _ = AsRef::<Webview>::as_ref(main).set_focus();
    Ok(())
}

/// Once per run. After that the person knows where it went.
fn say(app: &AppHandle) {
    static SAID: AtomicBool = AtomicBool::new(false);
    if SAID.swap(true, Ordering::Relaxed) {
        return;
    }
    let shown = app
        .notification()
        .builder()
        .title("Waft is still running")
        .body("What runs in your terminals goes on. Open or quit Waft with its icon next to the clock.")
        .show();
    if let Err(error) = shown {
        log::warn!("Could not say that Waft goes on: {error}");
    }
}

#[cfg(windows)]
mod tray {
    use super::{bring_back, QUIT_EVENT};
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    use tauri::{AppHandle, Emitter, Manager};

    const ID: &str = "background";
    const OPEN: &str = "background.open";
    const QUIT: &str = "background.quit";

    /// Made on first use and then only shown and hidden.
    pub fn show(app: &AppHandle) -> tauri::Result<()> {
        if let Some(tray) = app.tray_by_id(ID) {
            return tray.set_visible(true);
        }
        let open = MenuItem::with_id(app, OPEN, "Open Waft", true, None::<&str>)?;
        let quit = MenuItem::with_id(app, QUIT, "Quit", true, None::<&str>)?;
        let mut tray = TrayIconBuilder::with_id(ID)
            .tooltip("Waft is still running")
            .menu(&Menu::with_items(app, &[&open, &quit])?)
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| match event.id().as_ref() {
                OPEN => back(app),
                QUIT => {
                    back(app);
                    let _ = app.emit_to("main", QUIT_EVENT, ());
                }
                _ => {}
            })
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    back(tray.app_handle());
                }
            });
        if let Some(icon) = app.default_window_icon() {
            tray = tray.icon(icon.clone());
        }
        tray.build(app).map(|_| ())
    }

    pub fn hide(app: &AppHandle) {
        if let Some(tray) = app.tray_by_id(ID) {
            let _ = tray.set_visible(false);
        }
    }

    fn back(app: &AppHandle) {
        if let Some(main) = app.get_webview_window("main") {
            if let Err(error) = bring_back(app, &main) {
                log::error!("Could not show the window again: {error}");
            }
        }
    }
}
