use std::sync::OnceLock;

use pulldown_cmark::{CodeBlockKind, Event, Options, Parser, Tag, TagEnd, html::push_html};
use regex::Regex;
use syntect::html::{ClassStyle, ClassedHTMLGenerator};
use syntect::parsing::{SyntaxReference, SyntaxSet};

use crate::html::{escape, escape_attr};
use crate::tags;
use crate::wiki;

const ALIASES: &[(&str, &str)] = &[
    ("js", "JavaScript"),
    ("mjs", "JavaScript"),
    ("cjs", "JavaScript"),
    ("node", "JavaScript"),
    ("ts", "TypeScript"),
    ("mts", "TypeScript"),
    ("cts", "TypeScript"),
    ("sh", "Bourne Again Shell (bash)"),
    ("shell", "Bourne Again Shell (bash)"),
    ("zsh", "Bourne Again Shell (bash)"),
    ("md", "Markdown"),
    ("yml", "YAML"),
    ("py", "Python"),
    ("rs", "Rust"),
    ("golang", "Go"),
    ("c++", "C++"),
    ("hpp", "C++"),
    ("c#", "C#"),
    ("cs", "C#"),
    ("od", "Odin"),
    ("kt", "Kotlin"),
    ("rb", "Ruby"),
    ("htm", "HTML"),
    ("docker", "Dockerfile"),
    ("objc", "Objective-C"),
    ("ps1", "PowerShell"),
    ("gql", "GraphQL"),
    ("patch", "Diff"),
];

pub struct Rendered {
    pub html: String,
    pub body: String,
    pub tags: Vec<String>,
    pub links: Vec<String>,
}

fn syntaxes() -> &'static SyntaxSet {
    static SET: OnceLock<SyntaxSet> = OnceLock::new();
    SET.get_or_init(SyntaxSet::load_defaults_newlines)
}

fn url_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(r"(?:https?://|www\.)[^\s<>()]+").unwrap())
}

fn sanitize_lang(lang: &str) -> String {
    let cleaned: String = lang
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | '+' | '#' | '.'))
        .take(32)
        .collect();
    cleaned.to_lowercase()
}

fn syntax_for(lang: &str) -> Option<&'static SyntaxReference> {
    let set = syntaxes();
    let alias = ALIASES
        .iter()
        .find(|(name, _)| *name == lang)
        .map(|(_, target)| *target);
    let token = alias.unwrap_or(lang);
    set.find_syntax_by_token(token)
        .or_else(|| set.find_syntax_by_extension(token))
}

fn highlight(source: &str, lang: &str) -> Option<String> {
    let syntax = syntax_for(lang)?;
    let mut generator =
        ClassedHTMLGenerator::new_with_class_style(syntax, syntaxes(), ClassStyle::Spaced);
    for line in source.split_inclusive('\n') {
        let normalized = if line.ends_with('\n') {
            line.to_string()
        } else {
            format!("{line}\n")
        };
        generator
            .parse_html_for_line_which_includes_newline(&normalized)
            .ok()?;
    }
    Some(generator.finalize())
}

fn code_block(info: &str, source: &str) -> String {
    let lang = info.split_whitespace().next().unwrap_or("");
    if lang.eq_ignore_ascii_case("mermaid") || lang.eq_ignore_ascii_case("pele") {
        return format!(
            "<figure class=\"diagram\" data-diagram><pre class=\"diagram-source\" hidden>{}</pre></figure>\n",
            escape(source)
        );
    }
    let language = sanitize_lang(lang);
    let class = if language.is_empty() {
        String::new()
    } else {
        format!(" class=\"language-{}\"", escape_attr(&language))
    };
    let body = highlight(source, &language).unwrap_or_else(|| escape(source));
    format!("<pre class=\"code-block\"><code{class}>{body}</code></pre>\n")
}

fn trim_url(url: &str) -> &str {
    url.trim_end_matches(['.', ',', ';', ':', '!', '?', ')', ']', '}', '\'', '"'])
}

fn autolink_html(label: &str) -> String {
    let href = if label.starts_with("www.") {
        format!("https://{label}")
    } else {
        label.to_string()
    };
    format!(
        "<a target=\"_blank\" rel=\"noreferrer noopener\" href=\"{}\">{}</a>",
        escape_attr(&href),
        escape(label)
    )
}

fn wikilink_html(link: &wiki::WikiLink) -> String {
    format!(
        "<a class=\"wikilink\" href=\"#note\" data-note=\"{}\"><span class=\"wikilink-bracket\">[[</span><span class=\"wikilink-name\">{}</span><span class=\"wikilink-bracket\">]]</span></a>",
        escape_attr(&link.target),
        escape(&link.label)
    )
}

