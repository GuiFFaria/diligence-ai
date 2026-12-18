"use client";

import { CheckCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LoadError, LoadingState } from "@/components/shared/load-states";
import { ScreenHeader } from "@/components/shared/screen-header";
import { ApiError } from "@/lib/api/errors";
import { listFields } from "@/lib/api/extraction-client";
import type { FieldInfo, ReviewDecision } from "@/lib/api/extraction-types";
import { acceptBlockedReason, noteError } from "@/lib/extraction/review";
import { SHORTCUTS, shortcutFor } from "@/lib/extraction/shortcuts";
import { DecisionBar } from "./decision-bar";
import { useReviewQueue } from "./queue-provider";
import { QueueList } from "./queue-list";
import { ReviewDetail, type Notice } from "./review-detail";

function Shortcuts() {
  return (
    <p
      aria-label="Keyboard shortcuts"
      className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground lg:flex"
    >
      {SHORTCUTS.map((s) => (
        <span key={s.keys} className="flex items-center gap-1">
          <kbd className="rounded border bg-muted/60 px-1.5 font-mono text-[10px] leading-4">{s.keys}</kbd>
          {s.label}
        </span>
      ))}
    </p>
  );
}

export function ReviewScreen() {
  const { state, queue, count, refresh, submit } = useReviewQueue();
  const [fields, setFields] = useState<Map<string, FieldInfo>>(new Map());
  const [selected, setSelected] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [notices, setNotices] = useState<Record<number, Notice>>({});
  const [announce, setAnnounce] = useState("");
  const noteRef = useRef<HTMLTextAreaElement>(null);

  // Fresh data every time the screen opens; the nav count was loaded earlier.
  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const ctl = new AbortController();
    listFields(ctl.signal).then(
      (list) => setFields(new Map(list.map((f) => [f.name, f]))),
      () => undefined,
    );
    return () => ctl.abort();
  }, []);

  const activeId = queue.some((q) => q.id === selected) ? selected : (queue[0]?.id ?? null);
  const result = queue.find((q) => q.id === activeId) ?? null;
  const saving: ReviewDecision | null = result ? (state.pending[result.id] ?? null) : null;

  const move = useCallback(
    (delta: number) => {
      if (queue.length === 0) return;
      const at = Math.max(0, queue.findIndex((q) => q.id === activeId));
      const next = queue[Math.min(queue.length - 1, Math.max(0, at + delta))];
      setSelected(next.id);
    },
    [queue, activeId],
  );

  const decide = useCallback(
    async (decision: ReviewDecision) => {
      if (!result || result.id in state.pending) return;
      const shown = result;
      if (decision === "accept" && acceptBlockedReason(shown)) return;
      const index = queue.findIndex((q) => q.id === shown.id);
      const neighbour = queue[index + 1] ?? queue[index - 1] ?? null;
      const note = notes[shown.id] ?? "";
      // The buttons are disabled for an over-long note; the shortcuts must respect that too.
      if (noteError(note)) return;

      setNotices(({ [shown.id]: _dropped, ...rest }) => (void _dropped, rest));
      const outcome = await submit(shown, decision, note);

      if (outcome.ok) {
        setNotes(({ [shown.id]: _dropped, ...rest }) => (void _dropped, rest));
        setAnnounce(
          `${decision === "accept" ? "Accepted" : "Rejected"} ${shown.document}, ${
            fields.get(shown.field)?.label ?? shown.field
          }. Saved.`,
        );
        // Move on only if the reviewer is still looking at the result they decided.
        setSelected((current) => (current === shown.id || current === null ? (neighbour?.id ?? null) : current));
        return;
      }
      setNotices((all) => ({ ...all, [shown.id]: { failure: outcome.failure, detail: outcome.detail } }));
      setAnnounce("Your decision was not saved.");
    },
    [result, state.pending, queue, notes, submit, fields],
  );

  const handlers = useMemo(
    () => ({
      next: () => move(1),
      previous: () => move(-1),
      accept: () => void decide("accept"),
      reject: () => void decide("reject"),
      note: () => noteRef.current?.focus(),
    }),
    [move, decide],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // The quote panel and other dialogs own the keyboard while open.
      if (document.querySelector('[role="dialog"]')) return;
      const action = shortcutFor(event);
      if (!action) return;
      event.preventDefault();
      handlers[action]();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [handlers]);

  let body;
  if (state.load === "idle" || (state.load === "loading" && queue.length === 0)) {
    body = <LoadingState label="Loading the review queue" />;
  } else if (state.load === "error") {
    body = <LoadError error={new ApiError(state.loadError ?? 0, "")} onRetry={refresh} />;
  } else if (queue.length === 0) {
    body = (
      <div className="flex gap-4 rounded-xl border border-dashed bg-muted/30 px-5 py-6">
        <CheckCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div className="space-y-1">
          <p className="font-medium">Nothing waiting for review</p>
          <p className="text-sm text-muted-foreground">
            Every extraction has been accepted, rejected or auto-accepted. New results that need a person will appear here.
          </p>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
        <div className="max-h-64 overflow-y-auto pr-1 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-11rem)]">
          <QueueList
            queue={queue}
            fields={fields}
            activeId={activeId}
            pending={state.pending}
            onSelect={setSelected}
          />
        </div>
        {result ? (
          <ReviewDetail
            result={result}
            field={fields.get(result.field)}
            notice={notices[result.id] ?? null}
          >
            <DecisionBar
              note={notes[result.id] ?? ""}
              onNoteChange={(value) => setNotes((all) => ({ ...all, [result.id]: value }))}
              acceptBlocked={acceptBlockedReason(result)}
              saving={saving}
              onDecide={(d) => void decide(d)}
              noteRef={noteRef}
            />
          </ReviewDetail>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <ScreenHeader
          title="Review queue"
          description={
            state.load === "ready"
              ? `${count} ${count === 1 ? "result" : "results"} waiting. Failed runs first, then the most low-confidence items.`
              : "Results the model was not sure about."
          }
        >
          <Shortcuts />
        </ScreenHeader>
        {body}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  );
}
