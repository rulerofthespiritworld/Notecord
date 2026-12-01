import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: () => true,
}));

vi.mock("@tauri-apps/api/core", () => tauri);
const { default: App } = await import("./App.jsx");

const AUTHOR = { name: "Notecord", gradient: "linear-gradient(#000, #111)" };
const SETTINGS = {
  location: "/home/me/Documents",
  folder: "Notecord",
  dateFormat: "dd_mm_yyyy_hh_mm_ss",
  root: "/home/me/Documents/Notecord",
};

const note = (overrides = {}) => ({
  id: "note",
  topic: "",
  file: "note",
  content: "hello",
  body: "hello",
  tags: [],
  links: [],
  pinned: false,
  html: "<p>hello</p>",
  createdAt: "01_12_2026_16_10_41",
  author: AUTHOR,
  ...overrides,
});

const topic = {
  id: "Deeplink_stamp",
  name: "Deeplink",
  stamp: "01/12/2026 16:10:41",
  createdAt: "2026-12-01T16:10:41Z",
};

const notebook = (overrides = {}) => ({
  author: AUTHOR,
  settings: SETTINGS,
  topics: [],
  notes: [note()],
  ...overrides,
});

beforeEach(() => tauri.invoke.mockReset());

describe("App", () => {
  it("shows only the root feed without optional chrome", async () => {
    tauri.invoke.mockResolvedValue(notebook());
    render(() => <App />);
    expect(await screen.findByText("hello")).toBeInTheDocument();
    expect(document.querySelector(".sidebar")).toBeNull();
    expect(document.querySelector(".backlinks")).toBeNull();
    expect(document.querySelector(".main-head")).toBeNull();
    expect(screen.queryByPlaceholderText("search notes")).toBeNull();
  });

  it("puts settings next to send in the bottom bar", async () => {
    tauri.invoke.mockResolvedValue(notebook());
    render(() => <App />);
    await screen.findByText("hello");
    const composer = document.querySelector(".input-shell");
    expect(composer.querySelector('[aria-label="Settings"]')).toBeInTheDocument();
    expect(composer.querySelector('[aria-label="Send note"]')).toBeInTheDocument();
  });

  it("creates a plain root note without a title", async () => {
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "create_note") return Promise.resolve(note({ content: args.content }));
      return Promise.resolve(notebook({ notes: [] }));
    });
    render(() => <App />);
    await screen.findByRole("textbox");
    await waitFor(() => expect(document.querySelector(".splash")).toBeNull());
    fireEvent.input(screen.getByRole("textbox"), { target: { value: "first thought" } });
    fireEvent.click(screen.getByRole("button", { name: "Send note" }));
    await waitFor(() =>
      expect(tauri.invoke).toHaveBeenCalledWith("create_note", {
        content: "first thought",
        topic: "",
          stamp: null,
      })
    );
  });

  it("opens a deeplink with its name and full timestamp", async () => {
    const source = note({
      content: "see [[Deeplink]]",
      html: '<p>see <a class="wikilink" data-note="Deeplink"><span class="wikilink-name">Deeplink</span></a></p>',
      links: ["Deeplink"],
    });
    tauri.invoke.mockResolvedValue(notebook({ topics: [topic], notes: [source] }));
    render(() => <App />);
    fireEvent.click(await screen.findByText("Deeplink", { selector: ".wikilink-name" }));
    expect(await screen.findByText("#Deeplink")).toBeInTheDocument();
    expect(document.querySelector(".topic-stamp")).toHaveTextContent("01/12/2026 16:10:41");
    expect(document.querySelector(".empty")).toBeNull();
    expect(document.querySelector(".backlinks")).toBeNull();
  });

  it("returns from a deeplink to the root page", async () => {
    const source = note({
      html: '<a class="wikilink" data-note="Deeplink"><span class="wikilink-name">Deeplink</span></a>',
    });
    tauri.invoke.mockResolvedValue(notebook({ topics: [topic], notes: [source] }));
    render(() => <App />);
    fireEvent.click(await screen.findByText("Deeplink", { selector: ".wikilink-name" }));
    await screen.findByText("#Deeplink");
    fireEvent.click(screen.getByRole("button", { name: "Back to notes" }));
    expect(document.querySelector(".topic-name")).toHaveTextContent("notecord");
  });

  it("keeps a new deeplink message in the current root stream", async () => {
    const created = note({
      content: "[[Deeplink]]",
      html: '<a class="wikilink" data-note="Deeplink"><span class="wikilink-name">Deeplink</span></a>',
      links: ["Deeplink"],
    });
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "bootstrap") return Promise.resolve(notebook());
      if (command === "create_note") {
        expect(args).toEqual({ content: "[[Deeplink]]", topic: "", stamp: null });
        return Promise.resolve(created);
      }
      return Promise.resolve(notebook({ topics: [topic], notes: [created] }));
    });
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.input(screen.getByRole("textbox"), { target: { value: "[[Deeplink]]" } });
    fireEvent.click(screen.getByRole("button", { name: "Send note" }));
    expect(await screen.findByText("Deeplink", { selector: ".wikilink-name" })).toBeInTheDocument();
    expect(document.querySelector(".topic-name")).toHaveTextContent("notecord");
    fireEvent.click(screen.getByText("Deeplink", { selector: ".wikilink-name" }));
    expect(await screen.findByText("#Deeplink")).toBeInTheDocument();
  });

  it("keeps every topic message in that folder", async () => {
    const source = note({
      html: '<a class="wikilink" data-note="Deeplink"><span class="wikilink-name">Deeplink</span></a>',
    });
    const inside = note({ id: "inside", topic: topic.id });
    const current = notebook({ topics: [topic], notes: [source, inside] });
    tauri.invoke.mockImplementation((command) => {
      if (command === "create_note") return Promise.resolve(inside);
      return Promise.resolve(current);
    });
    render(() => <App />);
    fireEvent.click(await screen.findByText("Deeplink", { selector: ".wikilink-name" }));
    await screen.findByText("#Deeplink");
    fireEvent.input(screen.getByRole("textbox"), { target: { value: "second" } });
    fireEvent.click(screen.getByRole("button", { name: "Send note" }));
    await waitFor(() =>
      expect(tauri.invoke).toHaveBeenCalledWith("create_note", {
        content: "second",
        topic: topic.id,
        stamp: null,
      })
    );
  });

  it("confirms before deleting a note through its small button", async () => {
    tauri.invoke.mockResolvedValue(notebook());
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
    expect(screen.getByRole("alertdialog", { name: "Delete message" })).toBeInTheDocument();
    expect(tauri.invoke).not.toHaveBeenCalledWith("delete_note", expect.anything());
    tauri.invoke.mockImplementation((command) => {
      if (command === "delete_note") return Promise.resolve(undefined);
      return Promise.resolve(notebook());
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete message" }));
    await waitFor(() => expect(screen.queryByText("hello")).toBeNull());
    expect(tauri.invoke).toHaveBeenCalledWith("delete_note", { topic: "", id: "note" });
  });

  it("does not delete when confirmation is cancelled", async () => {
    tauri.invoke.mockResolvedValue(notebook());
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("hello")).toBeInTheDocument();
    expect(tauri.invoke).not.toHaveBeenCalledWith("delete_note", expect.anything());
  });

  it("shows only delete message when right-clicking a note", async () => {
    tauri.invoke.mockResolvedValue(notebook());
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.contextMenu(document.querySelector(".message"), { clientX: 80, clientY: 45 });
    expect(screen.getByRole("menu", { name: "Message actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "delete message" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "reply" })).toBeNull();
  });

  it("deletes a folder through its header context menu", async () => {
    const source = note({
      html: '<a class="wikilink" data-note="Deeplink"><span class="wikilink-name">Deeplink</span></a>',
    });
    const current = notebook({ topics: [topic], notes: [source] });
    tauri.invoke.mockImplementation((command) => {
      if (command === "delete_topic") return Promise.resolve(notebook());
      return Promise.resolve(current);
    });
    render(() => <App />);
    fireEvent.click(await screen.findByText("Deeplink", { selector: ".wikilink-name" }));
    await screen.findByText("#Deeplink");
    fireEvent.contextMenu(document.querySelector(".topic-name"));
    expect(screen.getByRole("menu", { name: "Folder actions" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "delete folder" }));
    expect(screen.getByRole("alertdialog", { name: "Delete folder" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    await waitFor(() => expect(document.querySelector(".topic-name")).toHaveTextContent("notecord"));
    expect(tauri.invoke).toHaveBeenCalledWith("delete_topic", { topic: topic.id });
  });

  it("deletes a deeplink folder directly from a message", async () => {
    const source = note({
      html: '<a class="wikilink" data-note="Deeplink"><span class="wikilink-name">Deeplink</span></a>',
    });
    const current = notebook({ topics: [topic], notes: [source] });
    tauri.invoke.mockImplementation((command) => {
      if (command === "delete_topic") return Promise.resolve(notebook({ notes: [source] }));
      return Promise.resolve(current);
    });
    render(() => <App />);
    fireEvent.contextMenu(await screen.findByText("Deeplink", { selector: ".wikilink-name" }), {
      clientX: 88,
      clientY: 60,
    });
    expect(screen.getByRole("menu", { name: "Folder actions" })).toBeInTheDocument();
    expect(document.querySelector(".topic-name")).toHaveTextContent("notecord");
    fireEvent.click(screen.getByRole("menuitem", { name: "delete folder" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete folder" }));
    await waitFor(() =>
      expect(tauri.invoke).toHaveBeenCalledWith("delete_topic", { topic: topic.id })
    );
    expect(document.querySelector(".topic-name")).toHaveTextContent("notecord");
  });

  it("shows notecord on the root topbar without navigation or timestamp", async () => {
    tauri.invoke.mockResolvedValue(notebook());
    render(() => <App />);
    await screen.findByText("hello");
    expect(document.querySelector(".topic-name")).toHaveTextContent("notecord");
    expect(screen.queryByRole("button", { name: "Back to notes" })).toBeNull();
    expect(document.querySelector(".topic-stamp")).toBeNull();
    expect(screen.getByRole("button", { name: "Pinned messages" })).toBeInTheDocument();
  });

  it("shows the saved content after editing a root message", async () => {
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "update_note") {
        return Promise.resolve(note({
          content: args.content,
          body: args.content,
          html: `<p>${args.content}</p>`,
        }));
      }
      if (command === "render_live") return Promise.resolve(args.content);
      return Promise.resolve(notebook());
    });
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const editor = document.querySelector(".edit-shell");
    editor.textContent = "changed message";
    fireEvent.input(editor);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("changed message")).toBeInTheDocument();
    expect(screen.queryByText("hello")).toBeNull();
  });

  it("pins and unpins messages through the topbar panel", async () => {
    let pinned = false;
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "toggle_pin") {
        pinned = !pinned;
        return Promise.resolve(notebook({ notes: [note({ pinned })] }));
      }
      if (command === "toggle_pin") return Promise.resolve(notebook());
      return Promise.resolve(notebook({ notes: [note({ pinned })] }));
    });
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.click(screen.getByRole("button", { name: "Pin message" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unpin message" })).toBeInTheDocument());
    expect(tauri.invoke).toHaveBeenCalledWith("toggle_pin", { topic: "", id: "note" });
    expect(document.querySelector(".pin-count")).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "Pinned messages" }));
    expect(screen.getByRole("region", { name: "Pinned messages" })).toHaveTextContent("hello");
    fireEvent.click(screen.getByRole("button", { name: "Unpin note" }));
    await waitFor(() => expect(document.querySelector(".pin-count")).toBeNull());
    expect(screen.getByText("no pinned messages in this folder")).toBeInTheDocument();
  });

  it("persists settings from the composer", async () => {
    tauri.invoke.mockImplementation((command) => {
      if (command === "save_settings") {
        return Promise.resolve(
          notebook({ settings: { ...SETTINGS, dateFormat: "DD/mm/yyyy HH:mm:ss" } })
        );
      }
      return Promise.resolve(notebook());
    });
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.input(screen.getByLabelText("Date format"), {
      target: { value: "DD/mm/yyyy HH:mm:ss" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(tauri.invoke).toHaveBeenCalledWith("save_settings", {
        location: SETTINGS.location,
        folder: SETTINGS.folder,
        dateFormat: "DD/mm/yyyy HH:mm:ss",
      })
    );
  });
});
