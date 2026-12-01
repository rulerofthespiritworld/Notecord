use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::settings::{Settings, SettingsFile};

const SETTINGS_FILE: &str = "settings.json";
const PINS_FILE: &str = ".notecord-pins.json";
pub const ROOT_ID: &str = "root";

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredNote {
    pub id: String,
    pub content: String,
    pub created_at: DateTime<Utc>,
    pub file: String,
    pub topic: String,
    pub pinned: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Topic {
    pub id: String,
    pub name: String,
    pub created_at: DateTime<Utc>,
    pub directory: String,
}

impl Topic {
    pub fn new(name: &str, directory: String, created_at: DateTime<Utc>) -> Self {
        Self {
            id: directory.clone(),
            name: name.into(),
            created_at,
            directory,
        }
    }
}

pub struct Store {
    config: PathBuf,
    default_location: PathBuf,
    root: PathBuf,
    settings: Settings,
    topics: Vec<Topic>,
    pins: Vec<Pin>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pin {
    pub topic: String,
    pub id: String,
}

fn read_error(cause: std::io::Error) -> AppError {
    AppError::Read(cause.to_string())
}

fn write_error(cause: std::io::Error) -> AppError {
    AppError::Write(cause.to_string())
}

fn valid_content(content: &str) -> Result<&str, AppError> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err(AppError::EmptyContent);
    }
    Ok(trimmed)
}

fn valid_topic(value: &str) -> Result<String, AppError> {
    let name = crate::settings::normalize_title(value);
    if name.is_empty() || crate::settings::folder_component(&name).is_empty() {
        return Err(AppError::InvalidSettings("a deeplink needs a name".into()));
    }
    Ok(name)
}

fn created_time(path: &Path) -> DateTime<Utc> {
    let created = fs::metadata(path)
        .ok()
        .and_then(|meta| meta.created().or_else(|_| meta.modified()).ok());
    created.map(DateTime::<Utc>::from).unwrap_or_else(Utc::now)
}

const TOPICS_FILE: &str = ".notecord-folders.json";

fn split_directory(directory: &str) -> Option<(String, String)> {
    let parts: Vec<_> = directory.split('_').collect();
    if parts.len() < 4 {
        return None;
    }
    let split = parts.len() - 4;
    if parts[split..]
        .iter()
        .any(|part| part.chars().any(|ch| !ch.is_ascii_digit()))
    {
        return None;
    }
    if parts[split].len() != 2 || parts[split + 1].len() != 2 || parts[split + 2].len() != 4 {
        return None;
    }
    let name = parts[..split].join(" ");
    if name.is_empty() {
        return None;
    }
    Some((name.clone(), name))
}

impl Store {
    pub fn open(config: PathBuf, default_location: PathBuf) -> Result<Self, AppError> {
        let path = config.join(SETTINGS_FILE);
        let settings = if path.exists() {
            let raw = fs::read_to_string(&path).map_err(read_error)?;
            let file = serde_json::from_str::<SettingsFile>(&raw)
                .map_err(|error| AppError::Decode(error.to_string()))?;
            Settings::from_file(file, &default_location)
        } else {
            Settings::from_file(SettingsFile::default(), &default_location)
        };
        fs::create_dir_all(settings.root_path()).map_err(write_error)?;
        let mut store = Self {
            config,
            default_location,
            topics: Vec::new(),
            pins: Vec::new(),
            root: settings.root_path(),
            settings,
        };
        store.reload()?;
        store.persist_settings()?;
        store.save_topics()?;
        Ok(store)
    }

