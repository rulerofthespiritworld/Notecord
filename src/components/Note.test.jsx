import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { Note } from "./Note.jsx";

const createdAt = new Date(2026, 0, 2, 3, 4).toISOString();

const note = {
  id: "01122026_030400",
  title: "Work",
  file: "Work_01122026_030400.md",
  content: "hello #work",
  body: "hello",
  tags: ["work"],
  html: "<p>hello</p>",
  links: [],
  pinned: false,
  createdAt,
  author: { name: "Notecord", gradient: "linear-gradient(#000, #111)" },
};

const props = (overrides = {}) => ({
  note,
  editing: false,
  busy: false,
  onEdit: () => {},
  onCancel: () => {},
  onSave: () => {},
  ...overrides,
});

describe("Note", () => {
  it("renders the author initial", () => {
    const { container } = render(() => <Note {...props()} />);
    expect(container.querySelector(".avatar")).toHaveTextContent("N");
  });

  it("renders the clock", () => {
    render(() => <Note {...props()} />);
    expect(screen.getByText("03:04")).toBeInTheDocument();
  });

  it("renders tags", () => {
    render(() => <Note {...props()} />);
    expect(screen.getByText("#work")).toBeInTheDocument();
  });

  it("renders the markdown html", () => {
    const { container } = render(() => <Note {...props()} />);
    expect(container.querySelector(".message-text")).toHaveTextContent("hello");
  });

  it("requests editing", () => {
    const onEdit = vi.fn();
    render(() => <Note {...props({ onEdit })} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("shows the editor while editing", () => {
    const { container } = render(() => <Note {...props({ editing: true })} />);
    expect(container.querySelector(".edit-shell")).toHaveTextContent("hello #work");
  });

  it("saves the edited content", () => {
    const onSave = vi.fn();
    render(() => <Note {...props({ editing: true, onSave })} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("hello #work");
  });

  it("cancels editing", () => {
    const onCancel = vi.fn();
    render(() => <Note {...props({ editing: true, onCancel })} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("hides the edit button while editing", () => {
    render(() => <Note {...props({ editing: true })} />);
    expect(screen.queryByRole("button", { name: "Edit note" })).toBeNull();
  });

  it("disables save while busy", () => {
    render(() => <Note {...props({ editing: true, busy: true })} />);
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("routes wikilink right-clicks to folder actions", () => {
    const onFolderContextMenu = vi.fn();
    const onContextMenu = vi.fn();
    render(() => (
      <Note
        {...props({
          onFolderContextMenu,
          onContextMenu,
          note: {
            ...note,
            html: '<p><a class="wikilink" data-note="John"><span class="wikilink-name">John</span></a></p>',
          },
        })}
      />
    ));
    fireEvent.contextMenu(screen.getByText("John"));
    expect(onFolderContextMenu).toHaveBeenCalledWith("John", expect.anything());
    expect(onContextMenu).not.toHaveBeenCalled();
  });

  it("passes wikilink clicks to the app", () => {
    const onOpenLink = vi.fn();
    render(() => (
      <Note
        {...props({
          onOpenLink,
          note: {
            ...note,
            html: '<p><a class="wikilink" data-note="John" href="#note"><span class="wikilink-name">John</span></a></p>',
          },
        })}
      />
    ));
    fireEvent.click(screen.getByText("John"));
    expect(onOpenLink).toHaveBeenCalledWith("John");
  });
});
