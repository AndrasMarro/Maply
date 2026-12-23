//! Hülle um die Weboberfläche. Was das Handy zusätzlich kann, steht in `Geraet.kt`.

use tauri::plugin::{Builder, TauriPlugin};

fn geraet() -> TauriPlugin<tauri::Wry> {
    Builder::new("geraet")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("io.github.andrasmarro.maply", "Geraet")?;
            Ok(())
        })
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(geraet())
        .run(tauri::generate_context!())
        .expect("Maply startet nicht");
}
