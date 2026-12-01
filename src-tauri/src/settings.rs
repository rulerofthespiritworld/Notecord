use std::path::{Path, PathBuf};

use chrono::{DateTime, Datelike, Local, NaiveDateTime, Timelike, Utc};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

pub const DEFAULT_FOLDER: &str = "Notecord";
pub const DEFAULT_FORMAT: &str = "dd_mm_yyyy_hh_mm_ss";
const DEFAULT_DISPLAY_FORMAT: &str = "DD/mm/yyyy HH:mm:ss";
const LEGACY_FORMAT: &str = "DDMMYYYY_HHmmss";

const RESERVED: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingsFile {
    pub location: Option<String>,
    pub folder: String,
    pub date_format: String,
}

impl Default for SettingsFile {
    fn default() -> Self {
        Self {
            location: None,
            folder: DEFAULT_FOLDER.into(),
            date_format: DEFAULT_FORMAT.into(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub location: String,
    pub folder: String,
    pub date_format: String,
    pub root: String,
}

fn home_directory() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

fn expand_location(raw: &str, default: &Path) -> PathBuf {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return default.to_path_buf();
    }
    if trimmed == "~" {
        return home_directory().unwrap_or_else(|| default.to_path_buf());
    }
    if let (Some(rest), Some(home)) = (trimmed.strip_prefix("~/"), home_directory()) {
        return home.join(rest);
    }
    let location = PathBuf::from(trimmed);
    if location.is_absolute() {
        location
    } else {
        default.join(location)
    }
}

pub fn normalize_title(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(120)
        .collect()
}

fn reserved(name: &str) -> bool {
    let base = name.split('.').next().unwrap_or(name);
    RESERVED.contains(&base.to_uppercase().as_str())
}

fn sanitize(value: &str, keep_spaces: bool) -> String {
    let mut out = String::new();
    let mut separated = false;
    for ch in value.trim().chars() {
        if ch.is_alphanumeric() || matches!(ch, '-' | '_' | '.') || (keep_spaces && ch == ' ') {
            out.push(ch);
            separated = matches!(ch, '-' | '.' | ' ');
            continue;
        }
        let marker = if keep_spaces || out.ends_with(' ') || out.ends_with('-') {
            ""
        } else {
            "-"
        };
        if !separated && !out.is_empty() {
            out.push_str(marker);
            separated = true;
        }
    }
    out.trim_matches(['-', '.', ' ']).chars().take(80).collect()
}

pub fn file_component(value: &str) -> String {
    sanitize(value, false)
}

pub fn folder_component(value: &str) -> String {
    let title = sanitize(value, true);
    if reserved(&title) {
        format!("_{title}")
    } else {
        title
    }
}

pub fn file_stamp(raw: &str) -> String {
    let safe = file_component(raw);
    if safe.is_empty() { "note".into() } else { safe }
}

fn folder_name(raw: &str) -> String {
    let safe = folder_component(raw);
    if safe.is_empty() {
        DEFAULT_FOLDER.into()
    } else {
        safe
    }
}

fn format_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case(LEGACY_FORMAT) {
        DEFAULT_FORMAT.into()
    } else {
        trimmed.chars().take(64).collect()
    }
}

pub fn time_position(pattern: &str) -> usize {
    pattern
        .find("HH")
        .or_else(|| pattern.find("hh"))
        .unwrap_or(pattern.len())
}

fn replace_date(value: &str, date: &NaiveDateTime) -> String {
    let tokens = [
        ("YYYY", format!("{:04}", date.year())),
        ("yyyy", format!("{:04}", date.year())),
        ("YY", format!("{:02}", date.year().rem_euclid(100))),
        ("yy", format!("{:02}", date.year().rem_euclid(100))),
        ("DD", format!("{:02}", date.day())),
        ("dd", format!("{:02}", date.day())),
        ("MM", format!("{:02}", date.month())),
        ("mm", format!("{:02}", date.month())),
    ];
    let mut out = value.to_string();
    for (token, replacement) in tokens {
        out = out.replace(token, &replacement);
    }
    out
}

fn replace_time(value: &str, date: &NaiveDateTime) -> String {
    let tokens = [
        ("HH", format!("{:02}", date.hour())),
        ("hh", format!("{:02}", date.hour())),
        ("mm", format!("{:02}", date.minute())),
        ("ss", format!("{:02}", date.second())),
    ];
    let mut out = value.to_string();
    for (token, replacement) in tokens {
        out = out.replace(token, &replacement);
    }
    out
}

pub fn format_stamp(pattern: &str, date: &DateTime<Utc>) -> String {
    let local = date.with_timezone(&Local).naive_local();
    let split = time_position(pattern);
    let day = replace_date(&pattern[..split], &local);
    let time = replace_time(&pattern[split..], &local);
    file_stamp(&format!("{day}{time}"))
}

pub fn format_display(pattern: &str, date: &DateTime<Utc>) -> String {
    let local = date.with_timezone(&Local).naive_local();
    let split = time_position(pattern);
    let day = replace_date(&pattern[..split], &local);
    let time = replace_time(&pattern[split..], &local);
    format!("{day}{time}")
}

impl Settings {
    pub fn from_file(file: SettingsFile, default_location: &Path) -> Self {
        let location = expand_location(file.location.as_deref().unwrap_or(""), default_location);
        let folder = folder_name(&file.folder);
        let root = location.join(&folder);
        Self {
            location: location.to_string_lossy().to_string(),
            folder,
            date_format: format_name(&file.date_format),
            root: root.to_string_lossy().to_string(),
        }
    }

