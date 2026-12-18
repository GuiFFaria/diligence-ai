import { describe, expect, it } from "vitest";
import { shortcutFor, type ShortcutEvent } from "./shortcuts";

const press = (key: string, over: Partial<ShortcutEvent> = {}): ShortcutEvent => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  target: { tagName: "BODY" },
  ...over,
});

describe("shortcutFor", () => {
  it("maps the queue keys, in either case", () => {
    expect(shortcutFor(press("j"))).toBe("next");
    expect(shortcutFor(press("K"))).toBe("previous");
    expect(shortcutFor(press("a"))).toBe("accept");
    expect(shortcutFor(press("r"))).toBe("reject");
    expect(shortcutFor(press("n"))).toBe("note");
  });

  it("does not fire while typing in the note box or another field", () => {
    for (const tagName of ["TEXTAREA", "INPUT", "SELECT"]) {
      expect(shortcutFor(press("a", { target: { tagName } }))).toBeNull();
    }
    expect(shortcutFor(press("r", { target: { tagName: "DIV", isContentEditable: true } }))).toBeNull();
  });

  it("leaves browser shortcuts alone", () => {
    expect(shortcutFor(press("r", { metaKey: true }))).toBeNull();
    expect(shortcutFor(press("a", { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(press("j", { altKey: true }))).toBeNull();
    expect(shortcutFor(press("j", { defaultPrevented: true }))).toBeNull();
  });

  it("ignores other keys", () => {
    expect(shortcutFor(press("x"))).toBeNull();
    expect(shortcutFor(press("Enter"))).toBeNull();
  });
});
