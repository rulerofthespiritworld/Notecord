import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

/* ------------------------------------------------------------------ */
/* Theme — monochrome, matching the app palette                       */
/* ------------------------------------------------------------------ */

const monoTheme = {
  name: "notecord",
  type: "dark",
  colors: {
    "editor.background": "#0b0b0b",
    "editor.foreground": "#cfcfcf",
  },
  settings: [
    {
      scope: ["comment", "punctuation.definition.comment"],
      settings: { foreground: "#575757", fontStyle: "italic" },
    },
    {
      scope: ["string", "constant.other.symbol", "markup.inline.raw"],
      settings: { foreground: "#a8a8a8" },
    },
    {
      scope: [
        "constant.numeric",
        "constant.language",
        "constant.character",
        "constant.other",
        "support.constant",
      ],
      settings: { foreground: "#e2e2e2" },
    },
    {
      scope: [
        "keyword",
        "storage",
        "storage.type",
        "storage.modifier",
        "keyword.control",
        "keyword.other.unit",
      ],
      settings: { foreground: "#ffffff" },
    },
    {
      scope: [
        "keyword.operator",
        "punctuation",
        "meta.brace",
        "punctuation.separator",
        "punctuation.terminator",
      ],
      settings: { foreground: "#7c7c7c" },
    },
    {
      scope: ["entity.name.function", "support.function", "meta.function-call"],
      settings: { foreground: "#f0f0f0" },
    },
    {
      scope: [
        "entity.name.type",
        "entity.name.class",
        "support.type",
        "support.class",
        "entity.other.inherited-class",
      ],
      settings: { foreground: "#d4d4d4", fontStyle: "italic" },
    },
    {
      scope: ["entity.name.tag", "support.class.component", "entity.name.namespace"],
      settings: { foreground: "#ededed" },
    },
    {
      scope: ["entity.other.attribute-name", "variable.other.property"],
      settings: { foreground: "#bdbdbd" },
    },
    {
      scope: ["variable", "variable.other", "variable.parameter"],
      settings: { foreground: "#cfcfcf" },
    },
    {
      scope: ["meta.preprocessor", "entity.name.import"],
      settings: { foreground: "#c9c9c9" },
    },
    {
      scope: ["invalid"],
      settings: { foreground: "#ffffff", fontStyle: "underline" },
    },
    {
      scope: ["markup.heading"],
      settings: { foreground: "#ffffff", fontStyle: "bold" },
    },
    { scope: ["markup.bold"], settings: { fontStyle: "bold" } },
    { scope: ["markup.italic"], settings: { fontStyle: "italic" } },
    {
      scope: ["markup.underline.link", "string.other.link"],
      settings: { foreground: "#ffffff", fontStyle: "underline" },
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Languages — each grammar is its own lazily-loaded chunk            */
/* ------------------------------------------------------------------ */

const LANGUAGES = {
  javascript: () => import("@shikijs/langs/javascript"),
  typescript: () => import("@shikijs/langs/typescript"),
  jsx: () => import("@shikijs/langs/jsx"),
  tsx: () => import("@shikijs/langs/tsx"),
  json: () => import("@shikijs/langs/json"),
  jsonc: () => import("@shikijs/langs/jsonc"),
  bash: () => import("@shikijs/langs/bash"),
  html: () => import("@shikijs/langs/html"),
  css: () => import("@shikijs/langs/css"),
  markdown: () => import("@shikijs/langs/markdown"),
  yaml: () => import("@shikijs/langs/yaml"),
  rust: () => import("@shikijs/langs/rust"),
  python: () => import("@shikijs/langs/python"),
  go: () => import("@shikijs/langs/go"),
  c: () => import("@shikijs/langs/c"),
  cpp: () => import("@shikijs/langs/cpp"),
  zig: () => import("@shikijs/langs/zig"),
  odin: () => import("@shikijs/langs/odin"),
  sql: () => import("@shikijs/langs/sql"),
  diff: () => import("@shikijs/langs/diff"),
  toml: () => import("@shikijs/langs/toml"),
  lua: () => import("@shikijs/langs/lua"),
  nix: () => import("@shikijs/langs/nix"),
  java: () => import("@shikijs/langs/java"),
  kotlin: () => import("@shikijs/langs/kotlin"),
  swift: () => import("@shikijs/langs/swift"),
  ruby: () => import("@shikijs/langs/ruby"),
  php: () => import("@shikijs/langs/php"),
  csharp: () => import("@shikijs/langs/csharp"),
  dart: () => import("@shikijs/langs/dart"),
  elixir: () => import("@shikijs/langs/elixir"),
  haskell: () => import("@shikijs/langs/haskell"),
  scala: () => import("@shikijs/langs/scala"),
  graphql: () => import("@shikijs/langs/graphql"),
  vue: () => import("@shikijs/langs/vue"),
  svelte: () => import("@shikijs/langs/svelte"),
  ini: () => import("@shikijs/langs/ini"),
  docker: () => import("@shikijs/langs/docker"),
  make: () => import("@shikijs/langs/make"),
  powershell: () => import("@shikijs/langs/powershell"),
  r: () => import("@shikijs/langs/r"),
  perl: () => import("@shikijs/langs/perl"),
  asm: () => import("@shikijs/langs/asm"),
  "objective-c": () => import("@shikijs/langs/objective-c"),
};

const ALIASES = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  node: "javascript",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  shellscript: "bash",
  md: "markdown",
  yml: "yaml",
  py: "python",
  rs: "rust",
  golang: "go",
  "c++": "cpp",
  hpp: "cpp",
  "c#": "csharp",
  cs: "csharp",
  od: "odin",
  kt: "kotlin",
  rb: "ruby",
  htm: "html",
  dockerfile: "docker",
  makefile: "make",
  mk: "make",
  objc: "objective-c",
  "objective-c++": "objective-c",
  ps1: "powershell",
  gql: "graphql",
  patch: "diff",
};

/** Resolve a fence info string ("js", "zig", "sh") to a Shiki language id. */
export function resolveLanguage(info) {
  const name = String(info || "")
    .trim()
    .split(/\s+/)[0]
    .toLowerCase();

  if (!name) return null;
  if (LANGUAGES[name]) return name;

  const alias = ALIASES[name];
  return alias && LANGUAGES[alias] ? alias : null;
}

/* ------------------------------------------------------------------ */
/* Highlighter                                                        */
/* ------------------------------------------------------------------ */

const MAX_CACHE = 300;

let corePromise = null;
const languageState = new Map(); // id -> "loading" | "ready" | "failed"
const htmlCache = new Map(); // `${lang}\0${code}` -> html

function getCore() {
  if (!corePromise) {
    corePromise = createHighlighterCore({
      themes: [monoTheme],
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
  }
  return corePromise;
}

async function ensureLanguage(id) {
  const state = languageState.get(id);
  if (state === "ready") return true;
  if (state === "failed") return false;

  if (state === "loading") {
    // Wait for the in-flight load started by another block.
    const deadline = Date.now() + 5000;
    while (languageState.get(id) === "loading" && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 20));
    }
    return languageState.get(id) === "ready";
  }

  languageState.set(id, "loading");
  try {
    const core = await getCore();
    await core.loadLanguage(LANGUAGES[id]());
    languageState.set(id, "ready");
    return true;
  } catch {
    languageState.set(id, "failed");
    return false;
  }
}

/**
 * Highlight a fenced code block.
 * Returns Shiki's `<pre class="shiki …">` markup, or null when the
 * language is unknown/unavailable — the caller keeps the plain block.
 */
export async function highlightCode(code, language) {
  const id = resolveLanguage(language);
  if (!id) return null;

  const key = `${id}\u0000${code}`;
  const cached = htmlCache.get(key);
  if (cached) return cached;

  if (!(await ensureLanguage(id))) return null;

  try {
    const core = await getCore();
    const html = core.codeToHtml(code, { lang: id, theme: "notecord" });

    if (htmlCache.size >= MAX_CACHE) {
      htmlCache.delete(htmlCache.keys().next().value);
    }
    htmlCache.set(key, html);
    return html;
  } catch {
    return null;
  }
}
