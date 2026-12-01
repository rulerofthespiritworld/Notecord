use std::sync::OnceLock;

use regex::Regex;

use crate::html::escape;

const HEADING: &str = r"^([\t ]*)(#{1,6})([\t ]+)(.*)$";
const QUOTE: &str = r"^([\t ]*)(>)([\t ]?)(.*)$";
const TASK: &str = r"^([\t ]*)([-*+])([\t ]+)(\[[ xX]\])([\t ]+)(.*)$";
const LIST: &str = r"^([\t ]*)([-*+]|\d{1,9}[.)])([\t ]+)(.*)$";
const LINK: &str = r#"^\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)"#;

fn heading_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(HEADING).unwrap())
}

fn quote_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(QUOTE).unwrap())
}

fn task_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(TASK).unwrap())
}

fn list_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(LIST).unwrap())
}

fn link_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(LINK).unwrap())
}

fn dim(text: &str) -> String {
    format!("<span class=\"mk\">{}</span>", escape(text))
}

fn code(text: &str) -> String {
    format!("<span class=\"mk-code\">{}</span>", escape(text))
}

fn is_fence(line: &str) -> bool {
    let trimmed = line.trim_start();
    trimmed.starts_with("```") || trimmed.starts_with("~~~")
}

fn is_rule(line: &str) -> bool {
    let trimmed = line.trim();
    let mut chars = trimmed.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    if !matches!(first, '-' | '*' | '_') {
        return false;
    }
    trimmed.len() >= 3 && chars.all(|ch| ch == first)
}

fn code_span(rest: &str) -> Option<(String, usize)> {
    if !rest.starts_with('`') {
        return None;
    }
    let run = rest.chars().take_while(|ch| *ch == '`').count();
    let marker = &rest[..run];
    let offset = rest.get(run..)?.find(marker)?;
    let close = run + offset;
    let inner = rest.get(run..close)?;
    let html = format!("{}{}{}", dim(marker), code(inner), dim(marker));
    Some((html, close + run))
}

fn bold(rest: &str) -> Option<(String, usize)> {
    let marker = ["**", "__"]
        .into_iter()
        .find(|mark| rest.starts_with(mark))?;
    let offset = rest.get(2..)?.find(marker)?;
    let close = 2 + offset;
    if close <= 2 {
        return None;
    }
    let inner = rest.get(2..close)?;
    let html = format!(
        "{}<strong>{}</strong>{}",
        dim(marker),
        inline(inner),
        dim(marker)
    );
    Some((html, close + 2))
}

fn strike(rest: &str) -> Option<(String, usize)> {
    if !rest.starts_with("~~") {
        return None;
    }
    let offset = rest.get(2..)?.find("~~")?;
    let close = 2 + offset;
    if close <= 2 {
        return None;
    }
    let inner = rest.get(2..close)?;
    let html = format!("{}<del>{}</del>{}", dim("~~"), inline(inner), dim("~~"));
    Some((html, close + 2))
}

fn italic(rest: &str) -> Option<(String, usize)> {
    let marker = rest.chars().next()?;
    if !matches!(marker, '*' | '_') {
        return None;
    }
    let mut close = rest.get(1..)?.find(marker)? + 1;
    let after = rest.get(close + 1..);
    if close > 1 && after.is_some_and(|tail| tail.starts_with(marker)) {
        close = rest.get(close + 2..)?.find(marker)? + close + 2;
    }
    if close <= 1 {
        return None;
    }
    let inner = rest.get(1..close)?;
    let html = format!(
        "{}<em>{}</em>{}",
        dim(&marker.to_string()),
        inline(inner),
        dim(&marker.to_string())
    );
    Some((html, close + 1))
}

