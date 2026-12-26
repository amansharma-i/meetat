"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SecurityEvent } from "@/lib/security/defense";

export function SecurityMonitor() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [forbidden, setForbidden] = useState(false);
  const [resolved, setResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/security/events");
      if (res.status === 401 || res.status === 403) {
        setForbidden(true);
        setResolved(true);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setForbidden(false);
        setResolved(true);
        setError(data.error || "Could not load security events.");
        return;
      }
      const data = await res.json().catch(() => ({}));
      setForbidden(false);
      setEvents(Array.isArray(data.events) ? data.events : []);
      setResolved(true);
    } catch {
      setError("Network error while loading security events.");
      setResolved(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Only admins receive security events; hide until we know the caller is one.
  if (forbidden || !resolved) return null;

  return (
    <section className="rounded-[16px] glass-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-[16px] font-medium text-studio-text">
              Security event log
            </h2>
            <p className="mt-0.5 text-[13.5px] text-studio-secondary">
              Rate-limit and request-probe events are logged here for admin review. Visitors are never automatically IP-banned.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} strokeWidth={1.6} />
          Refresh
        </button>
      </div>

      <div>
        <h3 className="text-[13px] font-medium text-studio-secondary">
          Recent security events ({events.length})
        </h3>
        {error ? (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {error}
          </p>
        ) : events.length === 0 ? (
          <p className="mt-2 text-[13px] text-studio-muted">No security events recorded yet.</p>
        ) : (
          <div className="mt-2 max-h-[300px] divide-y divide-hairline overflow-y-auto rounded-[10px] bg-studio-deep/65 studio-scroll shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]">
            {events.slice(0, 30).map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[12px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "rounded-[5px] px-1.5 py-0.5 font-mono text-[10px] uppercase",
                      ev.severity === "critical"
                        ? "bg-danger-soft text-danger"
                        : ev.severity === "high"
                        ? "bg-amber/15 text-amber"
                        : "bg-studio-raised text-studio-secondary"
                    )}
                  >
                    {ev.severity}
                  </span>
                  <span className="font-mono text-studio-text">{ev.ip}</span>
                  <span className="truncate text-studio-muted">{ev.detail}</span>
                </div>
                <span className="font-mono text-[11px] text-studio-muted">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
