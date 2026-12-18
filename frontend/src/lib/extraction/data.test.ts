import { describe, expect, it } from "vitest";
import { humanizeKey, summarizeItem } from "./data";

describe("summarizeItem", () => {
  it("uses the summary as headline and lists the field's known keys in order", () => {
    const out = summarizeItem("covenants", {
      threshold: "3.5x",
      kind: "financial",
      summary: "Leverage ratio",
    });
    expect(out.headline).toBe("Leverage ratio");
    expect(out.rows.map((r) => r.key)).toEqual(["kind", "threshold"]);
  });

  it("leads with the title for key risks and keeps the summary as a row", () => {
    const out = summarizeItem("key_risks", { title: "Supply chain", summary: "Single-source parts" });
    expect(out.headline).toBe("Supply chain");
    expect(out.rows).toEqual([{ key: "summary", label: "Summary", value: "Single-source parts" }]);
  });

  it("formats percent_of_revenue for numbers and keeps strings as given", () => {
    expect(summarizeItem("revenue_concentration", { percent_of_revenue: 12.5 }).rows[0]).toMatchObject({
      label: "% of revenue",
      value: "12.5%",
    });
    expect(summarizeItem("revenue_concentration", { percent_of_revenue: "about 10%" }).rows[0].value).toBe(
      "about 10%",
    );
  });

  it("skips missing, null and blank values", () => {
    const out = summarizeItem("change_of_control", { summary: "S", trigger: null, consequence: "  " });
    expect(out.rows).toEqual([]);
  });

  it("shows unknown keys after the known ones, including non-string values", () => {
    const out = summarizeItem("covenants", { summary: "S", kind: "other", waived: true, tags: ["a", "b"] });
    expect(out.rows.map((r) => [r.key, r.value])).toEqual([
      ["kind", "other"],
      ["waived", "Yes"],
      ["tags", "a, b"],
    ]);
  });

  it("copes with a field it has never seen and with malformed data", () => {
    expect(summarizeItem("brand_new", { note: "x" })).toEqual({
      headline: null,
      rows: [{ key: "note", label: "Note", value: "x" }],
    });
    expect(summarizeItem("covenants", null)).toEqual({ headline: null, rows: [] });
    expect(summarizeItem("covenants", [] as unknown as Record<string, unknown>)).toEqual({
      headline: null,
      rows: [],
    });
  });

  it("humanizes snake_case keys", () => {
    expect(humanizeKey("change_of_control")).toBe("Change of control");
  });
});
