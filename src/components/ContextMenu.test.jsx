import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { ContextMenu } from "./ContextMenu.jsx";

const props = (overrides = {}) => ({
  x: 20,
  y: 30,
  folder: false,
  onDelete: () => {},
  onClose: () => {},
  ...overrides,
});

describe("ContextMenu", () => {
  it("shows pin and delete actions for messages", () => {
    render(() => <ContextMenu {...props()} />);
    expect(screen.getByRole("menu", { name: "Message actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "pin message" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "delete message" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "reply" })).toBeNull();
  });

  it("shows folder deletion without a reply action", () => {
    render(() => <ContextMenu {...props({ folder: true })} />);
    expect(screen.getByRole("menu", { name: "Folder actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "delete folder" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "reply" })).toBeNull();
  });

  it("offers unpin for a pinned message", () => {
    render(() => <ContextMenu {...props({ pinned: true })} />);
    expect(screen.getByRole("menuitem", { name: "unpin message" })).toBeInTheDocument();
  });

  it("uses the pointer position", () => {
    render(() => <ContextMenu {...props({ x: 73, y: 41 })} />);
    expect(screen.getByRole("menu")).toHaveStyle({ left: "73px", top: "41px" });
  });

  it("deletes and closes", () => {
    const onDelete = vi.fn();
    const onClose = vi.fn();
    render(() => <ContextMenu {...props({ onDelete, onClose })} />);
    fireEvent.click(screen.getByRole("menuitem", { name: "delete message" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with escape", () => {
    const onClose = vi.fn();
    render(() => <ContextMenu {...props({ onClose })} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on outside pointer down", () => {
    const onClose = vi.fn();
    render(() => <ContextMenu {...props({ onClose })} />);
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
