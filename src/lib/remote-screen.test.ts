import { describe, expect, it } from "vitest";
import { parseInputEvent, parseInputEvents } from "./remote-screen";

describe("parseInputEvent", () => {
  it("clamps move coordinates to 0..1", () => {
    expect(parseInputEvent({ t: "move", x: 0.5, y: 1.4 })).toEqual({ t: "move", x: 0.5, y: 1 });
    expect(parseInputEvent({ t: "move", x: -2, y: 0.2 })).toEqual({ t: "move", x: 0, y: 0.2 });
    expect(parseInputEvent({ t: "move", x: "a", y: 0.2 })).toBeNull();
  });
  it("defaults a click to the left button and keeps double", () => {
    expect(parseInputEvent({ t: "click", x: 0.1, y: 0.1 })).toEqual({
      t: "click",
      x: 0.1,
      y: 0.1,
      button: "left",
    });
    expect(parseInputEvent({ t: "click", x: 0.1, y: 0.1, button: "right", double: true })).toEqual({
      t: "click",
      x: 0.1,
      y: 0.1,
      button: "right",
      double: true,
    });
  });
  it("bounds scroll and drops a zero scroll", () => {
    expect(parseInputEvent({ t: "scroll", x: 0.5, y: 0.5, dy: 99 })).toEqual({
      t: "scroll",
      x: 0.5,
      y: 0.5,
      dy: 10,
    });
    expect(parseInputEvent({ t: "scroll", x: 0.5, y: 0.5, dy: 0 })).toBeNull();
  });
  it("caps typed text and keeps known keys only", () => {
    expect(parseInputEvent({ t: "text", s: "x".repeat(999) })).toEqual({
      t: "text",
      s: "x".repeat(500),
    });
    expect(parseInputEvent({ t: "text", s: "" })).toBeNull();
    expect(parseInputEvent({ t: "key", k: "enter" })).toEqual({ t: "key", k: "enter" });
    expect(parseInputEvent({ t: "key", k: "f1" })).toBeNull();
  });
  it("rejects unknown event types", () => {
    expect(parseInputEvent({ t: "drag", x: 0, y: 0 })).toBeNull();
    expect(parseInputEvent(null)).toBeNull();
  });
});

describe("parseInputEvents", () => {
  it("drops bad events and caps the batch at 40", () => {
    const many = Array.from({ length: 60 }, () => ({ t: "key", k: "down" }));
    expect(parseInputEvents([{ t: "bad" }, { t: "key", k: "enter" }]).length).toBe(1);
    expect(parseInputEvents(many).length).toBe(40);
    expect(parseInputEvents("nope")).toEqual([]);
  });
});
