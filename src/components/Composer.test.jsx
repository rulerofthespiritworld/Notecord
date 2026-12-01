import { render, fireEvent, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import { Composer } from "./Composer.jsx";

function Harness(props) {
  const [value, setValue] = createSignal(props.initial ?? "");
  return (
    <Composer
      value={value()}
      busy={props.busy ?? false}
      onInput={setValue}
      onSubmit={props.onSubmit}
      onPins={props.onPins}
      pinsOpen={props.pinsOpen}
      placeholder={props.placeholder}
    />
  );
}

describe("Composer", () => {
  it("disables send while empty", () => {
    render(() => <Harness onSubmit={() => {}} />);
    expect(screen.getByRole("button", { name: "Send note" })).toBeDisabled();
  });

  it("submits through the send button", () => {
    const onSubmit = vi.fn();
    render(() => <Harness onSubmit={onSubmit} />);
    fireEvent.input(screen.getByRole("textbox"), { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send note" }));
    expect(onSubmit).toHaveBeenCalledWith("hello");
  });

  it("submits with enter", () => {
    const onSubmit = vi.fn();
    render(() => <Harness onSubmit={onSubmit} />);
    const input = screen.getByRole("textbox");
    fireEvent.input(input, { target: { value: "hello" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("hello");
  });

  it("keeps shift enter for new lines", () => {
    const onSubmit = vi.fn();
    render(() => <Harness onSubmit={onSubmit} />);
    const input = screen.getByRole("textbox");
    fireEvent.input(input, { target: { value: "hello" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("ignores empty submissions", () => {
    const onSubmit = vi.fn();
    render(() => <Harness initial="   " onSubmit={onSubmit} />);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("toggles pinned messages beside settings", () => {
    const onPins = vi.fn();
    render(() => <Harness initial="" onPins={onPins} />);
    fireEvent.click(screen.getByRole("button", { name: "Open pinned messages" }));
    expect(onPins).toHaveBeenCalledTimes(1);
  });

  it("disables send while busy", () => {
    render(() => <Harness initial="hello" busy onSubmit={() => {}} />);
    expect(screen.getByRole("button", { name: "Send note" })).toBeDisabled();
  });

  it("shows a custom placeholder", () => {
    render(() => (
      <Harness initial="" placeholder="write in Notes..." onSubmit={() => {}} />
    ));
    expect(screen.getByPlaceholderText("write in Notes...")).toBeInTheDocument();
  });
});
