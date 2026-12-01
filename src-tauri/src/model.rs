use chrono::{DateTime, Utc};
use serde::Serialize;

use crate::markdown;
use crate::store::{Store, StoredNote};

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
    pub id: u64,
    pub content: String,
    pub body: String,
    pub tags: Vec<String>,
    pub html: String,
    pub created_at: DateTime<Utc>,
    pub author: Author,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Notebook {
    pub author: Author,
    pub notes: Vec<Note>,
}

pub fn author() -> Author {
    Author {
        name: AUTHOR_NAME,
        gradient: AUTHOR_GRADIENT,
    }
}

pub fn note_view(stored: &StoredNote) -> Note {
    let rendered = markdown::render(&stored.content);
    Note {
        id: stored.id,
        content: stored.content.clone(),
        body: rendered.body,
        tags: rendered.tags,
        html: rendered.html,
        created_at: stored.created_at,
        author: author(),
    }
}

pub fn notebook(store: &Store) -> Notebook {
    Notebook {
        author: author(),
        notes: store.list().iter().map(note_view).collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stored(content: &str) -> StoredNote {
        StoredNote {
            id: 1,
            content: content.into(),
            created_at: Utc::now(),
        }
    }

    #[test]
    fn note_view_collects_tags_and_html() {
        let note = note_view(&stored("hello #world"));
        assert_eq!(note.tags, vec!["world"]);
        assert_eq!(note.body, "hello");
        assert!(note.html.contains("<p>hello</p>"));
    }

    #[test]
    fn note_view_carries_the_author() {
        let note = note_view(&stored("hello"));
        assert_eq!(note.author.name, AUTHOR_NAME);
        assert_eq!(note.author.gradient, AUTHOR_GRADIENT);
    }

    #[test]
    fn notebook_contains_every_note() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(dir.path().join("notes.json")).unwrap();
        let notebook = notebook(&store);
        assert_eq!(notebook.notes.len(), store.list().len());
        assert_eq!(notebook.author.name, AUTHOR_NAME);
    }
}
