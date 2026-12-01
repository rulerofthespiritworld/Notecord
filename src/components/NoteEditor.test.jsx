import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { NoteEditor } from "./NoteEditor.jsx";

const props = (overrides = {}) => ({
  content: "hello",
  busy: false,
  onSave: () => {},
  onCancel: () => {},
  ...overrides,
});

describe("NoteEditor", () => {
  it("renders the raw content", () => {
    const { container } = render(() => <NoteEditor {...props()} />);
    expect(container.querySelector(".edit-shell")).toHaveTextContent("hello");
  });

  it("saves the current content", () => {
    const onSave = vi.fn();
    render(() => <NoteEditor {...props({ onSave })} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("hello");
  });

  it("saves typed content", () => {
    const onSave = vi.fn();
    const { container } = render(() => <NoteEditor {...props({ onSave })} />);
    const editor = container.querySelector(".edit-shell");
    editor.textContent = "hello world";
    fireEvent.input(editor);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("hello world");
  });

  it("saves with enter", () => {
    const onSave = vi.fn();
    const { container } = render(() => <NoteEditor {...props({ onSave })} />);
    fireEvent.keyDown(container.querySelector(".edit-shell"), { key: "Enter" });
    expect(onSave).toHaveBeenCalledWith("hello");
  });

  it("cancels with escape", () => {
    const onCancel = vi.fn();
    const { container } = render(() => <NoteEditor {...props({ onCancel })} />);
    fireEvent.keyDown(container.querySelector(".edit-shell"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("cancels through the button", () => {
    const onCancel = vi.fn();
    render(() => <NoteEditor {...props({ onCancel })} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("does not save empty content", () => {
    const onSave = vi.fn();
    render(() => <NoteEditor {...props({ content: "", onSave })} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("disables save while busy", () => {
    render(() => <NoteEditor {...props({ busy: true })} />);
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });
});