    pub fn settings(&self) -> Settings {
        self.settings.clone()
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn topics(&self) -> Vec<Topic> {
        self.topics.clone()
    }

    pub fn topic(&self, id: &str) -> Option<Topic> {
        self.topics.iter().find(|topic| topic.id == id).cloned()
    }

    pub fn ensure_topic(&mut self, value: &str) -> Result<Topic, AppError> {
        let name = valid_topic(value)?;
        if let Some(topic) = self
            .topics
            .iter()
            .find(|topic| topic.name.eq_ignore_ascii_case(&name))
        {
            return Ok(topic.clone());
        }
        let now = Utc::now();
        let base = format!(
            "{}_{}",
            crate::settings::folder_component(&name),
            self.settings.stamp(&now)
        );
        let mut directory = base.clone();
        let mut suffix = 2;
        while self.root.join(&directory).exists() {
            directory = format!("{base}-{suffix}");
            suffix += 1;
        }
        let topic = Topic::new(&name, directory, now);
        fs::create_dir(self.root.join(&topic.directory)).map_err(write_error)?;
        self.topics.push(topic.clone());
        self.save_topics()?;
        Ok(topic)
    }

    pub fn add(
        &mut self,
        topic_id: Option<&str>,
        content: &str,
        stamp: Option<&str>,
    ) -> Result<(Option<Topic>, StoredNote), AppError> {
        let content = valid_content(content)?;
        let topic = self.require_topic(topic_id)?;
        let directory = topic.as_ref().map(|topic| topic.directory.clone());
        let created_at = Utc::now();
        let raw_stamp = stamp.unwrap_or("").trim();
        let stamp = if raw_stamp.is_empty() {
            self.settings.stamp(&created_at)
        } else {
            raw_stamp.into()
        };
        let file = self.unique_stem(directory.as_deref(), &stamp);
        let note = StoredNote {
            id: file.clone(),
            content: content.into(),
            created_at,
            file: file.clone(),
            topic: topic
                .as_ref()
                .map(|topic| topic.id.clone())
                .unwrap_or_default(),
            pinned: false,
        };
        let path = self.note_path(directory.as_deref(), &file);
        fs::write(path, format!("{content}\n")).map_err(write_error)?;
        Ok((topic, note))
    }

    pub fn post(
        &mut self,
        topic_id: Option<&str>,
        content: &str,
        stamp: Option<&str>,
    ) -> Result<StoredNote, AppError> {
        for name in crate::wiki::targets(content) {
            self.ensure_topic(&name)?;
        }
        let (_, note) = self.add(topic_id, content, stamp)?;
        Ok(note)
    }

    pub fn update(
        &self,
        topic_id: Option<&str>,
        note_id: &str,
        content: &str,
    ) -> Result<StoredNote, AppError> {
        let content = valid_content(content)?;
        let path = self.existing_path(topic_id, note_id)?;
        fs::write(&path, format!("{content}\n")).map_err(write_error)?;
        let id = path
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        Ok(StoredNote {
            id,
            content: content.into(),
            created_at: created_time(&path),
            file: note_id.into(),
            topic: topic_id.unwrap_or("").into(),
            pinned: self.is_pinned(topic_id.unwrap_or(""), note_id),
        })
    }

    pub fn toggle_pin(&mut self, topic_id: Option<&str>, note_id: &str) -> Result<(), AppError> {
        self.existing_path(topic_id, note_id)?;
        let topic = topic_id.unwrap_or("");
        let found = self
            .pins
            .iter()
            .position(|pin| pin.topic == topic && pin.id == note_id);
        if let Some(index) = found {
            self.pins.remove(index);
        } else {
            self.pins.push(Pin {
                topic: topic.into(),
                id: note_id.into(),
            });
        }
        self.save_pins()
    }

    fn is_pinned(&self, topic: &str, id: &str) -> bool {
        self.pins
            .iter()
            .any(|pin| pin.topic == topic && pin.id == id)
    }

    fn load_pins(&self) -> Result<Vec<Pin>, AppError> {
        let path = self.root.join(PINS_FILE);
        if !path.is_file() {
            return Ok(Vec::new());
        }
        let raw = fs::read_to_string(path).map_err(read_error)?;
        serde_json::from_str(&raw).map_err(|error| AppError::Decode(error.to_string()))
    }

    fn save_pins(&self) -> Result<(), AppError> {
        let data = serde_json::to_string_pretty(&self.pins)
            .map_err(|error| AppError::Write(error.to_string()))?;
        fs::write(self.root.join(PINS_FILE), data).map_err(write_error)
    }

    pub fn delete_note(&mut self, topic_id: Option<&str>, note_id: &str) -> Result<(), AppError> {
        let path = self.existing_path(topic_id, note_id)?;
        fs::remove_file(path).map_err(write_error)?;
        self.pins
            .retain(|pin| pin.topic != topic_id.unwrap_or("") || pin.id != note_id);
        self.save_pins()
    }

    pub fn delete_topic(&mut self, topic_id: &str) -> Result<(), AppError> {
        let topic = self
            .topic(topic_id)
            .ok_or_else(|| AppError::NotFound(topic_id.into()))?;
        let mut linked_files: Vec<(String, PathBuf)> = self
            .files(None)?
            .into_iter()
            .map(|path| (String::new(), path))
            .collect();
        for other in self.topics.iter().filter(|item| item.id != topic.id) {
            linked_files.extend(
                self.files(Some(&other.id))?
                    .into_iter()
                    .map(|path| (other.id.clone(), path)),
            );
        }
        fs::remove_dir_all(self.root.join(&topic.directory)).map_err(write_error)?;
        for (other_id, path) in linked_files {
            let content = fs::read_to_string(&path).map_err(read_error)?;
            if crate::wiki::only_target(&content, &topic.name) {
                let id = path
                    .file_stem()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();
                fs::remove_file(path).map_err(write_error)?;
                self.pins
                    .retain(|pin| pin.topic != other_id || pin.id != id);
            }
        }
        self.topics.retain(|item| item.id != topic_id);
        self.pins.retain(|pin| pin.topic != topic_id);
        self.save_pins()?;
        self.save_topics()
    }

    pub fn read(&self, topic_id: Option<&str>, path: &Path) -> Result<StoredNote, AppError> {
        let content = fs::read_to_string(path).map_err(read_error)?;
        let file = path
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        Ok(StoredNote {
            id: file.clone(),
            content: content.trim_end().into(),
            created_at: created_time(path),
            file: file.clone(),
            topic: topic_id.unwrap_or("").into(),
            pinned: self.is_pinned(topic_id.unwrap_or(""), &file),
        })
    }

    pub fn existing_path(
        &self,
        topic_id: Option<&str>,
        note_id: &str,
    ) -> Result<PathBuf, AppError> {
        let directory = self.topic_directory(topic_id)?;
        let path = self.note_path(directory.as_deref(), note_id);
        if !path.is_file() {
            return Err(AppError::NotFound(note_id.into()));
        }
        Ok(path)
    }

    pub fn files(&self, topic_id: Option<&str>) -> Result<Vec<PathBuf>, AppError> {
        let directory = self.topic_directory(topic_id)?;
        markdown_files(self.root.join(directory.unwrap_or_default()))
    }

    pub fn configure(
        &mut self,
        location: &str,
        folder: &str,
        date_format: &str,
    ) -> Result<Settings, AppError> {
        let settings = Settings::from_parts(location, folder, date_format, &self.default_location)?;
        fs::create_dir_all(settings.root_path()).map_err(write_error)?;
        self.root = settings.root_path();
        self.settings = settings.clone();
        self.reload()?;
        self.persist_settings()?;
        Ok(settings)
    }

    fn require_topic(&self, id: Option<&str>) -> Result<Option<Topic>, AppError> {
        let id = id.unwrap_or("");
        if id.is_empty() || id == ROOT_ID {
            return Ok(None);
        }
        self.topic(id)
            .map(Some)
            .ok_or_else(|| AppError::NotFound(id.into()))
    }

    fn topic_directory(&self, id: Option<&str>) -> Result<Option<String>, AppError> {
        self.require_topic(id)
            .map(|topic| topic.map(|topic| topic.directory))
    }

    fn note_path(&self, directory: Option<&str>, stem: &str) -> PathBuf {
        self.root
            .join(directory.unwrap_or(""))
            .join(format!("{stem}.md"))
    }

    fn unique_stem(&self, directory: Option<&str>, raw: &str) -> String {
        let base = crate::settings::file_stamp(raw);
        let mut candidate = base.clone();
        let mut suffix = 2;
        while self.note_path(directory, &candidate).exists() {
            candidate = format!("{base}-{suffix}");
            suffix += 1;
        }
        candidate
    }

    fn reload(&mut self) -> Result<(), AppError> {
        self.pins = self.load_pins()?;
        let mut topics = Vec::new();
        for entry in fs::read_dir(&self.root).map_err(read_error)? {
            let entry = entry.map_err(read_error)?;
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let directory = entry.file_name().to_string_lossy().to_string();
            if directory.starts_with('.') {
                continue;
            }
            if directory.ends_with("_created") {
                let name = directory.trim_end_matches("_created").to_string();
                topics.push(Topic::new(&name, directory, created_time(&path)));
            }
        }
        if let Some(saved) = self.load_topics()? {
            topics = saved;
        } else {
            for entry in fs::read_dir(&self.root).map_err(read_error)? {
                let entry = entry.map_err(read_error)?;
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }
                let directory = entry.file_name().to_string_lossy().to_string();
                if directory.ends_with("_created") || directory.starts_with('.') {
                    continue;
                }
                if let Some((name, _)) = split_directory(&directory) {
                    topics.push(Topic::new(&name, directory, created_time(&path)));
                }
            }
        }
        self.topics = topics;
        Ok(())
    }

