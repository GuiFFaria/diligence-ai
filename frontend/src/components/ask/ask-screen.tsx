"use client";

import { AnimatePresence } from "motion/react";
import { useCallback, useMemo, useRef, useState } from "react";
import type { Citation } from "@/lib/api/types";
import { ConflictCard } from "./conflict-card";
import { CitationMeta } from "./citation-meta";
import { EmptyState } from "./empty-state";
import { PageHeader } from "./page-header";
import { QuestionBox } from "./question-box";
import { SourcePanel } from "./source-panel";
import { Tabs, panelId, tabId } from "./tabs";
import { TurnView } from "./turn-view";
import { useAsk } from "./use-ask";
import { useMediaQuery } from "./use-media-query";

const PREFIX = "ask";
type Tab = "conversation" | "sources" | "conflicts";

interface Active {
  turnId: string;
  index: number;
}

export function AskScreen() {
  const { turns, ask, retry, busy } = useAsk();
  const [tab, setTab] = useState<Tab>("conversation");
  /** Wide layout: the source expanded in the rail. */
  const [active, setActive] = useState<Active | null>(null);
  /** Narrower layouts, and the Sources / Conflicts tabs: the drawer. */
  const [drawer, setDrawer] = useState<Citation | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const wide = useMediaQuery("(min-width: 1280px)");

  const openCitation = useCallback(
    (turnId: string, citation: Citation, el: HTMLElement, forceDrawer = false) => {
      if (wide && !forceDrawer) {
        setActive((cur) =>
          cur?.turnId === turnId && cur.index === citation.index
            ? null
            : { turnId, index: citation.index },
        );
        return;
      }
      if (!trigger.current || !trigger.current.isConnected) trigger.current = el;
      setActive({ turnId, index: citation.index });
      setDrawer(citation);
    },
    [wide],
  );

  const closeDrawer = useCallback(() => {
    setDrawer(null);
    trigger.current?.focus();
    trigger.current = null;
  }, []);

  // Everything cited or disputed across the conversation, for the other tabs.
  const allSources = useMemo(() => {
    const seen = new Map<string, { citation: Citation; turnId: string; q: number[] }>();
    turns.forEach((t, i) => {
      t.response?.citations.forEach((c) => {
        const key = `${c.document}|${c.section}|${c.page}`;
        const hit = seen.get(key);
        if (hit) hit.q.push(i + 1);
        else seen.set(key, { citation: c, turnId: t.id, q: [i + 1] });
      });
    });
    return [...seen.values()];
  }, [turns]);

  const allConflicts = useMemo(
    () =>
      turns.flatMap((t, i) =>
        (t.response?.conflicts ?? []).map((conflict) => ({ conflict, turnId: t.id, q: i + 1 })),
      ),
    [turns],
  );

  const tabs = [
    { id: "conversation", label: "Conversation", count: turns.length },
    { id: "sources", label: "Sources", count: allSources.length },
    { id: "conflicts", label: "Conflicts", count: allConflicts.length },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          <PageHeader turns={turns} />
          <Tabs
            tabs={tabs}
            value={tab}
            onChange={(id) => setTab(id as Tab)}
            idPrefix={PREFIX}
          />

          <div
            role="tabpanel"
            id={panelId(PREFIX, tab)}
            aria-labelledby={tabId(PREFIX, tab)}
            tabIndex={0}
            className="pt-8 outline-none focus-visible:ring-2 focus-visible:ring-cite/40"
          >
            {tab === "conversation" ? (
              turns.length === 0 ? (
                <EmptyState onPick={ask} />
              ) : (
                <div className="space-y-12 pb-16">
                  {turns.map((turn, i) => (
                    <TurnView
                      key={turn.id}
                      turn={turn}
                      number={i + 1}
                      activeIndex={active?.turnId === turn.id ? active.index : undefined}
                      expandActive={wide}
                      onOpenCitation={openCitation}
                      onRetry={retry}
                    />
                  ))}
                </div>
              )
            ) : null}

            {tab === "sources" ? (
              allSources.length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">
                  No sources yet. Passages cited in answers collect here.
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {allSources.map(({ citation, turnId, q }) => (
                    <li key={`${citation.document}|${citation.section}|${citation.page}`}>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={(e) => openCitation(turnId, citation, e.currentTarget, true)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2.5 text-left outline-none transition-colors hover:border-border-strong hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-cite"
                      >
                        <CitationMeta citation={citation} />
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {q.map((n) => `Q${n}`).join(" ")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}

            {tab === "conflicts" ? (
              allConflicts.length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">
                  No conflicts flagged in this conversation.
                </p>
              ) : (
                <div className="space-y-6">
                  {allConflicts.map(({ conflict, turnId, q }) => (
                    <div key={`${turnId}-${conflict.fact}`}>
                      <p className="mb-2 font-mono text-[11px] text-muted-foreground">Q{q}</p>
                      <ConflictCard
                        conflict={conflict}
                        onOpen={(c, el) => openCitation(turnId, c, el, true)}
                      />
                    </div>
                  ))}
                </div>
              )
            ) : null}
          </div>
        </div>
      </div>

      {tab === "conversation" ? (
        <div className="shrink-0 px-4 pb-4 pt-3 sm:px-6">
          <div className="mx-auto w-full max-w-6xl">
            <div className="xl:mr-[calc(21rem+2rem)]">
              <QuestionBox busy={busy} onSubmit={ask} />
            </div>
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {drawer ? <SourcePanel key="panel" citation={drawer} onClose={closeDrawer} /> : null}
      </AnimatePresence>
    </div>
  );
}
