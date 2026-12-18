/** Keyboard shortcuts for the review queue. Pure so the "don't fire while typing" rule is testable. */

export type ShortcutAction = "next" | "previous" | "accept" | "reject" | "note";

export const SHORTCUTS: { keys: string; label: string; action: ShortcutAction }[] = [
  { keys: "J", label: "Next", action: "next" },
  { keys: "K", label: "Previous", action: "previous" },
  { keys: "A", label: "Accept", action: "accept" },
  { keys: "R", label: "Reject", action: "reject" },
  { keys: "N", label: "Note", action: "note" },
];

const BY_KEY: Record<string, ShortcutAction> = {
  j: "next",
  k: "previous",
  a: "accept",
  r: "reject",
  n: "note",
};

export interface ShortcutEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  defaultPrevented?: boolean;
  /** A DOM event target, or a stand-in with the same two fields. */
  target: object | null;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** True when the keystroke belongs to a text field (or the browser), not to the queue. */
export function isTyping(event: Pick<ShortcutEvent, "target">): boolean {
  const target = event.target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!target) return false;
  return TYPING_TAGS.has((target.tagName ?? "").toUpperCase()) || target.isContentEditable === true;
}

export function shortcutFor(event: ShortcutEvent): ShortcutAction | null {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return null;
  if (isTyping(event)) return null;
  return BY_KEY[event.key.toLowerCase()] ?? null;
}
