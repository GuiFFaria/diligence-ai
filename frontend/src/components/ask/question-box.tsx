"use client";

import { ArrowUp } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { QUESTION_MAX, QUESTION_MIN } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface QuestionBoxProps {
  busy: boolean;
  onSubmit: (question: string) => void;
}

export function QuestionBox({ busy, onSubmit }: QuestionBoxProps) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();

  const length = value.trim().length;
  const tooLong = value.length > QUESTION_MAX;
  const valid = length >= QUESTION_MIN && !tooLong;
  const canSend = valid && !busy;

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  };

  const send = () => {
    if (!canSend) return;
    onSubmit(value.trim());
    setValue("");
    requestAnimationFrame(resize);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="mx-auto w-full max-w-none"
    >
      <div
        className={cn(
          "flex items-end gap-2 rounded-2xl border bg-card p-2 pl-4 shadow-sm transition-shadow",
          "focus-within:border-cite/50 focus-within:ring-3 focus-within:ring-cite/15",
          tooLong && "border-destructive/50 focus-within:border-destructive/60 focus-within:ring-destructive/15",
        )}
      >
        <textarea
          ref={ref}
          id="question-input"
          value={value}
          rows={1}
          onChange={(e) => {
            setValue(e.target.value);
            resize();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          aria-label="Your question"
          aria-describedby={hintId}
          aria-invalid={tooLong || undefined}
          placeholder="Ask about the documents in the data room…"
          className="max-h-[200px] min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.95rem] leading-6 outline-none placeholder:text-muted-foreground"
        />
        <Button
          type="submit"
          size="icon-lg"
          disabled={!canSend}
          aria-label="Send question"
          className="rounded-xl"
        >
          <ArrowUp />
        </Button>
      </div>
      <p
        id={hintId}
        className="mt-2 flex justify-between px-2 text-xs text-muted-foreground"
      >
        <span>Enter to send · Shift+Enter for a new line</span>
        <span
          className={cn("tabular-nums", tooLong && "text-destructive")}
          aria-live={tooLong ? "polite" : "off"}
        >
          {tooLong
            ? `${value.length - QUESTION_MAX} over the ${QUESTION_MAX} limit`
            : value.length > 0 && length < QUESTION_MIN
              ? `At least ${QUESTION_MIN} characters`
              : `${value.length}/${QUESTION_MAX}`}
        </span>
      </p>
    </form>
  );
}