fn inline_events(text: &str) -> Vec<Event<'static>> {
    let mut events = Vec::new();
    let mut last = 0;
    for link in wiki::find_in_text(text) {
        events.extend(linkify(&text[last..link.start]));
        events.push(Event::Html(wikilink_html(&link).into()));
        last = link.end;
    }
    events.extend(linkify(&text[last..]));
    events
}

fn linkify(text: &str) -> Vec<Event<'static>> {
    let matches: Vec<_> = url_pattern().find_iter(text).collect();
    if matches.is_empty() {
        return vec![Event::Text(text.to_string().into())];
    }
    let mut events = Vec::new();
    let mut last = 0;
    for found in matches {
        let label = trim_url(found.as_str());
        if label.len() <= "https://".len() {
            continue;
        }
        events.push(Event::Text(text[last..found.start()].to_string().into()));
        events.push(Event::Html(autolink_html(label).into()));
        last = found.start() + label.len();
    }
    events.push(Event::Text(text[last..].to_string().into()));
    events
}

fn collect_code(parser: &mut Parser<'_>) -> String {
    let mut source = String::new();
    for event in parser.by_ref() {
        match event {
            Event::End(TagEnd::CodeBlock) => break,
            Event::Text(text) => source.push_str(&text),
            _ => {}
        }
    }
    source
}

fn flush_text<'a>(out: &mut Vec<Event<'a>>, text: &mut String, depth: u32) {
    if text.is_empty() {
        return;
    }
    let value = std::mem::take(text);
    if depth == 0 {
        out.extend(inline_events(&value));
    } else {
        out.push(Event::Text(value.into()));
    }
}

fn transform<'a>(parser: Parser<'a>) -> Vec<Event<'a>> {
    let mut out = Vec::new();
    let mut inline_depth = 0_u32;
    let mut text = String::new();
    let mut parser = parser;
    while let Some(event) = parser.next() {
        if let Event::Text(chunk) = event {
            text.push_str(&chunk);
            continue;
        }
        flush_text(&mut out, &mut text, inline_depth);
        match event {
            Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(info))) => {
                let source = collect_code(&mut parser);
                out.push(Event::Html(code_block(&info, &source).into()));
            }
            Event::Start(Tag::CodeBlock(CodeBlockKind::Indented)) => {
                let source = collect_code(&mut parser);
                out.push(Event::Html(code_block("", &source).into()));
            }
            Event::Start(Tag::Link { .. } | Tag::Image { .. }) => {
                inline_depth += 1;
                out.push(event);
            }
            Event::End(TagEnd::Link | TagEnd::Image) => {
                inline_depth = inline_depth.saturating_sub(1);
                out.push(event);
            }
            Event::Html(text) | Event::InlineHtml(text) => out.push(Event::Text(text)),
            Event::SoftBreak => out.push(Event::HardBreak),
            other => out.push(other),
        }
    }
    flush_text(&mut out, &mut text, inline_depth);
    out
}

fn options() -> Options {
    Options::ENABLE_TABLES
        | Options::ENABLE_STRIKETHROUGH
        | Options::ENABLE_TASKLISTS
        | Options::ENABLE_FOOTNOTES
}

pub fn render_html(markdown: &str) -> String {
    let mut html = String::new();
    push_html(
        &mut html,
        transform(Parser::new_ext(markdown, options())).into_iter(),
    );
    html.replace(
        "<a href=\"",
        "<a target=\"_blank\" rel=\"noreferrer noopener\" href=\"",
    )
    .replace(
        "<li><input disabled=\"\" type=\"checkbox\"",
        "<li class=\"task-list-item\"><input class=\"task-list-item-checkbox\" disabled=\"\" type=\"checkbox\"",
    )
}

