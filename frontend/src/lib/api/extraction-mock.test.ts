import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "./errors";
import { STALE_FIXTURE_ID } from "./extraction-fixtures";
import { mockExtraction, mockReview, resetMock } from "./extraction-mock";

const FAILED_ID = 1;
const FOUND_ID = 3;

async function status(promise: Promise<unknown>): Promise<number | "ok"> {
  try {
    await promise;
    return "ok";
  } catch (e) {
    return e instanceof ApiError ? e.status : -1;
  }
}

beforeEach(() => resetMock());

describe("mockReview", () => {
  it("accepts with the extracted_at it was given and stores a trimmed note", async () => {
    const shown = await mockExtraction(FOUND_ID);
    const out = await mockReview(FOUND_ID, { decision: "accept", note: "ok", extracted_at: shown.extracted_at });
    expect(out.review_status).toBe("accepted");
    expect(out.review_note).toBe("ok");
  });

  it("answers 409 to the first review of the stale fixture, then accepts the reloaded one", async () => {
    const shown = await mockExtraction(STALE_FIXTURE_ID);
    expect(await status(mockReview(STALE_FIXTURE_ID, { decision: "accept", extracted_at: shown.extracted_at }))).toBe(409);

    const fresh = await mockExtraction(STALE_FIXTURE_ID);
    expect(fresh.extracted_at).not.toBe(shown.extracted_at);
    expect(fresh.review_status).toBe("needs_review");
    const out = await mockReview(STALE_FIXTURE_ID, { decision: "accept", extracted_at: fresh.extracted_at });
    expect(out.review_status).toBe("accepted");
  });

  it("refuses to accept a failed run with 409 but lets it be rejected", async () => {
    const shown = await mockExtraction(FAILED_ID);
    expect(await status(mockReview(FAILED_ID, { decision: "accept", extracted_at: shown.extracted_at }))).toBe(409);
    const out = await mockReview(FAILED_ID, { decision: "reject", extracted_at: shown.extracted_at });
    expect(out.review_status).toBe("rejected");
  });

  it("answers 404 for an unknown id and 422 for a note over 1000 characters", async () => {
    expect(await status(mockReview(9999, { decision: "accept", extracted_at: "x" }))).toBe(404);
    const shown = await mockExtraction(FOUND_ID);
    expect(
      await status(
        mockReview(FOUND_ID, { decision: "accept", note: "x".repeat(1001), extracted_at: shown.extracted_at }),
      ),
    ).toBe(422);
  });
});
