"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useReviewQueue } from "@/components/review/queue-provider";
import { deleteDocument, listDocuments, uploadDocument } from "@/lib/api/documents-client";
import { ApiError } from "@/lib/api/errors";
import type { DocumentInfo } from "@/lib/api/extraction-types";
import { deleteFailure, uploadFailure, type DeleteOutcome } from "@/lib/documents/messages";
import { isAbort } from "@/lib/documents/abort";
import { settledAnnouncements, sortDocuments } from "@/lib/documents/order";
import { createPoller, type Poller } from "@/lib/documents/poller";
import { initialRoom, isProcessing, roomReducer, type UploadItem } from "@/lib/documents/room";
import { validateFile } from "@/lib/documents/validate";

export type Connection = "ok" | "retrying" | "lost";

export interface DeleteResult {
  ok: boolean;
  outcome?: DeleteOutcome;
  message?: string;
}

let counter = 0;
const uploadId = () => `upload-${Date.now().toString(36)}-${counter++}`;

/** Everything the Data room screen needs: the list, uploads, polling, announcements and deletion. */
export function useDataRoom() {
  const [state, dispatch] = useReducer(roomReducer, initialRoom);
  const [announcement, setAnnouncement] = useState("");
  const [connection, setConnection] = useState<Connection>("ok");
  /** Per failed document: a note shown on its row (for example "pick the file again"). */
  const [notes, setNotes] = useState<Record<number, string>>({});
  const { refresh: refreshQueue } = useReviewQueue();

  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  /** Files kept in memory so a failed document can be retried without picking it again. */
  const documentFiles = useRef(new Map<number, File>());
  const pendingFiles = useRef(new Map<string, File>());
  const controllers = useRef(new Set<AbortController>());
  const poller = useRef<Poller | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  // ---- loading and polling ------------------------------------------------------------------

  const fetchList = useCallback(async (signal: AbortSignal): Promise<boolean> => {
    const version = latest.current.version;
    const documents = await listDocuments(signal);
    if (signal.aborted) return false;
    if (latest.current.version === version) {
      const done = settledAnnouncements(latest.current.documents, documents);
      if (done.length > 0) setAnnouncement(done.join(" "));
    }
    dispatch({ type: "load-ok", documents, version });
    setConnection("ok");
    return isProcessing(documents);
  }, []);

  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const version = latest.current.version;
    fetchList(controller.signal).catch((cause: unknown) => {
      if (controller.signal.aborted || isAbort(cause)) return;
      dispatch({ type: "load-fail", status: cause instanceof ApiError ? cause.status : 0, version });
    });
    return () => controller.abort();
  }, [fetchList, loadAttempt]);

  useEffect(() => {
    const instance = createPoller({
      tick: fetchList,
      onRetrying: () => setConnection("retrying"),
      onGiveUp: () => setConnection("lost"),
    });
    poller.current = instance;
    const upload = controllers.current;
    return () => {
      instance.stop();
      upload.forEach((c) => c.abort());
      poller.current = null;
    };
  }, [fetchList]);

  // Poll while anything is processing; a newly processing document restarts the backoff.
  const processingKey = useMemo(
    () =>
      state.documents
        .filter((d) => d.status === "processing")
        .map((d) => d.id)
        .join(","),
    [state.documents],
  );
  useEffect(() => {
    if (processingKey) poller.current?.start();
    else poller.current?.stop();
  }, [processingKey]);

  const reload = useCallback(() => {
    setConnection("ok");
    dispatch({ type: "load-start" });
    setLoadAttempt((n) => n + 1);
    if (processingKey) poller.current?.start();
  }, [processingKey]);

  // ---- uploading ----------------------------------------------------------------------------

  const send = useCallback((id: string, file: File) => {
    const controller = new AbortController();
    controllers.current.add(controller);
    uploadDocument(file, {
      signal: controller.signal,
      onProgress: (progress) => dispatch({ type: "upload-progress", id, progress }),
    })
      .then((document) => {
        pendingFiles.current.delete(id);
        documentFiles.current.set(document.id, file);
        dispatch({ type: "upload-accepted", id, document });
      })
      .catch((cause: unknown) => {
        if (isAbort(cause)) return;
        const failure = uploadFailure(cause instanceof ApiError ? cause : new ApiError(0, "Network error"));
        if (!failure.retryable) pendingFiles.current.delete(id);
        dispatch({ type: "upload-rejected", id, message: failure.message, retryable: failure.retryable });
      })
      .finally(() => controllers.current.delete(controller));
  }, []);

  /** Each file is checked and uploaded on its own: one refusal never affects the others. */
  const addFiles = useCallback(
    (files: File[]) => {
      const items: UploadItem[] = files.map((file) => {
        const message = validateFile(file);
        const id = uploadId();
        const base = { id, name: file.name, size: file.size };
        if (message) return { ...base, state: "rejected", progress: null, message, retryable: false };
        pendingFiles.current.set(id, file);
        return { ...base, state: "uploading", progress: 0 };
      });
      dispatch({ type: "upload-add", items });
      items.forEach((item, i) => {
        if (item.state === "uploading") send(item.id, files[i]);
      });
      const refused = items.filter((i) => i.state === "rejected").length;
      setAnnouncement(
        `${items.length - refused} ${items.length - refused === 1 ? "file" : "files"} uploading${
          refused ? `, ${refused} not accepted` : ""
        }.`,
      );
    },
    [send],
  );

  const retryUpload = useCallback(
    (id: string) => {
      const file = pendingFiles.current.get(id);
      if (!file) return;
      dispatch({ type: "upload-restart", id });
      send(id, file);
    },
    [send],
  );

  const dismissUpload = useCallback((id: string) => {
    pendingFiles.current.delete(id);
    dispatch({ type: "upload-dismiss", id });
  }, []);

  /** Re-uploads a failed document. The server replaces a failed document that has the same name. */
  const retryDocument = useCallback(
    (document: DocumentInfo) => {
      const file = documentFiles.current.get(document.id);
      if (!file) {
        setNotes((all) => ({
          ...all,
          [document.id]: `The original file is no longer in this browser tab. Pick ${document.name} again to retry.`,
        }));
        pickerRef.current?.click();
        return;
      }
      setNotes((all) => ({ ...all, [document.id]: "" }));
      addFiles([file]);
    },
    [addFiles],
  );

  // ---- deleting -----------------------------------------------------------------------------

  const remove = useCallback(
    async (document: DocumentInfo): Promise<DeleteResult> => {
      try {
        await deleteDocument(document.id);
      } catch (cause) {
        const failure = deleteFailure(cause instanceof ApiError ? cause : new ApiError(0, "Network error"));
        if (failure.outcome === "gone") {
          dispatch({ type: "document-removed", id: document.id });
          refreshQueue();
        }
        return { ok: failure.outcome === "gone", ...failure };
      }
      documentFiles.current.delete(document.id);
      dispatch({ type: "document-removed", id: document.id });
      // Its extractions are gone too, so the review queue count in the nav is stale.
      refreshQueue();
      setAnnouncement(`${document.name} was deleted.`);
      return { ok: true };
    },
    [refreshQueue],
  );

  const documents = useMemo(() => sortDocuments(state.documents), [state.documents]);

  return {
    state,
    documents,
    announcement,
    connection,
    notes,
    pickerRef,
    addFiles,
    retryUpload,
    dismissUpload,
    retryDocument,
    remove,
    reload,
  };
}