pub fn render(markdown: &str) -> Rendered {
    let tagged = tags::extract(markdown);
    Rendered {
        html: render_html(&tagged.body),
        body: tagged.body,
        tags: tagged.tags,
        links: wiki::targets(markdown),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_headings_and_paragraphs() {
        let html = render_html("# title\n\nbody");
        assert!(html.contains("<h1>title</h1>"));
        assert!(html.contains("<p>body</p>"));
    }

    #[test]
    fn renders_mermaid_as_a_placeholder() {
        let html = render_html("```mermaid\nflowchart LR\n  A --> B\n```");
        assert!(html.contains("data-diagram"));
        assert!(html.contains("diagram-source"));
        assert!(!html.contains("<pre class=\"code-block\">"));
    }

    #[test]
    fn escapes_diagram_source() {
        let html = render_html("```pele\nA --> '<script>'\n```");
        assert!(html.contains("&lt;script&gt;"));
        assert!(!html.contains("<script>"));
    }

    #[test]
    fn highlights_known_languages() {
        let html = render_html("```rust\nfn main() {}\n```");
        assert!(html.contains("language-rust"));
        assert!(html.contains("<span class="));
    }

    #[test]
    fn keeps_unknown_languages_as_plain_code() {
        let html = render_html("```nowhere\nplain <tag>\n```");
        assert!(html.contains("language-nowhere"));
        assert!(html.contains("plain &lt;tag&gt;"));
    }

    #[test]
    fn opens_links_in_a_new_tab() {
        let html = render_html("[site](https://example.com)");
        assert!(html.contains("target=\"_blank\""));
        assert!(html.contains("rel=\"noreferrer noopener\""));
    }

    #[test]
    fn autolinks_plain_urls() {
        let html = render_html("visit https://example.com now");
        assert!(html.contains("href=\"https://example.com\""));
    }

    #[test]
    fn trims_trailing_url_punctuation() {
        let html = render_html("see https://example.com.");
        assert!(html.contains("href=\"https://example.com\""));
        assert!(html.contains(".</p>"));
    }

    #[test]
    fn does_not_autolink_inside_code() {
        let html = render_html("`https://example.com`");
        assert!(!html.contains("<a "));
    }

    #[test]
    fn does_not_autolink_inside_indented_code() {
        let html = render_html("    https://example.com");
        assert!(!html.contains("<a "));
        assert!(html.contains("https://example.com"));
    }

    #[test]
    fn escapes_raw_html() {
        let html = render_html("<script>alert('x')</script>");
        assert!(html.contains("&lt;script&gt;"));
        assert!(!html.contains("<script>"));
    }

    #[test]
    fn renders_tables() {
        let html = render_html("| a | b |\n| - | - |\n| 1 | 2 |");
        assert!(html.contains("<table>"));
        assert!(html.contains("<td>1</td>"));
    }

    #[test]
    fn renders_task_lists() {
        let html = render_html("- [x] done\n- [ ] todo");
        assert!(html.contains("task-list-item"));
        assert!(html.contains("checked"));
    }

    #[test]
    fn renders_single_line_breaks() {
        assert!(render_html("one\ntwo").contains("<br />"));
    }

    #[test]
    fn renders_strikethrough() {
        assert!(render_html("~~gone~~").contains("<del>gone</del>"));
    }

    #[test]
    fn render_returns_tags_and_clean_body() {
        let rendered = render("hello #tag");
        assert_eq!(rendered.tags, vec!["tag"]);
        assert_eq!(rendered.body, "hello");
        assert!(rendered.html.contains("<p>hello</p>"));
    }

    #[test]
    fn renders_wikilinks() {
        let html = render_html("see [[John]] now");
        assert!(html.contains("class=\"wikilink\""));
        assert!(html.contains("data-note=\"John\""));
        assert!(html.contains("wikilink-name\">John</span>"));
        assert!(html.contains("[[</span>"));
        assert!(!html.contains("target=\"_blank\""));
    }

    #[test]
    fn renders_wikilink_aliases() {
        let html = render_html("[[John|Johnny]]");
        assert!(html.contains("data-note=\"John\""));
        assert!(html.contains("wikilink-name\">Johnny</span>"));
    }

    #[test]
    fn escapes_wikilink_attributes() {
        let html = render_html("[[a\"b]]");
        assert!(html.contains("data-note=\"a&quot;b\""));
        assert!(!html.contains("<script>"));
    }

    #[test]
    fn does_not_wikilink_inside_code() {
        let html = render_html("`[[John]]`\n\n```\n[[Jane]]\n```");
        assert!(!html.contains("class=\"wikilink\""));
        assert!(html.contains("[[John]]"));
    }

    #[test]
    fn does_not_wikilink_inside_links() {
        let html = render_html("[see [[John]]](https://example.com)");
        assert!(!html.contains("class=\"wikilink\""));
    }

    #[test]
    fn render_returns_wikilink_targets() {
        let rendered = render("[[Notes]] and [[notes]] and [[John]]");
        assert_eq!(rendered.links, vec!["Notes", "John"]);
    }

    #[test]
    fn autolinks_next_to_wikilinks() {
        let html = render_html("[[John]] https://example.com");
        assert!(html.contains("class=\"wikilink\""));
        assert!(html.contains("href=\"https://example.com\""));
    }

    #[test]
    fn nested_links_are_not_autolinked_twice() {
        let html = render_html("[https://example.com](https://example.com)");
        let count = html.matches("<a ").count();
        assert_eq!(count, 1);
    }
}