    fn load_topics(&self) -> Result<Option<Vec<Topic>>, AppError> {
        #[derive(serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct TopicFile {
            id: String,
            name: String,
            created_at: DateTime<Utc>,
            directory: String,
        }
        let path = self.root.join(TOPICS_FILE);
        if !path.is_file() {
            return Ok(None);
        }
        let raw = fs::read_to_string(path).map_err(read_error)?;
        let files = serde_json::from_str::<Vec<TopicFile>>(&raw)
            .map_err(|error| AppError::Decode(error.to_string()))?;
        let topics = files
            .into_iter()
            .filter(|topic| self.root.join(&topic.directory).is_dir())
            .map(|topic| Topic {
                id: topic.id,
                name: topic.name,
                created_at: topic.created_at,
                directory: topic.directory,
            })
            .collect();
        Ok(Some(topics))
    }

    fn save_topics(&self) -> Result<(), AppError> {
        let data = serde_json::to_string_pretty(&self.topics)
            .map_err(|error| AppError::Write(error.to_string()))?;
        fs::write(self.root.join(TOPICS_FILE), data).map_err(write_error)
    }

    fn persist_settings(&self) -> Result<(), AppError> {
        fs::create_dir_all(&self.config).map_err(write_error)?;
        let data = serde_json::to_string_pretty(&self.settings.file())
            .map_err(|error| AppError::Write(error.to_string()))?;
        fs::write(self.config.join(SETTINGS_FILE), data).map_err(write_error)
    }
}

