"use client";

import { FileCode2, FileSearch, FileText, RotateCw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { DocumentStatusBadge, UploadBadge } from "@/components/shared/document-status";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DocumentInfo } from "@/lib/api/extraction-types";
import { extensionOf, formatBytes } from "@/lib/documents/validate";
import type { UploadItem } from "@/lib/documents/room";
import { cn } from "@/lib/utils";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatWhen(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? dateTime.format(t) : "";
}

const CELL = "px-4 py-3 align-top";

function KindIcon({ kind }: { kind: string }) {
  const Icon = kind === "pdf" ? FileText : FileCode2;
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
      <Icon className="size-4" />
    </span>
  );
}

function NameCell({ kind, name, meta, message, tone }: {
  kind: string;
  name: string;
  meta?: string;
  message?: string | null;
  tone?: "error" | "note";
}) {
  return (
    <td className={cn(CELL, "w-full min-w-52")}>
      <div className="flex items-start gap-3">
        <KindIcon kind={kind} />
        <div className="min-w-0 space-y-0.5">
          <p className="break-words font-medium">
            {name}
          </p>
          <p className="font-mono text-[11px] uppercase text-muted-foreground">
            {kind}
            {meta ? ` · ${meta}` : ""}
          </p>
          {message ? (
            <p className={cn("pt-1 text-sm", tone === "error" ? "text-destructive" : "text-muted-foreground")}>
              {message}
            </p>
          ) : null}
        </div>
      </div>
    </td>
  );
}

function Actions({ children }: { children: React.ReactNode }) {
  return (
    <td className={cn(CELL, "whitespace-nowrap text-right")}>
      <div className="flex items-center justify-end gap-1.5">{children}</div>
    </td>
  );
}

export function UploadRow({ item, onRetry, onDismiss }: {
  item: UploadItem;
  onRetry: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const kind = extensionOf(item.name).slice(1) || "file";
  const uploading = item.state === "uploading";
  return (
    <tr className="border-b last:border-b-0 animate-in fade-in duration-200">
      <NameCell
        kind={kind}
        name={item.name}
        meta={formatBytes(item.size)}
        message={item.message}
        tone="error"
      />
      <td className={CELL}>
        <div className="flex min-w-36 flex-col gap-2">
          <UploadBadge state={item.state} progress={item.progress} />
          {uploading ? (
            <div
              role="progressbar"
              aria-label={`Uploading ${item.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={item.progress ?? undefined}
              className="h-1 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={cn(
                  "h-full rounded-full bg-cite transition-[width] duration-200",
                  item.progress === null && "w-1/3 animate-pulse",
                )}
                style={item.progress === null ? undefined : { width: `${item.progress}%` }}
              />
            </div>
          ) : null}
        </div>
      </td>
      <td className={cn(CELL, "hidden text-muted-foreground md:table-cell")}>–</td>
      <td className={cn(CELL, "hidden text-muted-foreground lg:table-cell")}>–</td>
      <Actions>
        {item.state === "rejected" && item.retryable ? (
          <Button variant="outline" size="sm" onClick={() => onRetry(item.id)} aria-label={`Retry uploading ${item.name}`}>
            <RotateCw /> Retry
          </Button>
        ) : null}
        {item.state === "rejected" ? (
          <Button variant="ghost" size="icon-sm" onClick={() => onDismiss(item.id)} aria-label={`Dismiss ${item.name}`} title="Dismiss">
            <X />
          </Button>
        ) : null}
      </Actions>
    </tr>
  );
}

export function DocumentRow({ document, note, onRetry, onDelete }: {
  document: DocumentInfo;
  note?: string;
  onRetry: (document: DocumentInfo) => void;
  onDelete: (document: DocumentInfo) => void;
}) {
  const { status } = document;
  return (
    <tr className="border-b last:border-b-0 animate-in fade-in duration-200">
      <NameCell
        kind={document.kind}
        name={document.name}
        message={status === "failed" ? (document.error ?? "Processing failed.") : null}
        tone="error"
      />
      <td className={CELL}>
        <DocumentStatusBadge status={status} />
        {note ? <p className="mt-2 max-w-52 text-xs text-muted-foreground">{note}</p> : null}
      </td>
      <td className={cn(CELL, "hidden font-mono text-sm tabular-nums md:table-cell")}>
        {status === "ready" ? (
          document.chunks.toLocaleString()
        ) : (
          <span className="text-muted-foreground" aria-label="not available">–</span>
        )}
      </td>
      <td className={cn(CELL, "hidden whitespace-nowrap text-sm text-muted-foreground lg:table-cell")}>
        {formatWhen(document.ingested_at)}
      </td>
      <Actions>
        {status === "ready" ? (
          <Link
            href={`/extraction?document=${encodeURIComponent(document.name)}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            aria-label={`Go to extraction for ${document.name}`}
          >
            <FileSearch /> Extraction
          </Link>
        ) : null}
        {status === "failed" ? (
          <Button variant="outline" size="sm" onClick={() => onRetry(document)} aria-label={`Retry ${document.name}`}>
            <RotateCw /> Retry
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-destructive"
          onClick={() => onDelete(document)}
          aria-label={`Delete ${document.name}`}
          title="Delete"
        >
          <Trash2 />
        </Button>
      </Actions>
    </tr>
  );
}
