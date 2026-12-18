import type { DocumentInfo } from "@/lib/api/extraction-types";

/** A file the user picked that has not become a server document yet (uploading) or was refused. */
export interface UploadItem {
  id: string;
  name: string;
  size: number;
  state: "uploading" | "rejected";
  /** 0..100 while uploading; null when the browser cannot tell. */
  progress: number | null;
  /** Why it was refused. */
  message?: string;
  /** Whether trying the same file again can help. */
  retryable?: boolean;
}

export interface RoomState {
  load: "loading" | "ready" | "error";
  loadStatus: number;
  documents: DocumentInfo[];
  uploads: UploadItem[];
  /** Bumped by every local change, so a list fetched before it is not allowed to undo it. */
  version: number;
}

export type RoomAction =
  | { type: "load-start" }
  | { type: "load-ok"; documents: DocumentInfo[]; version: number }
  | { type: "load-fail"; status: number; version: number }
  | { type: "upload-add"; items: UploadItem[] }
  | { type: "upload-progress"; id: string; progress: number | null }
  | { type: "upload-restart"; id: string }
  | { type: "upload-accepted"; id: string; document: DocumentInfo }
  | { type: "upload-rejected"; id: string; message: string; retryable: boolean }
  | { type: "upload-dismiss"; id: string }
  | { type: "document-removed"; id: number };

export const initialRoom: RoomState = {
  load: "loading",
  loadStatus: 0,
  documents: [],
  uploads: [],
  version: 0,
};

/** Replaces a document with the same id; a failed document with the same name is replaced by a new upload. */
function upsert(documents: DocumentInfo[], document: DocumentInfo): DocumentInfo[] {
  const rest = documents.filter(
    (d) => d.id !== document.id && !(d.status === "failed" && d.name === document.name),
  );
  return [document, ...rest];
}

const patchUpload = (uploads: UploadItem[], id: string, patch: Partial<UploadItem>) =>
  uploads.map((u) => (u.id === id ? { ...u, ...patch } : u));

export function roomReducer(state: RoomState, action: RoomAction): RoomState {
  switch (action.type) {
    case "load-start":
      return state.load === "ready" ? state : { ...state, load: "loading" };
    case "load-ok":
      // A list requested before a local change would undo it (a document just uploaded or deleted).
      if (action.version !== state.version) return state.load === "ready" ? state : { ...state, load: "ready" };
      return { ...state, load: "ready", documents: action.documents };
    case "load-fail":
      // A failed refresh keeps what is on screen; only the first load shows an error page.
      return state.load === "ready" ? state : { ...state, load: "error", loadStatus: action.status };
    case "upload-add":
      return { ...state, uploads: [...action.items, ...state.uploads] };
    case "upload-progress":
      return { ...state, uploads: patchUpload(state.uploads, action.id, { progress: action.progress }) };
    case "upload-restart":
      return {
        ...state,
        uploads: patchUpload(state.uploads, action.id, {
          state: "uploading",
          progress: 0,
          message: undefined,
          retryable: undefined,
        }),
      };
    case "upload-accepted":
      return {
        ...state,
        load: "ready",
        version: state.version + 1,
        uploads: state.uploads.filter((u) => u.id !== action.id),
        documents: upsert(state.documents, action.document),
      };
    case "upload-rejected":
      return {
        ...state,
        uploads: patchUpload(state.uploads, action.id, {
          state: "rejected",
          progress: null,
          message: action.message,
          retryable: action.retryable,
        }),
      };
    case "upload-dismiss":
      return { ...state, uploads: state.uploads.filter((u) => u.id !== action.id) };
    case "document-removed":
      return {
        ...state,
        version: state.version + 1,
        documents: state.documents.filter((d) => d.id !== action.id),
      };
  }
}

export const isProcessing = (documents: readonly DocumentInfo[]): boolean =>
  documents.some((d) => d.status === "processing");
