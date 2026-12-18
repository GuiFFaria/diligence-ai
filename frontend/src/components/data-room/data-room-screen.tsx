"use client";

import { WifiOff } from "lucide-react";
import { useState } from "react";
import { LoadError, LoadingState } from "@/components/shared/load-states";
import { ScreenHeader } from "@/components/shared/screen-header";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import type { DocumentInfo } from "@/lib/api/extraction-types";
import { DeleteDialog } from "./delete-dialog";
import { DocumentRow, UploadRow } from "./document-row";
import { Dropzone } from "./dropzone";
import { useDataRoom } from "./use-data-room";

function summary(documents: readonly DocumentInfo[]): string {
  const count = (s: DocumentInfo["status"]) => documents.filter((d) => d.status === s).length;
  const parts = [`${count("ready")} ready`];
  if (count("processing")) parts.push(`${count("processing")} processing`);
  if (count("failed")) parts.push(`${count("failed")} failed`);
  return parts.join(" · ");
}

export function DataRoomScreen() {
  const room = useDataRoom();
  const { state, documents } = room;
  const [deleting, setDeleting] = useState<DocumentInfo | null>(null);
  const empty = documents.length === 0 && state.uploads.length === 0;

  let body;
  if (state.load === "loading") {
    body = <LoadingState label="Loading the data room" />;
  } else if (state.load === "error") {
    body = <LoadError error={new ApiError(state.loadStatus, "")} onRetry={room.reload} />;
  } else {
    body = (
      <div className="space-y-5">
        {room.connection !== "ok" ? (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
            <WifiOff aria-hidden className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <p className="min-w-0 flex-1">
              {room.connection === "retrying"
                ? "Having trouble reaching the server. Still trying…"
                : "Lost contact with the server, so processing status may be out of date."}
            </p>
            {room.connection === "lost" ? (
              <Button variant="outline" size="sm" onClick={room.reload}>
                Refresh
              </Button>
            ) : null}
          </div>
        ) : null}

        <Dropzone onFiles={room.addFiles} inputRef={room.pickerRef} prominent={empty} />

        {!empty ? (
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <caption className="sr-only">Documents in the data room</caption>
              <thead>
                <tr className="border-b bg-muted/30 text-left text-xs font-medium text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">Document</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Passages</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium lg:table-cell">Added</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {state.uploads.map((item) => (
                  <UploadRow key={item.id} item={item} onRetry={room.retryUpload} onDismiss={room.dismissUpload} />
                ))}
                {documents.map((doc) => (
                  <DocumentRow
                    key={doc.id}
                    document={doc}
                    note={room.notes[doc.id]}
                    onRetry={room.retryDocument}
                    onDelete={setDeleting}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <ScreenHeader
          title="Data room"
          description="Upload filings and contracts, follow them while they are indexed, and remove what you no longer need."
        >
          {state.load === "ready" && documents.length > 0 ? (
            <p className="font-mono text-xs text-muted-foreground">{summary(documents)}</p>
          ) : null}
        </ScreenHeader>
        {body}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {room.announcement}
      </p>
      <DeleteDialog document={deleting} onClose={() => setDeleting(null)} onConfirm={room.remove} />
    </div>
  );
}
