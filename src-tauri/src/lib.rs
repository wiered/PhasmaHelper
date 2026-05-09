use std::fs;

use tauri::{Manager, Runtime};

fn catalog_cache_path<R: Runtime>(app: &tauri::AppHandle<R>) -> Result<std::path::PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("failed to resolve app data directory: {error}"))?;
    Ok(app_data_dir.join("last-valid-catalog.json"))
}

fn settings_path<R: Runtime>(app: &tauri::AppHandle<R>) -> Result<std::path::PathBuf, String> {
    let app_config_dir = app
        .path()
        .app_config_dir()
        .map_err(|error| format!("failed to resolve app config directory: {error}"))?;
    Ok(app_config_dir.join("settings.json"))
}

#[tauri::command]
fn load_catalog_cache<R: Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<Option<serde_json::Value>, String> {
    let path = catalog_cache_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }

    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("failed to read catalog cache: {error}"))?;
    serde_json::from_str(&contents)
        .map(Some)
        .map_err(|error| format!("failed to parse catalog cache: {error}"))
}

#[tauri::command]
fn save_catalog_cache<R: Runtime>(
    app: tauri::AppHandle<R>,
    catalog: serde_json::Value,
) -> Result<(), String> {
    let path = catalog_cache_path(&app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("failed to create catalog cache directory: {error}"))?;
    }

    let contents = serde_json::to_string_pretty(&catalog)
        .map_err(|error| format!("failed to serialize catalog cache: {error}"))?;
    fs::write(&path, contents).map_err(|error| format!("failed to write catalog cache: {error}"))
}

#[tauri::command]
fn load_settings<R: Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<Option<serde_json::Value>, String> {
    let path = settings_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }

    let contents =
        fs::read_to_string(&path).map_err(|error| format!("failed to read settings: {error}"))?;
    serde_json::from_str(&contents)
        .map(Some)
        .map_err(|error| format!("failed to parse settings: {error}"))
}

#[tauri::command]
fn save_settings<R: Runtime>(
    app: tauri::AppHandle<R>,
    settings: serde_json::Value,
) -> Result<(), String> {
    let path = settings_path(&app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("failed to create settings directory: {error}"))?;
    }

    let contents = serde_json::to_string_pretty(&settings)
        .map_err(|error| format!("failed to serialize settings: {error}"))?;
    fs::write(&path, contents).map_err(|error| format!("failed to write settings: {error}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            load_catalog_cache,
            save_catalog_cache,
            load_settings,
            save_settings
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
