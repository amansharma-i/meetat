"use client";

import { useMemo, useState } from "react";
import { Check, Search, Sparkles } from "lucide-react";
import {
  CHANGELOG_ENTRIES,
  type ChangelogCategory,
} from "@/lib/changelog";
import { cn } from "@/lib/utils";
import { studioSound } from "@/lib/sounds";

const CATEGORIES: Array<ChangelogCategory | "All"> = [
  "All",
  "Feature",
  "Improvement",
  "UI/UX",
  "Security",
  "API",
  "Fix",
];

const CATEGORY_STYLE: Record<ChangelogCategory, string> = {
  Feature: "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]",
  Improvement: "bg-studio-raised text-studio-text shadow-[inset_0_0_0_1px_var(--line-strong)]",
  "UI/UX": "bg-signal-dim/70 text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]",
  Security: "bg-amber/15 text-amber shadow-[inset_0_0_0_1px_rgba(245,185,66,0.35)]",
  API: "bg-studio-raised text-studio-text shadow-[inset_0_0_0_1px_var(--line-strong)]",
  Fix: "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]",
};

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function WhatsNewClient() {
  const [category, setCategory] = useState<ChangelogCategory | "All">("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHANGELOG_ENTRIES.filter((entry) => {
      if (category !== "All" && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.version.toLowerCase().includes(q) ||
        entry.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { All: CHANGELOG_ENTRIES.length };
    for (const entry of CHANGELOG_ENTRIES) {
      map[entry.category] = (map[entry.category] ?? 0) + 1;
    }
    return map;
  }, []);

  return (
    <div className="space-y-8">
      {/* Filters */}
      <div className="flex flex-col gap-4 rounded-[18px] glass-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-[380px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search updates, versions, features..."
              aria-label="Search changelog"
              className="h-10 w-full rounded-[10px] bg-studio-deep/80 pl-9 pr-3 text-[13.5px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
            />
          </div>
          <p className="font-mono text-[12px] text-studio-muted">
            Showing {filtered.length} of {CHANGELOG_ENTRIES.length} releases
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  studioSound.play("click");
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                    : "glass-control text-studio-secondary hover:text-studio-text"
                )}
              >
                <span>{cat}</span>
                <span className="font-mono text-[10.5px] opacity-75">
                  {counts[cat] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Vertical Timeline */}
      {filtered.length === 0 ? (
        <div className="rounded-[18px] glass-tile p-12 text-center text-[14px] text-studio-muted">
          No updates match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-hairline sm:before:left-[140px]">
          {filtered.map((entry, idx) => {
            const isLatest =
              idx === 0 && category === "All" && !query.trim();
            return (
              <li
                key={entry.id}
                className="relative grid gap-3 pl-8 sm:grid-cols-[120px_1fr] sm:gap-8 sm:pl-0"
              >
                {/* Date + Version column */}
                <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-1 sm:pt-5 sm:text-right">
                  <span className="font-mono text-[12px] font-medium text-studio-text">
                    {entry.version}
                  </span>
                  <time
                    dateTime={entry.date}
                    className="font-mono text-[11px] text-studio-muted"
                  >
                    {formatDate(entry.date)}
                  </time>
                </div>

                {/* Timeline node */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute left-[6px] top-[6px] h-[11px] w-[11px] rounded-full sm:left-[135px] sm:top-[24px]",
                    isLatest
                      ? "bg-signal shadow-[0_0_0_4px_rgba(45,212,191,0.18),0_0_16px_rgba(45,212,191,0.7)]"
                      : "bg-studio-raised shadow-[0_0_0_1px_var(--line-strong)]"
                  )}
                />

                {/* Card */}
                <article
                  className={cn(
                    "rounded-[18px] p-5 sm:p-6 space-y-3.5 transition-shadow",
                    isLatest
                      ? "glass-panel-strong shadow-[0_0_0_1px_var(--accent-signal-border),0_18px_40px_-20px_rgba(45,212,191,0.28)]"
                      : "glass-tile"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {isLatest && (
                      <span className="inline-flex items-center gap-1 rounded-[6px] bg-signal px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-studio-deep">
                        <Sparkles className="h-3 w-3" strokeWidth={2.2} />
                        Latest
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-[6px] px-2 py-0.5 font-mono text-[10.5px] font-medium",
                        CATEGORY_STYLE[entry.category]
                      )}
                    >
                      {entry.category}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-[18px] font-medium tracking-[-0.015em] text-studio-text sm:text-[19px]">
                      {entry.title}
                    </h2>
                    <p className="mt-1.5 text-[14px] leading-[1.65] text-studio-secondary">
                      {entry.summary}
                    </p>
                  </div>

                  {entry.highlights.length > 0 && (
                    <ul className="space-y-2 border-t border-hairline pt-3.5 text-[13.5px] leading-[1.55] text-studio-secondary">
                      {entry.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check
                            className="mt-1 h-3.5 w-3.5 shrink-0 text-signal"
                            strokeWidth={2.2}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