fn highlight(rest: &str) -> Option<(String, usize)> {
    if !rest.starts_with("==") {
        return None;
    }
    let offset = rest.get(2..)?.find("==")?;
    let close = 2 + offset;
    if close <= 2 {
        return None;
    }
    let inner = rest.get(2..close)?;
    let html = format!("{}<mark>{}</mark>{}", dim("=="), inline(inner), dim("=="));
    Some((html, close + 2))
}

fn wikilink(rest: &str) -> Option<(String, usize)> {
    let after = rest.strip_prefix("[[")?;
    let end = after.find("]]")?;
    let inner = after.get(..end)?;
    let (target, label) = inner.split_once('|').unwrap_or((inner, inner));
    let target = target.trim();
    let label = label.trim();
    if target.is_empty() || label.is_empty() || target.contains('[') || target.contains(']') {
        return None;
    }
    let html = format!(
        "<span class=\"mk-wikibracket\">[[</span><span class=\"mk-wikilink\">{}</span><span class=\"mk-wikibracket\">]]</span>",
        inline(label)
    );
    Some((html, end + 4))
}

fn link(rest: &str) -> Option<(String, usize)> {
    let captures = link_pattern().captures(rest)?;
    let whole = captures.get(0)?;
    let label = captures.get(1)?;
    let url = captures.get(2)?;
    let html = format!(
        "{}<span class=\"mk-link\">{}</span>{}<span class=\"mk-url\">{}</span>{}",
        dim("["),
        inline(label.as_str()),
        dim("]("),
        escape(url.as_str()),
        dim(")")
    );
    Some((html, whole.end()))
}

fn inline(src: &str) -> String {
    let mut out = String::new();
    let mut index = 0;
    while index < src.len() {
        let rest = &src[index..];
        let token = code_span(rest)
            .or_else(|| bold(rest))
            .or_else(|| strike(rest))
            .or_else(|| italic(rest))
            .or_else(|| highlight(rest))
            .or_else(|| wikilink(rest))
            .or_else(|| link(rest));
        if let Some((html, length)) = token {
            out.push_str(&html);
            index += length;
            continue;
        }
        let ch = rest.chars().next().unwrap();
        out.push_str(&escape(&ch.to_string()));
        index += ch.len_utf8();
    }
    out
}

fn heading(line: &str) -> Option<String> {
    let captures = heading_pattern().captures(line)?;
    let lead = captures.get(1)?.as_str();
    let marks = captures.get(2)?.as_str();
    let space = captures.get(3)?.as_str();
    let text = captures.get(4)?.as_str();
    Some(format!(
        "{}{}{}<span class=\"lv lv-h{}\">{}</span>",
        escape(lead),
        dim(marks),
        escape(space),
        marks.len(),
        inline(text)
    ))
}

fn quote(line: &str) -> Option<String> {
    let captures = quote_pattern().captures(line)?;
    Some(format!(
        "{}{}{}<span class=\"mk-quote\">{}</span>",
        escape(captures.get(1)?.as_str()),
        dim(">"),
        escape(captures.get(3)?.as_str()),
        inline(captures.get(4)?.as_str())
    ))
}

fn task(line: &str) -> Option<String> {
    let captures = task_pattern().captures(line)?;
    Some(format!(
        "{}{}{}<span class=\"mk-task\">{}</span>{}{}",
        escape(captures.get(1)?.as_str()),
        dim(captures.get(2)?.as_str()),
        escape(captures.get(3)?.as_str()),
        escape(captures.get(4)?.as_str()),
        escape(captures.get(5)?.as_str()),
        inline(captures.get(6)?.as_str())
    ))
}

fn list(line: &str) -> Option<String> {
    let captures = list_pattern().captures(line)?;
    Some(format!(
        "{}{}{}{}",
        escape(captures.get(1)?.as_str()),
        dim(captures.get(2)?.as_str()),
        escape(captures.get(3)?.as_str()),
        inline(captures.get(4)?.as_str())
    ))
}

