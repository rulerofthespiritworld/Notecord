import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: () => true,
}));

vi.mock("@tauri-apps/api/core", () => tauri);

const { default: App } = await import("./App.jsx");

const AUTHOR = { name: "Notecord", gradient: "linear-gradient(#000, #111)" };
const CREATED_AT = "2026-01-02T03:04:00.000Z";

const note = (overrides = {}) => ({
  id: 1,
  content: "hello",
  body: "hello",
  tags: [],
  html: "<p>hello</p>",
  createdAt: CREATED_AT,
  author: AUTHOR,
  ...overrides,
});

const notebook = { author: AUTHOR, notes: [note()] };

const createResponse = (content) =>
  note({
    id: 2,
    content,
    body: content,
    html: `<p>${content}</p>`,
    tags: [],
  });

beforeEach(() => {
  tauri.invoke.mockReset();
});

describe("App", () => {
  it("loads the notebook", async () => {
    tauri.invoke.mockResolvedValue(notebook);
    render(() => <App />);
    expect(await screen.findByText("hello")).toBeInTheDocument();
  });

  it("shows the composer", async () => {
    tauri.invoke.mockResolvedValue(notebook);
    render(() => <App />);
    await screen.findByText("hello");
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("creates a note and clears the draft", async () => {
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "bootstrap") return Promise.resolve(notebook);
      if (command === "create_note") return Promise.resolve(createResponse(args.content));
      return Promise.reject(new Error("unexpected command"));
    });
    render(() => <App />);
    await screen.findByText("hello");
    const input = screen.getByRole("textbox");
    fireEvent.input(input, { target: { value: "second" } });
    fireEvent.click(screen.getByRole("button", { name: "Send note" }));
    expect(await screen.findByText("second")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("keeps the draft when sending fails", async () => {
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "bootstrap") return Promise.resolve(notebook);
      if (command === "create_note") {
        return Promise.reject({ code: "write_failed", message: "disk full" });
      }
      return Promise.reject(new Error("unexpected command"));
    });
    render(() => <App />);
    await screen.findByText("hello");
    const input = screen.getByRole("textbox");
    fireEvent.input(input, { target: { value: "kept" } });
    fireEvent.click(screen.getByRole("button", { name: "Send note" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("disk full");
    expect(input).toHaveValue("kept");
  });

  it("offers a retry after a failed load", async () => {
    tauri.invoke.mockRejectedValue({ code: "read_failed", message: "missing file" });
    render(() => <App />);
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent("missing file");
    tauri.invoke.mockResolvedValue(notebook);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("hello")).toBeInTheDocument();
  });

  it("updates a note through the editor", async () => {
    tauri.invoke.mockImplementation((command, args) => {
      if (command === "bootstrap") return Promise.resolve(notebook);
      if (command === "update_note") {
        return Promise.resolve(note({ content: args.content, html: `<p>${args.content}</p>` }));
      }
      if (command === "render_live") return Promise.resolve(args.content);
      return Promise.reject(new Error("unexpected command"));
    });
    render(() => <App />);
    await screen.findByText("hello");
    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const editor = document.querySelector(".edit-shell");
    editor.textContent = "changed";
    fireEvent.input(editor);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("changed")).toBeInTheDocument());
  });
});
