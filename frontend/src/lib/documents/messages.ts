import type { ApiError } from "@/lib/api/errors";

export interface Failure {
  message: string;
  /** Whether trying the same file again can help (a network or server problem, not a rejection). */
  retryable: boolean;
}

const FALLBACK = "Something went wrong while uploading. Try again.";

/** Human wording for an upload that the server (or the network) did not accept. */
export function uploadFailure(error: Pick<ApiError, "status" | "message">): Failure {
  const detail = error.message.trim();
  switch (error.status) {
    case 400:
      return { message: "The file is empty.", retryable: false };
    case 409:
      // The backend names the existing document and says whether the content or only the name matched.
      return { message: detail || "A document with this content or name is already in the data room.", retryable: false };
    case 413:
      return { message: "The file is larger than the server accepts.", retryable: false };
    case 415:
      return {
        message: "The server did not accept this file type. Upload a real PDF or HTML file (renaming another type does not work).",
        retryable: false,
      };
    case 422:
      return { message: "No file was received. Pick the file again.", retryable: true };
    case 502:
      return { message: "The document service is unavailable. Try again in a moment.", retryable: true };
    case 0:
      return { message: "Could not reach the server. Check your connection and try again.", retryable: true };
    default:
      return { message: detail || FALLBACK, retryable: error.status >= 500 };
  }
}

export type DeleteOutcome = "busy" | "gone" | "failed";

export function deleteFailure(error: Pick<ApiError, "status" | "message">): { outcome: DeleteOutcome; message: string } {
  if (error.status === 409) {
    return { outcome: "busy", message: "This document is still being processed. Try again shortly." };
  }
  if (error.status === 404) {
    return { outcome: "gone", message: "This document was already removed." };
  }
  if (error.status === 0 || error.status === 502) {
    return { outcome: "failed", message: "Could not reach the server, so nothing was deleted. Try again." };
  }
  return { outcome: "failed", message: error.message.trim() || "The document could not be deleted. Try again." };
}
