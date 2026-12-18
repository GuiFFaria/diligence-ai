import { ApiError } from "./errors";
import { settleDocuments, storedDocuments } from "./documents-store";
import {
  STALE_FIXTURE_ID,
  extractionFixtures,
  fieldFixtures,
} from "./extraction-fixtures";
import {
  NOTE_MAX,
  type DocumentInfo,
  type Extraction,
  type FieldInfo,
  type ReviewRequest,
  type ReviewStatus,
} from "./extraction-types";

/** Mock latency. Short, so the loading and "saving" states are visible but quick. */
export const MOCK_READ_MS = 350;
export const MOCK_REVIEW_MS = 700;

/** In-memory copy of the fixtures. Decisions last until the page is reloaded. */
let store: Extraction[] = structuredClone(extractionFixtures);
let staleTripped = false;

export function resetMock(): void {
  store = structuredClone(extractionFixtures);
  staleTripped = false;
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

export async function mockDocuments(signal?: AbortSignal): Promise<DocumentInfo[]> {
  await wait(MOCK_READ_MS, signal);
  // Shared with the Data room mock, so uploaded documents show up here once they are ready.
  settleDocuments(Date.now());
  return storedDocuments().map((d) => ({ ...d.info }));
}

/** Deleting a document removes its extractions (and so its review items), as the server does. */
export function dropMockExtractionsFor(documentName: string): void {
  store = store.filter((e) => e.document !== documentName);
}

export async function mockFields(signal?: AbortSignal): Promise<FieldInfo[]> {
  await wait(120, signal);
  return structuredClone(fieldFixtures);
}

export async function mockExtractions(
  filter: { document?: string; reviewStatus?: ReviewStatus },
  signal?: AbortSignal,
): Promise<Extraction[]> {
  await wait(MOCK_READ_MS, signal);
  return structuredClone(
    store.filter(
      (e) =>
        (!filter.document || e.document === filter.document) &&
        (!filter.reviewStatus || e.review_status === filter.reviewStatus),
    ),
  );
}

export async function mockExtraction(id: number, signal?: AbortSignal): Promise<Extraction> {
  await wait(200, signal);
  const found = store.find((e) => e.id === id);
  if (!found) throw new ApiError(404, "Extraction not found");
  return structuredClone(found);
}

/** Mirrors `POST /extractions/{id}/review`, including its 404, 409 and 422 rules. */
export async function mockReview(
  id: number,
  request: ReviewRequest,
  signal?: AbortSignal,
): Promise<Extraction> {
  await wait(MOCK_REVIEW_MS, signal);
  const current = store.find((e) => e.id === id);
  if (!current) throw new ApiError(404, "Extraction not found");
  if (request.note !== undefined && request.note.length > NOTE_MAX) {
    throw new ApiError(422, `String should have at most ${NOTE_MAX} characters`);
  }

  // The demo's stale result: while the reviewer was reading, it gets re-extracted.
  if (id === STALE_FIXTURE_ID && !staleTripped) {
    staleTripped = true;
    current.extracted_at = "2026-12-18T08:45:12.640000Z";
    current.rejected = 1;
    current.items[0] = {
      ...current.items[0],
      confidence: "high",
      flags: [],
      quote:
        "If Availability under the ABS facility is less than 10% of the borrowing base, the Company must maintain a fixed charge coverage ratio of at least 1.0 to 1.0.",
    };
  }

  if (request.extracted_at !== current.extracted_at) {
    throw new ApiError(409, "Result changed since you loaded it; reload and review again");
  }
  if (request.decision === "accept" && current.status === "failed") {
    throw new ApiError(409, "A failed extraction cannot be accepted; re-run it");
  }

  current.review_status = request.decision === "accept" ? "accepted" : "rejected";
  current.review_note = request.note?.trim() || null;
  return structuredClone(current);
}
