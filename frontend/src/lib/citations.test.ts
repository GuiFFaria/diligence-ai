import { describe, expect, it } from "vitest";
import type { Citation } from "@/lib/api/types";
import { parseAnswer } from "./citations";

const cite = (index: number): Citation => ({
  index,
  document: `doc-${index}`,
  section: "s",
  page: null,
  snippet: "x",
});
const all = [cite(1), cite(2), cite(3)];

describe("parseAnswer", () => {
  it("returns one text segment when there are no markers", () => {
    expect(parseAnswer("Plain answer.", all)).toEqual([
      { type: "text", text: "Plain answer." },
    ]);
  });

  it("turns a marker into a citation segment", () => {
    expect(parseAnswer("Fleet risk [1].", all)).toEqual([
      { type: "text", text: "Fleet risk " },
      { type: "cites", citations: [all[0]] },
      { type: "text", text: "." },
    ]);
  });

  it("groups adjacent markers", () => {
    expect(parseAnswer("Both [2][3].", all)).toEqual([
      { type: "text", text: "Both " },
      { type: "cites", citations: [all[1], all[2]] },
      { type: "text", text: "." },
    ]);
  });

  it("keeps markers with no matching citation as plain text", () => {
    expect(parseAnswer("Unknown [9] here.", all)).toEqual([
      { type: "text", text: "Unknown [9] here." },
    ]);
  });

  it("splits a group around an unmatched marker", () => {
    expect(parseAnswer("A [1][9][2]", all)).toEqual([
      { type: "text", text: "A " },
      { type: "cites", citations: [all[0]] },
      { type: "text", text: "[9]" },
      { type: "cites", citations: [all[1]] },
    ]);
  });

  it("does not group markers separated by text", () => {
    const out = parseAnswer("[1] and [2]", all);
    expect(out.filter((s) => s.type === "cites")).toHaveLength(2);
  });

  it("leaves an incomplete trailing marker as text", () => {
    expect(parseAnswer("Partial [1", all)).toEqual([
      { type: "text", text: "Partial [1" },
    ]);
  });

  it("handles empty citations", () => {
    expect(parseAnswer("Nothing [1].", [])).toEqual([
      { type: "text", text: "Nothing [1]." },
    ]);
  });
});
