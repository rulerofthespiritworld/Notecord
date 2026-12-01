import { describe, expect, it } from "vitest";

import { History } from "./history.js";

describe("History", () => {
  it("starts at the initial value", () => {
    const history = new History("one");
    expect(history.current).toBe("one");
  });

  it("records new values", () => {
    const history = new History("one");
    history.push("two");
    expect(history.current).toBe("two");
  });

  it("ignores duplicate values", () => {
    const history = new History("one");
    history.push("one");
    history.push("one");
    history.undo();
    expect(history.current).toBe("one");
  });

  it("undoes and redoes", () => {
    const history = new History("one");
    history.push("two");
    history.push("three");
    expect(history.undo()).toBe("two");
    expect(history.undo()).toBe("one");
    expect(history.redo()).toBe("two");
  });

  it("stops at the boundaries", () => {
    const history = new History("one");
    expect(history.undo()).toBe("one");
    expect(history.redo()).toBe("one");
  });

  it("drops the redo branch after a new edit", () => {
    const history = new History("one");
    history.push("two");
    history.undo();
    history.push("three");
    expect(history.redo()).toBe("three");
    expect(history.undo()).toBe("one");
  });

  it("clears the branch when pushing after undo", () => {
    const history = new History("one");
    history.push("two");
    history.push("three");
    history.undo();
    history.push("new");
    expect(history.redo()).toBe("new");
    expect(history.undo()).toBe("two");
    expect(history.undo()).toBe("one");
  });
});
