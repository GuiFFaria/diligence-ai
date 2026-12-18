import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, extensionOf, formatBytes, validateFile } from "./validate";

describe("validateFile", () => {
  it.each(["a.pdf", "a.PDF", "b.htm", "c.HTML", "report.v2.final.pdf"])("accepts %s", (name) => {
    expect(validateFile({ name, size: 1000 })).toBeNull();
  });

  it.each(["notes.txt", "sheet.xlsx", "noextension", "archive.pdf.zip", ".pdf.exe"])(
    "rejects the type of %s",
    (name) => {
      expect(validateFile({ name, size: 1000 })).toMatch(/Only PDF and HTML/);
    },
  );

  it("rejects an empty file", () => {
    expect(validateFile({ name: "a.pdf", size: 0 })).toBe("This file is empty.");
  });

  it("accepts a file exactly at the limit and rejects one byte over", () => {
    expect(validateFile({ name: "a.pdf", size: MAX_UPLOAD_BYTES })).toBeNull();
    expect(validateFile({ name: "a.pdf", size: MAX_UPLOAD_BYTES + 1 })).toMatch(/limit is 30 MB/);
  });

  it("checks the type before the size", () => {
    expect(validateFile({ name: "a.txt", size: MAX_UPLOAD_BYTES * 2 })).toMatch(/Only PDF/);
  });
});

describe("helpers", () => {
  it("reads the last extension, lowercased", () => {
    expect(extensionOf("A.B.HTML")).toBe(".html");
    expect(extensionOf("none")).toBe("");
  });

  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
