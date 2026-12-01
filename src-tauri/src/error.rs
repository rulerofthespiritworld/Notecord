use serde::Serialize;
use serde::ser::{SerializeStruct, Serializer};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("note content cannot be empty")]
    EmptyContent,
    #[error("note {0} was not found")]
    NotFound(String),
    #[error("the notebook is busy")]
    Locked,
    #[error("invalid notebook settings: {0}")]
    InvalidSettings(String),
    #[error("could not read the notebook: {0}")]
    Read(String),
    #[error("could not write the notebook: {0}")]
    Write(String),
    #[error("the notebook data is invalid: {0}")]
    Decode(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::EmptyContent => "empty_content",
            Self::NotFound(_) => "not_found",
            Self::Locked => "locked",
            Self::InvalidSettings(_) => "invalid_settings",
            Self::Read(_) => "read_failed",
            Self::Write(_) => "write_failed",
            Self::Decode(_) => "decode_failed",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let mut state = serializer.serialize_struct("AppError", 2)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let value = serde_json::to_value(AppError::NotFound("abc".into())).unwrap();
        assert_eq!(value["code"], "not_found");
        assert!(value["message"].as_str().unwrap().contains("abc"));
    }

    #[test]
    fn empty_content_has_a_stable_code() {
        assert_eq!(AppError::EmptyContent.code(), "empty_content");
    }

    #[test]
    fn settings_errors_have_a_stable_code() {
        assert_eq!(
            AppError::InvalidSettings("folder".into()).code(),
            "invalid_settings"
        );
    }

    #[test]
    fn storage_errors_expose_their_message() {
        let error = AppError::Write("disk full".into());
        assert!(error.to_string().contains("disk full"));
    }
}
