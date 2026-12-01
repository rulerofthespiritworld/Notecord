import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { NoteText } from "./NoteText.jsx";

const html =
  '<p>see <a class="wikilink" data-note="John" href="#note"><span class="wikilink-bracket">[[</span><span class="wikilink-name">John</span><span class="wikilink-bracket">]]</span></a></p>';

describe("NoteText", () => {
  it("renders the html", () => {
    const { container } = render(() => <NoteText html="<p>hello</p>" />);
    expect(container.querySelector(".message-text")).toHaveTextContent("hello");
  });

  it("opts into wikilinks", () => {
    const onOpenLink = vi.fn();
    render(() => <NoteText html={html} onOpenLink={onOpenLink} />);
    fireEvent.click(screen.getByText("John", { selector: ".wikilink-name" }));
    expect(onOpenLink).toHaveBeenCalledWith("John");
  });

  it("opens a link when its bracket is clicked", () => {
    const onOpenLink = vi.fn();
    const { container } = render(() => <NoteText html={html} onOpenLink={onOpenLink} />);
    fireEvent.click(container.querySelector(".wikilink-bracket"));
    expect(onOpenLink).toHaveBeenCalledWith("John");
  });

  it("ignores clicks that are not wikilinks", () => {
    const onOpenLink = vi.fn();
    render(() => <NoteText html="<p>hello</p>" onOpenLink={onOpenLink} />);
    fireEvent.click(screen.getByText("hello"));
    expect(onOpenLink).not.toHaveBeenCalled();
  });

  it("ignores links without a target", () => {
    const onOpenLink = vi.fn();
    render(() => (
      <NoteText
        html='<p><a class="wikilink" href="#note"><span class="wikilink-name">Empty</span></a></p>'
        onOpenLink={onOpenLink}
      />
    ));
    fireEvent.click(screen.getByText("Empty"));
    expect(onOpenLink).not.toHaveBeenCalled();
  });

  it("works without a link handler", () => {
    render(() => <NoteText html={html} />);
    fireEvent.click(screen.getByText("John", { selector: ".wikilink-name" }));
    expect(screen.getByText("John", { selector: ".wikilink-name" })).toBeInTheDocument();
  });
});
