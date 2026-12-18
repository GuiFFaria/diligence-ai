import { describe, expect, it } from "vitest";
import { deleteFailure, uploadFailure } from "./messages";

const err = (status: number, message = "") => ({ status, message });

describe("uploadFailure", () => {
  it("shows the server's own text for a duplicate", () => {
    const detail = "Same content as document 3 (ford-10k.htm).";
    expect(uploadFailure(err(409, detail))).toEqual({ message: detail, retryable: false });
  });

  it("has a fallback for a 409 without detail", () => {
    expect(uploadFailure(err(409)).message).toMatch(/already in the data room/);
  });

  it.each([
    [400, /empty/],
    [413, /larger than the server accepts/],
    [415, /PDF or HTML/],
    [422, /No file was received/],
    [502, /unavailable/],
    [0, /Could not reach the server/],
  ])("maps %i", (status, pattern) => {
    expect(uploadFailure(err(status)).message).toMatch(pattern);
  });

  it("only offers a retry for problems that can pass", () => {
    expect(uploadFailure(err(415)).retryable).toBe(false);
    expect(uploadFailure(err(413)).retryable).toBe(false);
    expect(uploadFailure(err(409, "x")).retryable).toBe(false);
    expect(uploadFailure(err(502)).retryable).toBe(true);
    expect(uploadFailure(err(0)).retryable).toBe(true);
    expect(uploadFailure(err(500, "boom"))).toEqual({ message: "boom", retryable: true });
  });
});

describe("deleteFailure", () => {
  it("treats 409 as 'still processing', not a crash", () => {
    expect(deleteFailure(err(409))).toMatchObject({ outcome: "busy", message: expect.stringMatching(/still being processed/) });
  });

  it("treats 404 as already gone", () => {
    expect(deleteFailure(err(404)).outcome).toBe("gone");
  });

  it("reports network trouble without claiming a deletion", () => {
    expect(deleteFailure(err(0))).toMatchObject({ outcome: "failed", message: expect.stringMatching(/nothing was deleted/) });
  });
});
