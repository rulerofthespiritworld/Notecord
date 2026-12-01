import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { TopicBar } from "./TopicBar.jsx";

describe("TopicBar", () => {
  it("stays absent on the root page", () => {
    render(() => <TopicBar open={false} />);
    expect(document.querySelector(".topic-bar")).toBeNull();
  });

  it("shows the deeplink at the left", () => {
    render(() => <TopicBar open topic="Notes" />);
    expect(screen.getByText("#Notes")).toBeInTheDocument();
  });

  it("shows the formatted folder creation time at the right", () => {
    render(() => <TopicBar open topic="Notes" stamp="01/12/2026 16:10:41" />);
    expect(document.querySelector(".topic-stamp")).toHaveTextContent("01/12/2026 16:10:41");
  });

  it("shows the lowercase root title and pin button", () => {
    const onPins = vi.fn();
    render(() => <TopicBar open root pinCount={2} pinsOpen onPins={onPins} />);
    expect(screen.getByText("notecord")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back to notes" })).toBeNull();
    expect(document.querySelector(".topic-stamp")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pinned messages" }));
    expect(onPins).toHaveBeenCalledTimes(1);
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("goes back without any extra page chrome", () => {
    const onBack = vi.fn();
    render(() => <TopicBar open topic="Notes" onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Back to notes" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".main-head")).toBeNull();
  });
});