fn highlight_line(line: &str, fence: &mut bool) -> String {
    if is_fence(line) {
        *fence = !*fence;
        return dim(line);
    }
    if *fence {
        return code(line);
    }
    if is_rule(line) {
        return dim(line);
    }
    heading(line)
        .or_else(|| quote(line))
        .or_else(|| task(line))
        .or_else(|| list(line))
        .unwrap_or_else(|| inline(line))
}

pub fn render(markdown: &str) -> String {
    let mut fence = false;
    markdown
        .split('\n')
        .map(|line| highlight_line(line, &mut fence))
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_plain_text() {
        assert_eq!(render("hello"), "hello");
    }

    #[test]
    fn escapes_markup() {
        assert_eq!(render("<b>"), "&lt;b&gt;");
    }

    #[test]
    fn renders_headings_with_sizes() {
        let html = render("## title");
        assert!(html.contains("lv-h2"));
        assert!(html.contains("<span class=\"lv lv-h2\">title</span>"));
    }

    #[test]
    fn renders_bold_and_italic() {
        assert!(render("**bold**").contains("<strong>bold</strong>"));
        assert!(render("*soft*").contains("<em>soft</em>"));
        assert!(render("_soft_").contains("<em>soft</em>"));
    }

    #[test]
    fn renders_inline_code() {
        let html = render("run `cargo test`");
        assert!(html.contains("mk-code"));
        assert!(html.contains("cargo test"));
    }

    #[test]
    fn renders_strikethrough_and_highlight() {
        assert!(render("~~gone~~").contains("<del>gone</del>"));
        assert!(render("==here==").contains("<mark>here</mark>"));
    }

    #[test]
    fn renders_links() {
        let html = render("[site](https://example.com)");
        assert!(html.contains("mk-link"));
        assert!(html.contains("mk-url"));
        assert!(html.contains("https://example.com"));
    }

    #[test]
    fn keeps_fence_content_muted() {
        let html = render("```\ncode\n```");
        assert_eq!(html.matches("mk-code").count(), 1);
        assert!(html.contains("mk\">```"));
    }

    #[test]
    fn renders_task_and_bullet_lists() {
        assert!(render("- [x] done").contains("mk-task"));
        assert!(render("- item").contains("mk\">-"));
    }

    #[test]
    fn renders_rules_and_quotes() {
        assert!(render("---").contains("mk\">---"));
        assert!(render("> words").contains("mk-quote"));
    }

    #[test]
    fn does_not_treat_headings_as_tags() {
        assert_eq!(
            render("# title"),
            "<span class=\"mk\">#</span> <span class=\"lv lv-h1\">title</span>"
        );
    }

    #[test]
    fn nested_inline_markup_is_recursive() {
        let html = render("**bold `code`**");
        assert!(html.contains("<strong>"));
        assert!(html.contains("mk-code"));
    }

    #[test]
    fn renders_wikilinks() {
        let html = render("see [[John]] now");
        assert!(html.contains("mk-wikilink\">John</span>"));
        assert!(html.contains("mk-wikibracket\">[[</span>"));
        assert!(html.contains("mk-wikibracket\">]]</span>"));
    }

    #[test]
    fn renders_wikilink_aliases() {
        let html = render("[[John|Johnny]]");
        assert!(html.contains("mk-wikilink\">Johnny</span>"));
    }

    #[test]
    fn leaves_unclosed_wikilinks_alone() {
        assert_eq!(render("[[open"), "[[open");
        assert_eq!(render("[[]]"), "[[]]");
    }

    #[test]
    fn keeps_markdown_links_working() {
        let html = render("[site](https://example.com)");
        assert!(html.contains("mk-link"));
        assert!(!html.contains("mk-wikilink"));
    }

    #[test]
    fn does_not_loop_on_unclosed_markers() {
        assert_eq!(render("**open"), "**open");
        assert_eq!(render("`open"), "`open");
    }

    #[test]
    fn preserves_line_breaks() {
        assert_eq!(render("a\nb"), "a\nb");
    }
}
