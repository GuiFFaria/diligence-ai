"use client";

import { UploadCloud } from "lucide-react";
import { useCallback, useId, useRef, useState, type DragEvent, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { ACCEPT_ATTRIBUTE, MAX_UPLOAD_MB } from "@/lib/documents/validate";
import { cn } from "@/lib/utils";

interface DropzoneProps {
  onFiles: (files: File[]) => void;
  /** Larger and more inviting while the data room is empty. */
  prominent?: boolean;
  /** The hidden input, shared so other buttons (retry with a lost file) can open the same picker. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/**
 * Drag-and-drop area plus a real button and file input, so the picker works without a mouse.
 * Validation lives in the caller: this only hands over what was dropped or chosen.
 */
export function Dropzone({ onFiles, prominent, inputRef }: DropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const hintId = useId();

  const take = useCallback(
    (list: FileList | null) => {
      const files = list ? Array.from(list) : [];
      if (files.length > 0) onFiles(files);
    },
    [onFiles],
  );

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    take(event.dataTransfer.files);
  };

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current += 1;
        setDragging(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setDragging(false);
      }}
      onDrop={onDrop}
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 text-center transition-[background-color,border-color,box-shadow] duration-200",
        prominent ? "py-14" : "py-6 sm:flex-row sm:justify-start sm:gap-4 sm:text-left",
        dragging
          ? "border-cite bg-cite-soft/60 ring-4 ring-cite/15"
          : "border-border-strong/70 bg-muted/20 hover:bg-muted/40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid shrink-0 place-items-center rounded-full bg-background text-muted-foreground shadow-sm ring-1 ring-border transition-transform duration-200",
          prominent ? "size-12" : "size-10",
          dragging && "scale-110 text-cite",
        )}
      >
        <UploadCloud className={prominent ? "size-6" : "size-5"} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium">
          {dragging ? "Drop to upload" : prominent ? "Add your first documents" : "Drag files here"}
        </p>
        <p id={hintId} className="text-sm text-muted-foreground">
          {prominent
            ? "Drop PDF or HTML files here, or choose them from your computer. Each one is indexed so you can ask questions and extract fields."
            : "or choose them from your computer."}{" "}
          <span className="whitespace-nowrap">PDF, HTM or HTML, up to {MAX_UPLOAD_MB} MB each.</span>
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = ""; // picking the same file again must fire a change
        }}
      />
      <Button type="button" aria-describedby={hintId} onClick={() => inputRef.current?.click()}>
        Choose files
      </Button>
    </div>
  );
}
