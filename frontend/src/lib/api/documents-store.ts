import { documentFixtures } from "./extraction-fixtures";
import type { DocumentInfo } from "./extraction-types";

/** A mock document plus what the mock needs to run its fake processing. */
export interface StoredDocument {
  info: DocumentInfo;
  /** Size of the uploaded file; unknown for the seeded documents. */
  size: number | null;
  /** When processing ends (ms since epoch), and how. Resolved lazily on read, so no timers exist. */
  settle?: { at: number; outcome: "ready" | "failed"; chunks: number; error: string | null };
}

const seed = (): StoredDocument[] =>
  structuredClone(documentFixtures).map((info) => ({ info, size: null }));

let documents: StoredDocument[] = seed();
let nextId = Math.max(...documentFixtures.map((d) => d.id)) + 1;

export const allocateId = (): number => nextId++;
export const storedDocuments = (): StoredDocument[] => documents;
export const setStoredDocuments = (next: StoredDocument[]): void => {
  documents = next;
};

export function resetDocumentsMock(): void {
  documents = seed();
  nextId = Math.max(...documentFixtures.map((d) => d.id)) + 1;
}

/** Moves finished documents from `processing` to their outcome. */
export function settleDocuments(now: number): void {
  for (const doc of documents) {
    const { settle } = doc;
    if (doc.info.status !== "processing" || !settle || settle.at > now) continue;
    doc.info = { ...doc.info, status: settle.outcome, chunks: settle.chunks, error: settle.error };
    doc.settle = undefined;
  }
}