pub fn markdown_files(path: PathBuf) -> Result<Vec<PathBuf>, AppError> {
    let mut paths = Vec::new();
    for entry in fs::read_dir(path).map_err(read_error)? {
        let entry = entry.map_err(read_error)?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with('.') && name.to_lowercase().ends_with(".md") && path.is_file() {
            paths.push(path);
        }
    }
    paths.sort();
    Ok(paths)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn fixture() -> (tempfile::TempDir, Store) {
        let dir = tempdir().unwrap();
        let store = Store::open(dir.path().join("config"), dir.path().join("docs")).unwrap();
        (dir, store)
    }

    #[test]
    fn starts_with_an_empty_root() {
        let (_dir, store) = fixture();
        assert!(store.settings().root.contains("Notecord"));
        assert!(store.root().is_dir());
        assert!(store.topics().is_empty());
    }

    #[test]
    fn writes_a_plain_root_markdown_file() {
        let (_dir, mut store) = fixture();
        let (topic, note) = store.add(None, "hello", Some("stamp")).unwrap();
        assert!(topic.is_none());
        assert_eq!(note.file, "stamp");
        assert_eq!(
            fs::read_to_string(store.root().join("stamp.md")).unwrap(),
            "hello\n"
        );
    }

    #[test]
    fn creates_a_deeplink_directory() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        assert_eq!(topic.name, "Notes");
        assert!(topic.directory.starts_with("Notes_"));
        assert!(store.root().join(&topic.directory).is_dir());
    }

    #[test]
    fn preserves_spaces_in_a_deeplink_directory() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("New Folder").unwrap();
        assert!(topic.directory.starts_with("New Folder_"));
    }

    #[test]
    fn reuses_a_deeplink_case_insensitively() {
        let (_dir, mut store) = fixture();
        let first = store.ensure_topic("Notes").unwrap();
        let second = store.ensure_topic("notes").unwrap();
        assert_eq!(first.id, second.id);
        assert_eq!(store.topics().len(), 1);
    }

    #[test]
    fn writes_each_message_into_the_deeplink_folder() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Deeplink").unwrap();
        store.add(Some(&topic.id), "first", Some("one")).unwrap();
        let (_, second) = store.add(Some(&topic.id), "second", Some("two")).unwrap();
        assert_eq!(second.topic, topic.id);
        assert_eq!(store.files(Some(&topic.id)).unwrap().len(), 2);
        assert!(store.root().join(&topic.directory).join("one.md").exists());
        assert!(store.root().join(&topic.directory).join("two.md").exists());
        assert!(!store.root().join("one.md").exists());
    }

    #[test]
    fn avoids_colliding_file_names() {
        let (_dir, mut store) = fixture();
        store.add(None, "first", Some("stamp")).unwrap();
        let (_, second) = store.add(None, "second", Some("stamp")).unwrap();
        assert_eq!(second.file, "stamp-2");
    }

    #[test]
    fn persists_and_scans_topic_directories() {
        let (dir, mut store) = fixture();
        let topic = store.ensure_topic("Deep link").unwrap();
        store.add(Some(&topic.id), "hello", Some("stamp")).unwrap();
        let reopened = Store::open(dir.path().join("config"), dir.path().join("docs")).unwrap();
        assert_eq!(reopened.topics().len(), 1);
        let loaded = reopened
            .read(
                Some(&topic.id),
                &reopened.root().join(topic.path_for_tests()),
            )
            .unwrap();
        assert_eq!(loaded.content, "hello");
    }

    impl Topic {
        fn path_for_tests(&self) -> PathBuf {
            PathBuf::from(&self.directory).join("stamp.md")
        }
    }

    #[test]
    fn scans_plain_markdown_files_in_a_topic() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        fs::write(
            store.root().join(&topic.directory).join("random.md"),
            "imported",
        )
        .unwrap();
        let reopened = Store::open(store.config.clone(), store.default_location.clone()).unwrap();
        let notes = reopened.files(Some(&topic.id)).unwrap();
        assert!(
            notes
                .iter()
                .any(|path| path.file_stem().unwrap() == "random")
        );
    }

    #[test]
    fn ignores_hidden_files_and_nested_files() {
        let (_dir, store) = fixture();
        fs::write(store.root().join(".hidden.md"), "hidden").unwrap();
        fs::write(store.root().join("plain.txt"), "text").unwrap();
        assert!(store.files(None).unwrap().is_empty());
    }

    #[test]
    fn reads_a_root_note() {
        let (_dir, store) = fixture();
        fs::write(store.root().join("stamp.md"), "hello\n\n").unwrap();
        let note = store.read(None, &store.root().join("stamp.md")).unwrap();
        assert_eq!(note.content, "hello");
        assert_eq!(note.topic, "");
    }

    #[test]
    fn updates_a_root_file() {
        let (_dir, mut store) = fixture();
        store.add(None, "before", Some("stamp")).unwrap();
        let updated = store.update(None, "stamp", "after").unwrap();
        assert_eq!(updated.content, "after");
        assert_eq!(
            fs::read_to_string(store.root().join("stamp.md")).unwrap(),
            "after\n"
        );
    }

    #[test]
    fn updates_a_topic_file() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        store.add(Some(&topic.id), "before", Some("stamp")).unwrap();
        let updated = store.update(Some(&topic.id), "stamp", "after").unwrap();
        assert_eq!(updated.topic, topic.id);
        assert_eq!(updated.content, "after");
    }

    #[test]
    fn rejects_missing_topics_and_notes() {
        let (_dir, store) = fixture();
        assert!(store.update(Some("missing"), "note", "content").is_err());
        assert!(store.update(None, "missing", "content").is_err());
        assert!(store.files(Some("missing")).is_err());
    }

    #[test]
    fn rejects_empty_content() {
        let (_dir, mut store) = fixture();
        assert!(matches!(
            store.add(None, "  ", None),
            Err(AppError::EmptyContent)
        ));
        fs::write(store.root().join("stamp.md"), "hello").unwrap();
        assert!(matches!(
            store.update(None, "stamp", "  "),
            Err(AppError::EmptyContent)
        ));
    }

    #[test]
    fn deeplinks_stay_in_the_root_stream() {
        let (_dir, mut store) = fixture();
        let note = store
            .post(None, "thought on [[test]]", Some("root"))
            .unwrap();
        assert_eq!(note.topic, "");
        assert_eq!(note.content, "thought on [[test]]");
        assert!(store.root().join("root.md").exists());
        assert_eq!(store.topics().len(), 1);
        let folder = &store.topics()[0].directory;
        assert!(store.root().join(folder).is_dir());
        assert!(store.files(Some(folder)).unwrap().is_empty());
    }

    #[test]
    fn deeplinks_stay_inside_the_current_topic() {
        let (_dir, mut store) = fixture();
        let current = store.ensure_topic("Current").unwrap();
        let note = store
            .post(Some(&current.id), "see [[Other]]", None)
            .unwrap();
        assert_eq!(note.id, note.file);
        assert_eq!(note.topic, current.id);
        assert!(store.files(Some(&current.id)).unwrap().len() == 1);
        assert!(store.files(None).unwrap().is_empty());
    }

    #[test]
    fn repeated_deeplinks_reuse_one_folder() {
        let (_dir, mut store) = fixture();
        store.post(None, "[[test]]", None).unwrap();
        store.post(None, "again [[test]]", None).unwrap();
        assert_eq!(store.topics().len(), 1);
        assert_eq!(store.files(None).unwrap().len(), 2);
    }

    #[test]
    fn every_message_is_a_plain_markdown_file() {
        let (_dir, mut store) = fixture();
        store
            .post(None, "[[Notes]]\n\nplain body", Some("note"))
            .unwrap();
        let raw = fs::read_to_string(store.note_path(None, "note")).unwrap();
        assert_eq!(raw, "[[Notes]]\n\nplain body\n");
        assert!(!raw.starts_with("---"));
    }

    #[test]
    fn rejects_empty_topic_names() {
        let (_dir, mut store) = fixture();
        assert!(store.ensure_topic("  ").is_err());
        assert!(store.ensure_topic("///").is_err());
    }

    #[test]
    fn persists_settings() {
        let (dir, store) = fixture();
        let raw = fs::read_to_string(dir.path().join("config/settings.json")).unwrap();
        assert!(raw.contains("dateFormat"));
        assert!(store.root().is_dir());
    }

    #[test]
    fn deletes_a_root_message_file() {
        let (_dir, mut store) = fixture();
        store.add(None, "delete me", Some("stamp")).unwrap();
        store.delete_note(None, "stamp").unwrap();
        assert!(store.files(None).unwrap().is_empty());
    }

    #[test]
    fn deletes_one_topic_message_without_deleting_the_folder() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        store.add(Some(&topic.id), "one", Some("one")).unwrap();
        store.add(Some(&topic.id), "two", Some("two")).unwrap();
        store.delete_note(Some(&topic.id), "one").unwrap();
        assert!(store.root().join(&topic.directory).is_dir());
        assert_eq!(store.files(Some(&topic.id)).unwrap().len(), 1);
    }

    #[test]
    fn deleting_a_missing_file_is_an_error() {
        let (_dir, mut store) = fixture();
        assert!(store.delete_note(None, "missing").is_err());
    }

    #[test]
    fn deletes_a_topic_and_its_contents() {
        let (dir, mut store) = fixture();
        let first = store.ensure_topic("First").unwrap();
        let second = store.ensure_topic("Second").unwrap();
        store.add(Some(&first.id), "inside", Some("stamp")).unwrap();
        store.delete_topic(&first.id).unwrap();
        assert!(!store.root().join(&first.directory).exists());
        assert!(store.root().join(&second.directory).exists());
        let reopened = Store::open(dir.path().join("config"), dir.path().join("docs")).unwrap();
        assert_eq!(reopened.topics().len(), 1);
        assert_eq!(reopened.topics()[0].name, "Second");
    }

    #[test]
    fn deletes_only_link_messages_when_their_folder_is_deleted() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        let other = store.ensure_topic("Other").unwrap();
        store.add(None, "[[Notes]]", Some("empty-link")).unwrap();
        store
            .add(None, "  [[notes]] \n", Some("spaced-link"))
            .unwrap();
        store
            .add(None, "[[Notes]] keep this", Some("mixed"))
            .unwrap();
        store.add(None, "[[Other]]", Some("other-link")).unwrap();
        store
            .add(Some(&other.id), "[[Notes]]", Some("nested-link"))
            .unwrap();
        store.delete_topic(&topic.id).unwrap();
        let root: Vec<_> = store
            .files(None)
            .unwrap()
            .iter()
            .filter_map(|path| path.file_stem())
            .map(|stem| stem.to_string_lossy().to_string())
            .collect();
        assert_eq!(root, vec!["mixed", "other-link"]);
        let nested = store.files(Some(&other.id)).unwrap();
        assert!(nested.is_empty());
    }

    #[test]
    fn deleting_a_missing_topic_is_an_error() {
        let (_dir, mut store) = fixture();
        assert!(store.delete_topic("missing").is_err());
    }

    #[test]
    fn pins_persist_and_toggle_off() {
        let (dir, mut store) = fixture();
        store.add(None, "pin me", Some("stamp")).unwrap();
        store.toggle_pin(None, "stamp").unwrap();
        let path = store.existing_path(None, "stamp").unwrap();
        assert!(store.read(None, &path).unwrap().pinned);
        let reopened = Store::open(dir.path().join("config"), dir.path().join("docs")).unwrap();
        assert!(reopened.read(None, &path).unwrap().pinned);
        store.toggle_pin(None, "stamp").unwrap();
        assert!(!store.read(None, &path).unwrap().pinned);
    }

    #[test]
    fn pins_are_scoped_to_their_folder() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        store.add(None, "root", Some("stamp")).unwrap();
        store.add(Some(&topic.id), "nested", Some("stamp")).unwrap();
        store.toggle_pin(None, "stamp").unwrap();
        let nested = store.existing_path(Some(&topic.id), "stamp").unwrap();
        assert!(!store.read(Some(&topic.id), &nested).unwrap().pinned);
    }

    #[test]
    fn missing_notes_cannot_be_pinned() {
        let (_dir, mut store) = fixture();
        assert!(store.toggle_pin(None, "missing").is_err());
        assert!(store.load_pins().unwrap().is_empty());
    }

    #[test]
    fn deleting_notes_and_folders_removes_their_pins() {
        let (_dir, mut store) = fixture();
        let topic = store.ensure_topic("Notes").unwrap();
        store.add(None, "root", Some("root-stamp")).unwrap();
        store
            .add(Some(&topic.id), "nested", Some("nested-stamp"))
            .unwrap();
        store.toggle_pin(None, "root-stamp").unwrap();
        store.toggle_pin(Some(&topic.id), "nested-stamp").unwrap();
        store.delete_note(None, "root-stamp").unwrap();
        assert!(store.load_pins().unwrap().len() == 1);
        store.delete_topic(&topic.id).unwrap();
        assert!(store.load_pins().unwrap().is_empty());
    }

    #[test]
    fn changes_the_root_folder() {
        let (dir, mut store) = fixture();
        let other = dir.path().join("other");
        let settings = store
            .configure(&other.to_string_lossy(), "Second", "DD mm yyyy")
            .unwrap();
        assert_eq!(settings.folder, "Second");
        assert!(other.join("Second").is_dir());
        let reopened = Store::open(dir.path().join("config"), dir.path().join("docs")).unwrap();
        assert_eq!(reopened.settings().folder, "Second");
    }
}
