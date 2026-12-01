use serde::Serialize;

use crate::error::AppError;
use crate::store::{self, Store};

pub const AUTHOR_NAME: &str = "Notecord";
pub const AUTHOR_GRADIENT: &str = "linear-gradient(135deg, #3a3a3a 0%, #141414 100%)";

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Author {
    pub name: &'static str,
    pub gradient: &'static str,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub topic: String,
    pub file: String,
    pub content: String,
    pub body: String,
    pub tags: Vec<String>,
    pub links: Vec<String>,
    pub pinned: bool,
    pub html: String,
    pub created_at: String,
    pub author: Author,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Topic {
    pub id: String,
    pub name: String,
    pub stamp: String,
    pub created_at: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Notebook {
    pub author: Author,
    pub settings: Settings,
    pub topics: Vec<Topic>,
    pub notes: Vec<Note>,
}

pub type Settings = crate::settings::Settings;

pub fn author() -> Author {
    Author {
        name: AUTHOR_NAME,
        gradient: AUTHOR_GRADIENT,
    }
}

pub fn note_view(_store: &Store, stored: &crate::store::StoredNote) -> Note {
    let rendered = crate::markdown::render(&stored.content);
    Note {
        id: stored.id.clone(),
        topic: stored.topic.clone(),
        file: stored.file.clone(),
        content: stored.content.clone(),
        body: rendered.body,
        tags: rendered.tags,
        links: rendered.links,
        pinned: stored.pinned,
        html: rendered.html,
        created_at: stored.created_at.to_rfc3339(),
        author: author(),
    }
}

pub fn topic_view(store: &Store, stored: &store::Topic) -> Topic {
    Topic {
        id: stored.id.clone(),
        name: stored.name.clone(),
        stamp: store.settings().display(&stored.created_at),
        created_at: stored.created_at.to_rfc3339(),
    }
}

pub fn read_notes(store: &Store, topic: Option<&str>) -> Result<Vec<Note>, AppError> {
    let paths = store.files(topic)?;
    let mut stored = Vec::new();
    for path in paths {
        stored.push(store.read(topic, &path)?);
    }
    stored.sort_by_key(|note| note.created_at);
    Ok(stored.iter().map(|note| note_view(store, note)).collect())
}

pub fn notebook(store: &Store) -> Result<Notebook, AppError> {
    let topics = store.topics();
    let mut notes = read_notes(store, None)?;
    for topic in &topics {
        notes.extend(read_notes(store, Some(&topic.id))?);
    }
    Ok(Notebook {
        author: author(),
        settings: store.settings(),
        topics: topics
            .iter()
            .map(|topic| topic_view(store, topic))
            .collect(),
        notes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn store() -> (tempfile::TempDir, Store) {
        let dir = tempdir().unwrap();
        let store = Store::open(dir.path().join("config"), dir.path().join("docs")).unwrap();
        (dir, store)
    }

    #[test]
    fn exposes_formatted_root_notes() {
        let (_dir, mut store) = store();
        let (_, stored) = store.add(None, "hello", Some("01122026_161041")).unwrap();
        let note = note_view(&store, &stored);
        assert_eq!(note.topic, "");
        assert_eq!(note.content, "hello");
        assert!(note.created_at.contains("2026"));
    }

    #[test]
    fn exposes_topics_and_their_notes() {
        let (_dir, mut store) = store();
        let topic = store.ensure_topic("Notes").unwrap();
        store.add(Some(&topic.id), "inside", Some("stamp")).unwrap();
        let notebook = notebook(&store).unwrap();
        assert_eq!(notebook.topics.len(), 1);
        assert_eq!(notebook.topics[0].name, "Notes");
        assert_eq!(notebook.notes.len(), 1);
        assert_eq!(notebook.notes[0].topic, topic.id);
    }

    #[test]
    fn formats_the_topic_creation_stamp() {
        let (_dir, mut store) = store();
        store.ensure_topic("Notes").unwrap();
        let notebook = notebook(&store).unwrap();
        assert!(!notebook.topics[0].stamp.is_empty());
    }
}
