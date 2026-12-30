//! Second Brain has little Rust of its own: the UI talks to SQLite and the
//! file system through the official Tauri plugins, limited by
//! `capabilities/`. The custom code is the Wi-Fi sync transport (`sync.rs`),
//! the checks around it (`guard.rs`), desktop widgets with the tray (`widgets.rs`) and the network side of the
//! optional AI add-on (`ai.rs`) and the one-way Markdown mirror folder (`mirror.rs`).

mod ai;
mod guard;
mod mirror;
#[cfg(desktop)]
mod migrate;
mod sync;
mod widgets;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // First start under the new name: copy the old Second Brain folders across before anything opens the database.
    #[cfg(desktop)]
    migrate::run();

    let builder = tauri::Builder::default();

    // A second copy (say, started from the menu while the login copy runs in the tray) just shows the first one's window.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| widgets::show_main(app)));

    // "Start at login" starts the app with --background: no window, just the widgets and the tray icon.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_autostart::init(
        tauri_plugin_autostart::MacosLauncher::LaunchAgent,
        Some(vec!["--background"]),
    ));

    // Reminders on a computer: the operating system's own notification (desktop only; a phone's come from plugins/homewidgets).
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_notification::init());

    // secondbrain:// addresses. The address is handed to the page's own code (src/store/appLinks.ts), which validates it.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_deep_link::init());

    let builder = builder
        // SQLite database at <app config dir>/second-brain.db (schema is created by the UI).
        .plugin(tauri_plugin_sql::Builder::default().build())
        // Image files at <app config dir>/images/.
        .plugin(tauri_plugin_fs::init())
        // Save dialogs for exporting pages.
        .plugin(tauri_plugin_dialog::init())
        // Home screen widgets (Android; registers nothing elsewhere).
        .plugin(tauri_plugin_homewidgets::init())
        .manage(sync::SyncState::default())
        .manage(widgets::Background::default())
        .manage(ai::AiState::default())
        .invoke_handler(tauri::generate_handler![
            sync::sync_platform,
            sync::sync_client_request,
            sync::sync_server_start,
            sync::sync_server_stop,
            sync::sync_server_reply,
            sync::sync_local_addresses,
            mirror::mirror_get,
            mirror::mirror_set,
            mirror::mirror_plan,
            mirror::mirror_put,
            mirror::mirror_finish,
            ai::ai_request,
            ai::ai_cancel,
            ai::ai_key_set,
            ai::ai_key_has,
            ai::ai_key_clear,
            widgets::widget_open,
            widgets::widget_set_layer,
            widgets::widget_resize,
            widgets::widget_close,
            widgets::background_set,
            widgets::started_in_background,
            widgets::main_show,
        ]);

    #[cfg(desktop)]
    let builder = builder
        .setup(|app| {
            use tauri::Manager;
            let hidden = std::env::args().any(|a| a == "--background");
            // A development build only works while `npm run desktop`'s dev server runs. Started alone at login it would show a window
            // that cannot connect, so it stops instead (a login entry left over from testing then does nothing).
            #[cfg(debug_assertions)]
            if hidden {
                std::process::exit(0);
            }
            // An installed Linux copy (AppImage or .deb) claims secondbrain:// links. A development build never does: its
            // window cannot work without the dev server, so a link must not start it.
            #[cfg(all(target_os = "linux", not(debug_assertions)))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let _ = app.deep_link().register_all();
            }
            app.state::<widgets::Background>().set_started_hidden(hidden);
            widgets::build_tray(app.handle())?;
            if !hidden {
                if let Some(main) = app.get_webview_window("main") {
                    main.show()?;
                }
            }
            Ok(())
        })
        // Closing the main window hides it, instead of quitting, while widgets are open or background mode is on.
        .on_window_event(|window, event| {
            use tauri::Manager;
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() != "main" {
                    return;
                }
                let app = window.app_handle();
                let keep = app.state::<widgets::Background>().keep_running() || app.webview_windows().len() > 1;
                if keep {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        });

    builder.run(tauri::generate_context!()).expect("error while running Second Brain");
}
