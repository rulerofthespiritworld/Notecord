mod error;
mod html;
mod live;
mod markdown;
mod model;
mod settings;
mod store;
mod tags;
mod wiki;

use std::sync::Mutex;

use tauri::{Manager, State};

use error::AppError;
use model::{Note, Notebook, note_view};
use store::Store;

pub struct AppState {
    store: Mutex<Store>,
}

fn with_store<T>(
    state: &State<'_, AppState>,
    run: impl FnOnce(&mut Store) -> Result<T, AppError>,
) -> Result<T, AppError> {
    let mut store = state.store.lock().map_err(|_| AppError::Locked)?;
    run(&mut store)
}

#[tauri::command]
fn bootstrap(state: State<'_, AppState>) -> Result<Notebook, AppError> {
    with_store(&state, |store| model::notebook(store))
}

#[tauri::command]
fn create_note(
    state: State<'_, AppState>,
    content: String,
    topic: Option<String>,
    stamp: Option<String>,
) -> Result<Note, AppError> {
    with_store(&state, |store| {
        let stored = store.post(topic.as_deref(), &content, stamp.as_deref())?;
        Ok(note_view(store, &stored))
    })
}

#[tauri::command]
fn open_topic(state: State<'_, AppState>, name: String) -> Result<Notebook, AppError> {
    with_store(&state, |store| {
        store.ensure_topic(&name)?;
        model::notebook(store)
    })
}

#[tauri::command]
fn update_note(
    state: State<'_, AppState>,
    topic: String,
    id: String,
    content: String,
) -> Result<Note, AppError> {
    with_store(&state, |store| {
        let stored = store.update(
            Some(topic.as_str()).filter(|value| !value.is_empty()),
            &id,
            &content,
        )?;
        Ok(note_view(store, &stored))
    })
}

#[tauri::command]
fn topic_notes(state: State<'_, AppState>, topic: String) -> Result<Vec<Note>, AppError> {
    with_store(&state, |store| model::read_notes(store, Some(&topic)))
}

#[tauri::command]
fn open_folder(state: State<'_, AppState>) -> Result<(), AppError> {
    with_store(&state, |store| {
        let folder = store.root().to_string_lossy().to_string();
        tauri_plugin_opener::open_path(folder, None::<String>)
            .map_err(|error| AppError::Write(error.to_string()))
    })
}

#[tauri::command]
fn toggle_pin(state: State<'_, AppState>, topic: String, id: String) -> Result<Notebook, AppError> {
    with_store(&state, |store| {
        store.toggle_pin(Some(topic.as_str()).filter(|value| !value.is_empty()), &id)?;
        model::notebook(store)
    })
}

#[tauri::command]
fn delete_note(state: State<'_, AppState>, topic: String, id: String) -> Result<(), AppError> {
    with_store(&state, |store| {
        store.delete_note(Some(topic.as_str()).filter(|value| !value.is_empty()), &id)
    })
}

#[tauri::command]
fn delete_topic(state: State<'_, AppState>, topic: String) -> Result<Notebook, AppError> {
    with_store(&state, |store| {
        store.delete_topic(&topic)?;
        model::notebook(store)
    })
}

#[tauri::command]
fn save_settings(
    state: State<'_, AppState>,
    location: String,
    folder: String,
    date_format: String,
) -> Result<Notebook, AppError> {
    with_store(&state, |store| {
        store.configure(&location, &folder, &date_format)?;
        model::notebook(store)
    })
}

#[tauri::command]
fn render_live(content: String) -> String {
    live::render(&content)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let config = app.path().app_data_dir()?;
            let documents = app
                .path()
                .document_dir()
                .or_else(|_| app.path().home_dir())?;
            let store = Store::open(config, documents)?;
            app.manage(AppState {
                store: Mutex::new(store),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            create_note,
            update_note,
            toggle_pin,
            delete_note,
            delete_topic,
            open_topic,
            topic_notes,
            open_folder,
            save_settings,
            render_live
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
