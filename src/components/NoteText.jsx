import { Effect } from "effect";
import { createEffect, onCleanup } from "solid-js";
import { mountAsync as mountDiagram } from "pele/lazy";

import { failureMessage } from "../lib/errors.js";

/**
 * @param {{ html: string, onOpenLink?: (target: string) => void }} props
 */
export function NoteText(props) {
  let root;
  let mounted = [];
  let generation = 0;

  function teardown() {
    generation += 1;
    for (const diagram of mounted) diagram.destroy();
    mounted = [];
  }

  function settle(figure, run, diagram) {
    if (run !== generation || !figure.isConnected) {
      diagram.destroy();
      return;
    }
    figure.classList.remove("diagram-loading");
    figure.classList.add("diagram-ready");
    mounted.push(diagram);
  }

  function fail(figure, run, cause) {
    if (run !== generation) return;
    figure.classList.remove("diagram-loading");
    figure.classList.add("diagram-error");
    figure.textContent = failureMessage(cause);
  }

  function mount(figure, source, run) {
    const loading = Effect.tryPromise(() => mountDiagram(figure, source, { zoom: false }));
    Effect.runPromise(loading)
      .then((diagram) => settle(figure, run, diagram))
      .catch((cause) => fail(figure, run, cause));
  }

  function attach() {
    teardown();
    if (!root) return;
    const run = generation;
    for (const figure of root.querySelectorAll("figure[data-diagram]")) {
      const source = figure.querySelector(".diagram-source");
      if (!source) continue;
      const text = source.textContent ?? "";
      source.remove();
      figure.classList.add("diagram-loading");
      mount(figure, text, run);
    }
  }

  function followLink(event) {
    const anchor = event.target instanceof Element ? event.target.closest("a.wikilink") : null;
    if (!anchor) return;
    event.preventDefault();
    const target = anchor.dataset.note ?? "";
    if (target) props.onOpenLink?.(target);
  }

  createEffect(() => {
    props.html;
    queueMicrotask(attach);
  });

  onCleanup(teardown);

  return (
    <div
      class="message-text md"
      ref={root}
      innerHTML={props.html}
      onClick={followLink}
    />
  );
}
