mod error;
mod html;
mod live;
mod markdown;
mod model;
mod store;
mod tags;

use std::sync::Mutex;

use tauri::{Manager, State};

use error::AppError;
use model::{Note, Notebook, note_view, notebook};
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
    with_store(&state, |store| Ok(notebook(store)))
}

#[tauri::command]
fn create_note(state: State<'_, AppState>, content: String) -> Result<Note, AppError> {
    with_store(&state, |store| {
        store.add(&content).map(|note| note_view(&note))
    })
}

#[tauri::command]
fn update_note(state: State<'_, AppState>, id: u64, content: String) -> Result<Note, AppError> {
    with_store(&state, |store| {
        store.update(id, &content).map(|note| note_view(&note))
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
            let directory = app.path().app_data_dir()?;
            let store = Store::open(directory.join("notes.json"))?;
            let state = AppState {
                store: Mutex::new(store),
            };
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            create_note,
            update_note,
            render_live
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
