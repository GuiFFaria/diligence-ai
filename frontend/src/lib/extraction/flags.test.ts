import { describe, expect, it } from "vitest";
import { flagText, flagTexts } from "./flags";

describe("flagText", () => {
  it("explains the known backend flags in plain language", () => {
    expect(flagText("number not found in quote")).toMatch(/figure in the summary/i);
    expect(flagText("quote lacks the key term")).toMatch(/wrong passage/i);
    expect(flagText("short quote")).toMatch(/very short/i);
    expect(flagText("quote corrected on retry")).toMatch(/second attempt/i);
    expect(flagText("source number corrected")).toMatch(/source reference/i);
  });

  it("matches flags regardless of case and surrounding space", () => {
    expect(flagText("  Short Quote ")).toBe(flagText("short quote"));
  });

  it("turns unknown flags into a readable sentence instead of dropping them", () => {
    expect(flagText("date_mismatch")).toBe("Date mismatch.");
    expect(flagText("looks odd!")).toBe("Looks odd!");
  });

  it("drops blank flags and duplicates", () => {
    expect(flagTexts(["short quote", "", "  ", "short quote"])).toHaveLength(1);
  });
});
