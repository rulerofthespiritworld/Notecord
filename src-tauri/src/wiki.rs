use std::sync::OnceLock;

use regex::Regex;

#[derive(Clone, Debug, PartialEq)]
pub struct WikiLink {
    pub target: String,
    pub label: String,
    pub start: usize,
    pub end: usize,
}

fn pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(r"\[\[([^\[\]\n]+)\]\]").unwrap())
}

fn normalize(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean(inner: &str) -> Option<(String, String)> {
    let (target, label) = inner.split_once('|').unwrap_or((inner, inner));
    let target = normalize(target);
    if target.is_empty() || target.chars().count() > 120 {
        return None;
    }
    let label = normalize(label);
    Some((
        target.clone(),
        if label.is_empty() { target } else { label },
    ))
}

fn is_fence(line: &str) -> bool {
    let trimmed = line.trim_start();
    trimmed.starts_with("```") || trimmed.starts_with("~~~")
}

fn mask_inline_code(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut rest = line;
    while let Some(start) = rest.find('`') {
        let run = rest[start..].chars().take_while(|ch| *ch == '`').count();
        let marker = &rest[start..start + run];
        let Some(offset) = rest[start + run..].find(marker) else {
            break;
        };
        let end = start + run + offset + run;
        out.push_str(&rest[..start]);
        out.push_str(&" ".repeat(end - start));
        rest = &rest[end..];
    }
    out.push_str(rest);
    out
}

pub fn find_in_text(text: &str) -> Vec<WikiLink> {
    pattern()
        .find_iter(text)
        .filter(|found| {
            let prefix = &text[..found.start()];
            let opens = prefix.matches("[[").count();
            let closes = prefix.matches("]]").count();
            opens == closes && !prefix.ends_with('\\')
        })
        .filter_map(|found| {
            let inner = found
                .as_str()
                .trim_start_matches("[[")
                .trim_end_matches("]]");
            let (target, label) = clean(inner)?;
            Some(WikiLink {
                target,
                label,
                start: found.start(),
                end: found.end(),
            })
        })
        .collect()
}

pub fn links(markdown: &str) -> Vec<WikiLink> {
    let mut out = Vec::new();
    let mut fence = false;
    for line in markdown.split('\n') {
        if is_fence(line) {
            fence = !fence;
            continue;
        }
        if fence {
            continue;
        }
        out.extend(find_in_text(&mask_inline_code(line)));
    }
    out
}

pub fn targets(markdown: &str) -> Vec<String> {
    let mut seen = Vec::new();
    let mut out = Vec::new();
    for link in links(markdown) {
        let key = link.target.to_lowercase();
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        out.push(link.target);
    }
    out
}

pub fn only_target(markdown: &str, target: &str) -> bool {
    let trimmed = markdown.trim();
    let mut found = links(trimmed).into_iter();
    let Some(link) = found.next() else {
        return false;
    };
    if link.start != 0 || link.end != trimmed.len() {
        return false;
    }
    if !link.target.eq_ignore_ascii_case(target) {
        return false;
    }
    found.next().is_none()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(text: &str) -> Vec<(String, String)> {
        links(text)
            .into_iter()
            .map(|link| (link.target, link.label))
            .collect()
    }

    #[test]
    fn finds_a_link() {
        assert_eq!(
            found("hello [[John]] there"),
            vec![("John".into(), "John".into())]
        );
    }

    #[test]
    fn finds_several_links() {
        assert_eq!(
            found("[[Jane]] and [[John]]"),
            vec![
                ("Jane".into(), "Jane".into()),
                ("John".into(), "John".into())
            ]
        );
    }

    #[test]
    fn reads_aliases() {
        assert_eq!(
            found("[[John|Johnny]]"),
            vec![("John".into(), "Johnny".into())]
        );
    }

    #[test]
    fn collapses_whitespace() {
        assert_eq!(
            found("[[  Big   Note  ]]"),
            vec![("Big Note".into(), "Big Note".into())]
        );
    }

    #[test]
    fn ignores_empty_links() {
        assert!(found("[[]] and [[   ]]").is_empty());
    }

    #[test]
    fn ignores_nested_brackets() {
        assert!(found("[[a [[b]]").is_empty());
    }

    #[test]
    fn ignores_fenced_code() {
        let text = "```md\n[[hidden]]\n```\n[[shown]]";
        assert_eq!(found(text), vec![("shown".into(), "shown".into())]);
    }

    #[test]
    fn ignores_inline_code() {
        let text = "`[[hidden]]` and [[shown]]";
        assert_eq!(found(text), vec![("shown".into(), "shown".into())]);
    }

    #[test]
    fn ignores_escaped_links() {
        assert!(found(r"\[[hidden]]").is_empty());
    }

    #[test]
    fn keeps_line_positions() {
        let link = links("ab [[John]] cd").remove(0);
        assert_eq!(link.start, 3);
        assert_eq!(link.end, 11);
    }

    #[test]
    fn deduplicates_targets_case_insensitively() {
        assert_eq!(targets("[[John]] [[john]] [[Jane]]"), vec!["John", "Jane"]);
    }

    #[test]
    fn missing_links_are_empty() {
        assert!(targets("plain text").is_empty());
    }

    #[test]
    fn matches_a_link_only_message() {
        assert!(only_target("[[Notes]]", "Notes"));
        assert!(only_target("  [[notes]] \n", "Notes"));
        assert!(only_target("[[Notes|my notes]]", "Notes"));
    }

    #[test]
    fn preserves_messages_with_other_content() {
        assert!(!only_target("hello [[Notes]]", "Notes"));
        assert!(!only_target("[[Notes]] hello", "Notes"));
        assert!(!only_target("[[Notes]] [[Other]]", "Notes"));
        assert!(!only_target("[[Other]]", "Notes"));
        assert!(!only_target("`[[Notes]]`", "Notes"));
    }

    #[test]
    fn supports_unicode_titles() {
        assert_eq!(
            found("[[Café ☕]]"),
            vec![("Café ☕".into(), "Café ☕".into())]
        );
    }
}
