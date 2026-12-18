"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Loader } from "@/components/motion/loader";
import { Button } from "@/components/ui/button";
import type { DocumentInfo } from "@/lib/api/extraction-types";
import type { DeleteResult } from "./use-data-room";

interface DeleteDialogProps {
  document: DocumentInfo | null;
  onClose: () => void;
  onConfirm: (document: DocumentInfo) => Promise<DeleteResult>;
}

/** Focus is trapped and returned by the primitive; Escape and the backdrop close it. */
export function DeleteDialog({ document, onClose, onConfirm }: DeleteDialogProps) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ id: number; message: string } | null>(null);
  const shownFailure = document && failure?.id === document.id ? failure.message : null;

  const confirm = async () => {
    if (!document || busy) return;
    setBusy(true);
    setFailure(null);
    const result = await onConfirm(document);
    setBusy(false);
    if (result.ok) onClose();
    else setFailure({ id: document.id, message: result.message ?? "The document could not be deleted." });
  };

  return (
    <AlertDialog.Root
      open={document !== null}
      onOpenChange={(open) => {
        if (!open && !busy) {
          setFailure(null);
          onClose();
        }
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <AlertDialog.Viewport className="fixed inset-0 z-50 grid place-items-center p-4">
          <AlertDialog.Popup className="w-full max-w-md rounded-2xl border bg-popover p-6 text-popover-foreground shadow-xl outline-none transition-[opacity,transform] duration-200 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <div className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
                <TriangleAlert aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 space-y-3">
                <AlertDialog.Title className="text-base font-semibold">
                  Delete {document ? <span className="break-words">{document.name}</span> : "document"}?
                </AlertDialog.Title>
                <AlertDialog.Description render={<div />} className="space-y-3 text-sm text-muted-foreground">
                  <p>This permanently removes:</p>
                  <ul className="list-disc space-y-1 pl-5">
                    <li>the document and its indexed passages{document?.chunks ? ` (${document.chunks})` : ""}</li>
                    <li>every extraction and review decision for it</li>
                    <li>the stored file, if it was uploaded here</li>
                  </ul>
                  <p className="font-medium text-foreground">This cannot be undone.</p>
                </AlertDialog.Description>
                {shownFailure ? (
                  <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {shownFailure}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <AlertDialog.Close render={<Button variant="outline" disabled={busy} />}>Cancel</AlertDialog.Close>
              <Button variant="destructive" onClick={() => void confirm()} disabled={busy}>
                {busy ? <Loader variant="ascii-braille" size={14} label="Deleting" /> : null}
                {busy ? "Deleting" : shownFailure ? "Try again" : "Delete document"}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
