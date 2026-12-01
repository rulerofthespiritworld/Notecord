import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { SettingsDialog } from "./SettingsDialog.jsx";

const settings = {
  location: "/home/me/Documents",
  folder: "Notecord",
  dateFormat: "DDMMYYYY_HHmmss",
  root: "/home/me/Documents/Notecord",
};

const props = (overrides = {}) => ({
  open: true,
  settings,
  busy: false,
  onClose: () => {},
  onSave: async () => true,
  onReveal: () => {},
  ...overrides,
});

describe("SettingsDialog", () => {
  it("renders nothing while closed", () => {
    render(() => <SettingsDialog {...props({ open: false })} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("fills the current settings", () => {
    render(() => <SettingsDialog {...props()} />);
    expect(screen.getByLabelText("Notebook folder")).toHaveValue("Notecord");
    expect(screen.getByLabelText("Notebook location")).toHaveValue("/home/me/Documents");
    expect(screen.getByLabelText("Date format")).toHaveValue("DDMMYYYY_HHmmss");
    expect(screen.getByText(settings.root)).toBeInTheDocument();
  });

  it("previews the file naming", () => {
    render(() => <SettingsDialog {...props()} />);
    expect(screen.getByText("01_12_2026_16_10_41.md")).toBeInTheDocument();
  });

  it("saves the edited values", async () => {
    const onSave = vi.fn(async () => true);
    render(() => <SettingsDialog {...props({ onSave })} />);
    fireEvent.input(screen.getByLabelText("Notebook folder"), {
      target: { value: "Archive" },
    });
    fireEvent.input(screen.getByLabelText("Notebook location"), {
      target: { value: "/notes" },
    });
    fireEvent.input(screen.getByLabelText("Date format"), {
      target: { value: "YYYY" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        location: "/notes",
        folder: "Archive",
        dateFormat: "YYYY",
      })
    );
  });

  it("disables save without a folder", () => {
    render(() => <SettingsDialog {...props()} />);
    fireEvent.input(screen.getByLabelText("Notebook folder"), {
      target: { value: "   " },
    });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("disables save without a format", () => {
    render(() => <SettingsDialog {...props()} />);
    fireEvent.input(screen.getByLabelText("Date format"), {
      target: { value: " " },
    });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("shows a save error", async () => {
    render(() => <SettingsDialog {...props({ onSave: async () => false })} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be saved");
  });

  it("disables actions while busy", () => {
    render(() => <SettingsDialog {...props({ busy: true })} />);
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("closes through the button", () => {
    const onClose = vi.fn();
    render(() => <SettingsDialog {...props({ onClose })} />);
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with escape", () => {
    const onClose = vi.fn();
    render(() => <SettingsDialog {...props({ onClose })} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("opens the notebook folder", async () => {
    const onReveal = vi.fn(async () => true);
    render(() => <SettingsDialog {...props({ onReveal })} />);
    fireEvent.click(screen.getByRole("button", { name: "open folder" }));
    await waitFor(() => expect(onReveal).toHaveBeenCalledTimes(1));
  });

  it("reports a folder that cannot be opened", async () => {
    render(() => <SettingsDialog {...props({ onReveal: async () => false })} />);
    fireEvent.click(screen.getByRole("button", { name: "open folder" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be opened");
  });
});
