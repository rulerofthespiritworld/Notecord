import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { DeleteDialog } from "./DeleteDialog.jsx";

const props = (overrides = {}) => ({
  open: true,
  folder: false,
  busy: false,
  onCancel: () => {},
  onConfirm: () => {},
  ...overrides,
});

describe("DeleteDialog", () => {
  it("does not render while closed", () => {
    render(() => <DeleteDialog {...props({ open: false })} />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("warns before deleting a message", () => {
    render(() => <DeleteDialog {...props()} />);
    expect(screen.getByRole("alertdialog", { name: "Delete message" })).toBeInTheDocument();
    expect(screen.getByText("This markdown file will be permanently deleted.")).toBeInTheDocument();
  });

  it("warns that folder deletion includes all files", () => {
    render(() => <DeleteDialog {...props({ folder: true })} />);
    expect(screen.getByRole("alertdialog", { name: "Delete folder" })).toBeInTheDocument();
    expect(screen.getByText(/every markdown file/)).toBeInTheDocument();
  });

  it("confirms and cancels", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(() => <DeleteDialog {...props({ onConfirm, onCancel })} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete message" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("disables actions while busy", () => {
    render(() => <DeleteDialog {...props({ busy: true })} />);
    expect(screen.getByRole("button", { name: "Deleting..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
