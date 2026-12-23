"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import { Ban, RefreshCw, ShieldAlert, Unlock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BanRecord, SecurityEvent } from "@/lib/security/defense";

export function SecurityMonitor() {
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [forbidden, setForbidden] = useState(false);
  const [ipInput, setIpInput] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/security/events");
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (res.ok) {
        setForbidden(false);
        const data = await res.json();
        setBans(data.bans || []);
        setEvents(data.events || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleBan = async (e: FormEvent) => {
    e.preventDefault();
    if (!ipInput.trim()) return;
    await fetch("/api/security/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ban", ip: ipInput.trim(), reason }),
    });
    setIpInput("");
    setReason("");
    load();
  };

  const handleUnban = async (ip: string) => {
    await fetch("/api/security/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unban", ip }),
    });
    load();
  };

  return (
    <section className="rounded-[16px] glass-panel p-6 space-y-5">
      {forbidden && (
        <div className="rounded-[10px] bg-studio-deep/75 p-4 text-[13.5px] text-studio-secondary shadow-[inset_0_0_0_1px_rgba(237,241,247,0.08)]">
          Admin role required to inspect firewall logs or manage IP bans. Set{" "}
          <code className="font-mono text-signal">ADMIN_EMAIL</code> in{" "}
          <code className="font-mono">.env.local</code> to grant access.
        </div>
      )}
      {!forbidden && (
      <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-[16px] font-medium text-studio-text">
              Intrusion firewall &amp; banned IPs
            </h2>
            <p className="mt-0.5 text-[13.5px] text-studio-secondary">
              SQLi, XSS, path traversal, scanner probes, and repeated brute-force attempts trigger automatic permanent bans.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] cursor-pointer"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} strokeWidth={1.6} />
          Refresh
        </button>
      </div>

      <form onSubmit={handleBan} className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
        <input
          type="text"
          value={ipInput}
          onChange={(e) => setIpInput(e.target.value)}
          placeholder="IP address to ban"
          className="h-10 rounded-[9px] bg-studio-deep/80 px-3 font-mono text-[13px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)]"
        />
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason (optional)"
          className="h-10 rounded-[9px] bg-studio-deep/80 px-3 text-[13px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)]"
        />
        <button
          type="submit"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[9px] bg-danger px-4 text-[13px] font-medium text-white hover:bg-[#d53c41] cursor-pointer"
        >
          <Ban className="h-3.5 w-3.5" strokeWidth={1.8} />
          Ban IP
        </button>
      </form>

      <div>
        <h3 className="text-[13px] font-medium text-studio-secondary">
          Active bans ({bans.length})
        </h3>
        {bans.length === 0 ? (
          <p className="mt-2 text-[13px] text-studio-muted">No banned IPs right now.</p>
        ) : (
          <div className="mt-2 divide-y divide-hairline rounded-[10px] bg-studio-deep/65 shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]">
            {bans.map((b) => (
              <div key={b.ip} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                <div>
                  <span className="font-mono text-danger">{b.ip}</span>
                  <span className="ml-2 text-studio-muted">{b.reason}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnban(b.ip)}
                  className="glass-control inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-[11.5px] cursor-pointer"
                >
                  <Unlock className="h-3 w-3" strokeWidth={1.7} />
                  Unban
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-[13px] font-medium text-studio-secondary">
          Recent security events ({events.length})
        </h3>
        {events.length === 0 ? (
          <p className="mt-2 text-[13px] text-studio-muted">No threats recorded yet.</p>
        ) : (
          <div className="mt-2 max-h-[240px] divide-y divide-hairline overflow-y-auto rounded-[10px] bg-studio-deep/65 studio-scroll shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]">
            {events.slice(0, 25).map((ev) => (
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
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      </>
      )}
    </section>
  );
}
