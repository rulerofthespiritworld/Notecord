use std::collections::HashSet;
use std::sync::OnceLock;

use regex::Regex;

pub struct Tagged {
    pub body: String,
    pub tags: Vec<String>,
}

fn tag_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(r"(^|[\s(])#([A-Za-z0-9][A-Za-z0-9_-]*)").unwrap())
}

fn is_fence(line: &str) -> bool {
    let trimmed = line.trim_start();
    trimmed.starts_with("```") || trimmed.starts_with("~~~")
}

fn backtick_run(text: &str) -> usize {
    text.chars().take_while(|ch| *ch == '`').count()
}

fn collapse_spaces(line: &str) -> String {
    let lead = line
        .chars()
        .take_while(|ch| *ch == ' ' || *ch == '\t')
        .count();
    let (head, tail) = line.split_at(lead);
    let mut out = String::from(head);
    let mut chars = tail.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch != ' ' && ch != '\t' {
            out.push(ch);
            continue;
        }
        let mut run = 1;
        while matches!(chars.peek(), Some(' ') | Some('\t')) {
            chars.next();
            run += 1;
        }
        out.push(if run >= 2 { ' ' } else { ch });
    }
    out.trim_end_matches([' ', '\t']).to_string()
}

fn strip_tags(text: &str, tags: &mut Vec<String>) -> String {
    let pattern = tag_pattern();
    let mut out = String::new();
    let mut last = 0;
    for capture in pattern.captures_iter(text) {
        let whole = capture.get(0).unwrap();
        let prefix = capture.get(1).unwrap();
        let tag = capture.get(2).unwrap();
        out.push_str(&text[last..prefix.start()]);
        out.push_str(prefix.as_str());
        tags.push(tag.as_str().to_string());
        last = whole.end();
    }
    out.push_str(&text[last..]);
    out
}

fn strip_line(line: &str, tags: &mut Vec<String>) -> String {
    let mut out = String::new();
    let mut rest = line;
    while let Some((start, end)) = marker(rest) {
        out.push_str(&strip_tags(&rest[..start], tags));
        out.push_str(&rest[start..end]);
        rest = &rest[end..];
    }
    out.push_str(&strip_tags(rest, tags));
    collapse_spaces(&out)
}

fn code_span(rest: &str) -> Option<(usize, usize)> {
    let start = rest.find('`')?;
    let run = backtick_run(&rest[start..]);
    let marker = &rest[start..start + run];
    let offset = rest[start + run..].find(marker)?;
    Some((start, start + run + offset + run))
}

fn wiki_span(rest: &str) -> Option<(usize, usize)> {
    let start = rest.find("[[")?;
    let offset = rest[start + 2..].find("]]")?;
    Some((start, start + 2 + offset + 2))
}

fn marker(rest: &str) -> Option<(usize, usize)> {
    match (code_span(rest), wiki_span(rest)) {
        (Some(code), Some(wiki)) => Some(if code.0 <= wiki.0 { code } else { wiki }),
        (code, wiki) => code.or(wiki),
    }
}

fn unique(tags: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for tag in tags {
        if !seen.insert(tag.to_lowercase()) {
            continue;
        }
        out.push(tag);
    }
    out
}

pub fn extract(markdown: &str) -> Tagged {
    let mut tags = Vec::new();
    let mut fence = false;
    let mut lines = Vec::new();
    for line in markdown.split('\n') {
        if is_fence(line) {
            fence = !fence;
            lines.push(line.to_string());
            continue;
        }
        let stripped = if fence {
            line.to_string()
        } else {
            strip_line(line, &mut tags)
        };
        lines.push(stripped.trim_end().to_string());
    }
    Tagged {
        body: lines.join("\n"),
        tags: unique(tags),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tags(markdown: &str) -> Vec<String> {
        extract(markdown).tags
    }

    fn body(markdown: &str) -> String {
        extract(markdown).body
    }

    #[test]
    fn collects_trailing_tags() {
        assert_eq!(tags("hello #world #again"), vec!["world", "again"]);
    }

    #[test]
    fn removes_tags_from_the_body() {
        assert_eq!(body("hello #world"), "hello");
    }

    #[test]
    fn keeps_hashes_inside_code_fences() {
        let input = "```sh\ncargo build #tag\n```\n\nafter #real";
        assert_eq!(body(input), "```sh\ncargo build #tag\n```\n\nafter");
        assert_eq!(tags(input), vec!["real"]);
    }

    #[test]
    fn keeps_hashes_inside_inline_code() {
        let input = "run `echo #tag` and #real";
        assert_eq!(body(input), "run `echo #tag` and");
        assert_eq!(tags(input), vec!["real"]);
    }

    #[test]
    fn deduplicates_tags_case_insensitively() {
        assert_eq!(tags("#Rust #rust #RUST"), vec!["Rust"]);
    }

    #[test]
    fn ignores_headings_without_text() {
        let input = "# heading\n## another";
        assert!(tags(input).is_empty());
        assert_eq!(body(input), input);
    }

    #[test]
    fn matches_after_opening_parenthesis() {
        assert_eq!(tags("see (#note)"), vec!["note"]);
        assert_eq!(body("see (#note)"), "see ()");
    }

    #[test]
    fn allows_digits_and_hyphens() {
        assert_eq!(tags("#v0.2 #release-2024"), vec!["v0", "release-2024"]);
    }

    #[test]
    fn collapses_repeated_spaces_after_removal() {
        assert_eq!(body("before #one   after"), "before after");
    }

    #[test]
    fn strips_whitespace_at_the_end_of_lines() {
        assert_eq!(body("line #tag\nnext"), "line\nnext");
    }

    #[test]
    fn preserves_fence_lines_and_content() {
        let input = "~~~\n#inside\n~~~\noutside #out";
        assert_eq!(body(input), "~~~\n#inside\n~~~\noutside");
        assert_eq!(tags(input), vec!["out"]);
    }

    #[test]
    fn keeps_hashes_inside_wikilinks() {
        let input = "see [[Note #tag]] and #real";
        assert_eq!(body(input), "see [[Note #tag]] and");
        assert_eq!(tags(input), vec!["real"]);
    }

    #[test]
    fn keeps_wikilink_aliases_intact() {
        let input = "[[Notes|my #notes]] #real";
        assert_eq!(body(input), "[[Notes|my #notes]]");
        assert_eq!(tags(input), vec!["real"]);
    }

    #[test]
    fn empty_input_is_empty() {
        let result = extract("");
        assert_eq!(result.body, "");
        assert!(result.tags.is_empty());
    }
}
