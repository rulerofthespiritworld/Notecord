use std::fs;
use std::path::PathBuf;

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

const STORE_VERSION: u32 = 1;

const SEED: &[(&str, i64)] = &[
    ("hey — this is the new notepad channel.", 184),
    (
        concat!(
            "everything I write here stays local. ",
            "no servers, no other members, just me and my notes."
        ),
        183,
    ),
    (
        concat!(
            "### things to remember\n\n",
            "- ship the build on friday\n",
            "- reply to sam\n",
            "- buy coffee ☕\n",
            "- ~~cancel the gym~~ reschedule it\n",
            "- [ ] water the plants\n",
            "- [x] write the changelog #todo"
        ),
        131,
    ),
    (
        concat!(
            "quick snippet for tomorrow:\n\n",
            "```sh\n",
            "cargo tauri build\n",
            "```\n\n",
            "then tag `v0.2.0` and push. #snippet"
        ),
        129,
    ),
    ("good. pinned it.", 48),
    (
        concat!(
            "design notes look great btw — *the dark theme feels right.*\n\n",
            "> keep the palette monochrome, let the text do the talking.\n\n",
            "| where | status |\n",
            "| --- | --- |\n",
            "| chat | done |\n",
            "| editor | soon |"
        ),
        12,
    ),
    (
        concat!(
            "how a note becomes a diagram:\n\n",
            "```mermaid\n",
            "flowchart LR\n",
            "  A[note] --> B[markdown]\n",
            "  B --> C[pele]\n",
            "  C --> D[svg]\n",
            "```\n\n",
            "#diagram #docs"
        ),
        4,
    ),
];

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredNote {
    pub id: u64,
    pub content: String,
    pub created_at: DateTime<Utc>,
}

impl StoredNote {
    fn new(id: u64, content: &str, created_at: DateTime<Utc>) -> Self {
        Self {
            id,
            content: content.to_string(),
            created_at,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub version: u32,
    pub next_id: u64,
    pub notes: Vec<StoredNote>,
}

impl Snapshot {
    fn seed(now: DateTime<Utc>) -> Self {
        let notes: Vec<_> = SEED
            .iter()
            .enumerate()
            .map(|(index, (content, minutes))| {
                let created_at = now - Duration::minutes(*minutes);
                StoredNote::new(index as u64 + 1, content, created_at)
            })
            .collect();
        Self {
            version: STORE_VERSION,
            next_id: notes.len() as u64 + 1,
            notes,
        }
    }
}

pub struct Store {
    path: PathBuf,
    snapshot: Snapshot,
}

impl Store {
    pub fn open(path: impl Into<PathBuf>) -> Result<Self, AppError> {
        let path = path.into();
        if !path.exists() {
            let store = Self {
                path,
                snapshot: Snapshot::seed(Utc::now()),
            };
            store.persist(&store.snapshot)?;
            return Ok(store);
        }
        let raw = fs::read_to_string(&path).map_err(|error| AppError::Read(error.to_string()))?;
        let snapshot =
            serde_json::from_str(&raw).map_err(|error| AppError::Decode(error.to_string()))?;
        Ok(Self { path, snapshot })
    }

    pub fn list(&self) -> Vec<StoredNote> {
        let mut notes = self.snapshot.notes.clone();
        notes.sort_by_key(|note| (note.created_at, note.id));
        notes
    }

    pub fn add(&mut self, content: &str) -> Result<StoredNote, AppError> {
        let content = valid_content(content)?;
        let mut next = self.snapshot.clone();
        let note = StoredNote::new(next.next_id, content, Utc::now());
        next.next_id += 1;
        next.notes.push(note.clone());
        self.commit(next)?;
        Ok(note)
    }

    pub fn update(&mut self, id: u64, content: &str) -> Result<StoredNote, AppError> {
        let content = valid_content(content)?;
        let mut next = self.snapshot.clone();
        let note = next
            .notes
            .iter_mut()
            .find(|note| note.id == id)
            .ok_or(AppError::NotFound(id))?;
        note.content = content.to_string();
        let updated = note.clone();
        self.commit(next)?;
        Ok(updated)
    }

    fn commit(&mut self, next: Snapshot) -> Result<(), AppError> {
        self.persist(&next)?;
        self.snapshot = next;
        Ok(())
    }

    fn persist(&self, snapshot: &Snapshot) -> Result<(), AppError> {
        let parent = self
            .path
            .parent()
            .filter(|path| !path.as_os_str().is_empty());
        if let Some(parent) = parent {
            fs::create_dir_all(parent).map_err(|error| AppError::Write(error.to_string()))?;
        }
        let data = serde_json::to_string_pretty(snapshot)
            .map_err(|error| AppError::Write(error.to_string()))?;
        fs::write(&self.path, data).map_err(|error| AppError::Write(error.to_string()))
    }
}

fn valid_content(content: &str) -> Result<&str, AppError> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err(AppError::EmptyContent);
    }
    Ok(trimmed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn open_temp() -> (tempfile::TempDir, Store) {
        let dir = tempdir().unwrap();
        let store = Store::open(dir.path().join("notes.json")).unwrap();
        (dir, store)
    }

    #[test]
    fn seeds_a_new_notebook() {
        let (_dir, store) = open_temp();
        assert_eq!(store.list().len(), SEED.len());
    }

    #[test]
    fn writes_the_notebook_file() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.json");
        Store::open(&path).unwrap();
        assert!(path.exists());
    }

    #[test]
    fn adds_a_note_with_the_next_id() {
        let (_dir, mut store) = open_temp();
        let note = store.add("hello").unwrap();
        assert_eq!(note.id, SEED.len() as u64 + 1);
        assert_eq!(store.list().last().unwrap().content, "hello");
    }

    #[test]
    fn trims_note_content() {
        let (_dir, mut store) = open_temp();
        let note = store.add("  hello  ").unwrap();
        assert_eq!(note.content, "hello");
    }

    #[test]
    fn rejects_empty_content() {
        let (_dir, mut store) = open_temp();
        assert!(matches!(store.add("   "), Err(AppError::EmptyContent)));
    }

    #[test]
    fn updates_a_note() {
        let (_dir, mut store) = open_temp();
        let updated = store.update(1, "changed").unwrap();
        assert_eq!(updated.content, "changed");
    }

    #[test]
    fn rejects_missing_notes() {
        let (_dir, mut store) = open_temp();
        assert!(matches!(
            store.update(999, "changed"),
            Err(AppError::NotFound(999))
        ));
    }

    #[test]
    fn persists_across_reloads() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.json");
        let mut store = Store::open(&path).unwrap();
        store.add("survives").unwrap();
        drop(store);
        let reopened = Store::open(&path).unwrap();
        assert!(
            reopened
                .list()
                .iter()
                .any(|note| note.content == "survives")
        );
    }

    #[test]
    fn creates_missing_directories() {
        let dir = tempdir().unwrap();
        let store = Store::open(dir.path().join("nested/deeper/notes.json"));
        assert!(store.is_ok());
    }

    #[test]
    fn reports_invalid_notebook_data() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.json");
        fs::write(&path, "not json").unwrap();
        assert!(matches!(Store::open(path), Err(AppError::Decode(_))));
    }

    #[test]
    fn seeds_are_sorted_by_creation_time() {
        let (_dir, store) = open_temp();
        let notes = store.list();
        assert!(
            notes
                .windows(2)
                .all(|pair| pair[0].created_at <= pair[1].created_at)
        );
    }
}