    pub fn from_parts(
        location: &str,
        folder: &str,
        date_format: &str,
        default_location: &Path,
    ) -> Result<Self, AppError> {
        let safe_folder = folder_component(folder);
        if safe_folder.is_empty() {
            return Err(AppError::InvalidSettings(
                "the notebook folder needs a name".into(),
            ));
        }
        if date_format.trim().is_empty() {
            return Err(AppError::InvalidSettings(
                "the date format cannot be empty".into(),
            ));
        }
        let location = expand_location(location, default_location);
        let root = location.join(&safe_folder);
        Ok(Self {
            location: location.to_string_lossy().to_string(),
            folder: safe_folder,
            date_format: format_name(date_format),
            root: root.to_string_lossy().to_string(),
        })
    }

    pub fn root_path(&self) -> PathBuf {
        PathBuf::from(&self.root)
    }

    pub fn file(&self) -> SettingsFile {
        SettingsFile {
            location: Some(self.location.clone()),
            folder: self.folder.clone(),
            date_format: self.date_format.clone(),
        }
    }

    pub fn stamp(&self, date: &DateTime<Utc>) -> String {
        format_stamp(DEFAULT_FORMAT, date)
    }

    pub fn display(&self, date: &DateTime<Utc>) -> String {
        let pattern = if self.date_format == DEFAULT_FORMAT {
            DEFAULT_DISPLAY_FORMAT
        } else {
            &self.date_format
        };
        format_display(pattern, date)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;
    use tempfile::tempdir;

    fn date() -> DateTime<Utc> {
        DateTime::parse_from_rfc3339("2026-12-01T16:10:41Z")
            .unwrap()
            .with_timezone(&Utc)
    }

    fn naive() -> NaiveDateTime {
        NaiveDate::from_ymd_opt(2026, 12, 1)
            .unwrap()
            .and_hms_opt(16, 10, 41)
            .unwrap()
    }

    #[test]
    fn formats_the_default_stamp() {
        let local = naive();
        let split = time_position(DEFAULT_FORMAT);
        assert_eq!(
            format!(
                "{}{}",
                replace_date(&DEFAULT_FORMAT[..split], &local),
                replace_time(&DEFAULT_FORMAT[split..], &local)
            ),
            "01_12_2026_16_10_41"
        );
    }

    #[test]
    fn display_keeps_the_users_separators() {
        let formatted = format_display("DD/mm/yyyy HH:mm:ss", &date());
        assert!(formatted.contains('/'));
        assert!(formatted.contains(':'));
        assert_eq!(formatted.split(['/', ':']).count(), 5);
    }

    #[test]
    fn stamp_sanitizes_separators() {
        let settings = Settings::from_file(
            SettingsFile {
                date_format: "DD/mm/yyyy HH:mm:ss".into(),
                ..Default::default()
            },
            Path::new("/tmp"),
        );
        let stamp = settings.stamp(&date());
        assert!(!stamp.contains('/'));
        assert!(!stamp.contains(':'));
        assert!(
            stamp
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
        );
    }

    #[test]
    fn time_position_finds_lowercase_hours() {
        assert_eq!(time_position("dd_mm_yyyy_hh_mm_ss"), 11);
    }

    #[test]
    fn file_component_replaces_unsafe_characters() {
        assert_eq!(file_component("a/b:c*d?e"), "a-b-c-d-e");
    }

    #[test]
    fn folder_names_keep_spaces_and_remove_slashes() {
        assert_eq!(folder_component("New Folder/Notes"), "New FolderNotes");
        assert_eq!(folder_component("CON"), "_CON");
    }

    #[test]
    fn normalizes_titles_without_changing_display() {
        assert_eq!(normalize_title("  Deep   link "), "Deep link");
        assert_eq!(
            file_component(normalize_title("My / Note").as_str()),
            "My-Note"
        );
    }

    #[test]
    fn builds_the_default_root() {
        let dir = tempdir().unwrap();
        let settings = Settings::from_file(SettingsFile::default(), dir.path());
        assert_eq!(settings.folder, DEFAULT_FOLDER);
        assert_eq!(settings.date_format, DEFAULT_FORMAT);
        assert_eq!(
            settings.root,
            dir.path().join(DEFAULT_FOLDER).to_string_lossy()
        );
    }

    #[test]
    fn expands_a_custom_location() {
        let dir = tempdir().unwrap();
        let settings = Settings::from_parts(
            &dir.path().to_string_lossy(),
            "My Notes",
            DEFAULT_FORMAT,
            Path::new("/fallback"),
        )
        .unwrap();
        assert_eq!(settings.folder, "My Notes");
        assert_eq!(settings.root, dir.path().join("My Notes").to_string_lossy());
    }

    #[test]
    fn resolves_relative_locations() {
        let dir = tempdir().unwrap();
        let settings =
            Settings::from_parts("notes", DEFAULT_FOLDER, DEFAULT_FORMAT, dir.path()).unwrap();
        assert_eq!(
            settings.location,
            dir.path().join("notes").to_string_lossy()
        );
    }

    #[test]
    fn upgrades_legacy_compact_settings() {
        assert_eq!(format_name(LEGACY_FORMAT), DEFAULT_FORMAT);
        assert_eq!(format_name("ddmmyyyy_hhmmss"), DEFAULT_FORMAT);
        let settings = Settings::from_file(SettingsFile::default(), Path::new("/tmp"));
        assert_eq!(settings.date_format, DEFAULT_FORMAT);
    }

    #[test]
    fn always_stamps_files_with_separators() {
        let settings = Settings::from_file(
            SettingsFile {
                date_format: "DD/mm/yyyy HH:mm:ss".into(),
                ..Default::default()
            },
            Path::new("/tmp"),
        );
        let stamp = settings.stamp(&date());
        assert_eq!(stamp.split('_').count(), 6);
        assert_eq!(stamp.chars().filter(|ch| *ch == '_').count(), 5);
        assert!(!stamp.contains('/'));
        assert!(!stamp.contains(':'));
    }

    #[test]
    fn displays_real_time_instead_of_the_filename_stamp() {
        let settings = Settings::from_file(SettingsFile::default(), Path::new("/tmp"));
        let display = settings.display(&date());
        assert!(display.contains('/'));
        assert!(display.contains(':'));
        assert!(!display.contains('_'));
        assert_eq!(display.len(), 19);
    }

    #[test]
    fn custom_display_patterns_are_preserved() {
        let settings = Settings::from_file(
            SettingsFile {
                date_format: "yyyy.yy.yy HH:mm:ss".into(),
                ..Default::default()
            },
            Path::new("/tmp"),
        );
        assert_eq!(
            settings.display(&date()),
            format_display(&settings.date_format, &date())
        );
    }

    #[test]
    fn validates_settings() {
        let dir = tempdir().unwrap();
        assert!(Settings::from_parts("", "   ", DEFAULT_FORMAT, dir.path()).is_err());
        assert!(Settings::from_parts("", DEFAULT_FOLDER, "  ", dir.path()).is_err());
    }

    #[test]
    fn round_trips_a_display_stamp() {
        let settings = Settings::from_file(
            SettingsFile {
                date_format: "DD/mm/yyyy HH:mm:ss".into(),
                ..Default::default()
            },
            Path::new("/tmp"),
        );
        let display = settings.display(&date());
        let stamp = settings.stamp(&date());
        assert_eq!(display.len(), 19);
        assert!(stamp.len() >= 19);
    }
}
