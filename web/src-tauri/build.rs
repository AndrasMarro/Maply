use tauri_build::{Attributes, DefaultPermissionRule, InlinedPlugin};

fn main() {
    // Die Befehle stehen in gen/android/…/Geraet.kt. Die Oberfläche darf nur diese aufrufen.
    let geraet = InlinedPlugin::new()
        .commands(&[
            "starte", "beende", "punkte", "leere", "teile", "oeffne", "verlasse",
        ])
        .default_permission(DefaultPermissionRule::AllowAllCommands);
    tauri_build::try_build(Attributes::new().plugin("geraet", geraet))
        .expect("Tauri-Konfiguration");
}
