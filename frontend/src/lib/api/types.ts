/** Types for the backend `POST /ask` contract. Keep in sync with the API. */

export interface AskRequest {
  /** 3-1000 characters. */
  question: string;
  /** Passages to retrieve, 1-12 (backend default 6). */
  k?: number;
}

export interface Citation {
  /** The number used in the answer text, e.g. `[1]`. */
  index: number;
  document: string;
  section: string;
  page: number | null;
  snippet: string;
}

export interface ConflictClaim {
  source: Citation;
  /** Verbatim quote from the source passage. */
  quote: string;
}

export interface Conflict {
  /** The disputed fact, e.g. "outstanding debt". */
  fact: string;
  summary: string;
  claims: ConflictClaim[];
}

export interface AskResponse {
  text: string;
  found: boolean;
  citations: Citation[];
  warnings: string[];
  conflicts: Conflict[];
}

export const QUESTION_MIN = 3;
export const QUESTION_MAX = 1000;
