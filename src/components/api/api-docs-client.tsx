"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  Copy,
  Gauge,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  API_CATEGORIES,
  API_ENDPOINTS,
  GLOBAL_RATE_LIMIT,
  type ApiAuthLevel,
  type ApiCategory,
  type ApiEndpointDoc,
  type HttpMethod,
} from "@/lib/api-catalog";
import { cn } from "@/lib/utils";
import { studioSound } from "@/lib/sounds";

const METHOD_STYLE: Record<HttpMethod, string> = {
  GET: "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]",
  POST: "bg-studio-raised text-studio-text shadow-[inset_0_0_0_1px_var(--line-strong)]",
  PATCH: "bg-amber/15 text-amber shadow-[inset_0_0_0_1px_rgba(245,185,66,0.35)]",
  DELETE: "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]",
};

const AUTH_STYLE: Record<ApiAuthLevel, string> = {
  Public: "text-studio-muted",
  Session: "text-studio-secondary",
  "Host / Co-Host": "text-signal",
  "Host Only": "text-amber",
  Admin: "text-danger",
  "Webhook Sig": "text-signal",
};

type LiveProbe = {
  status: number;
  latencyMs: number;
  limit: string | null;
  remaining: string | null;
  reset: string | null;
  retryAfter: string | null;
  body: string;
};

function buildCurl(endpoint: ApiEndpointDoc): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const url = `${origin}${endpoint.path}`;
  if (endpoint.method === "GET") {
    return `curl -i "${url}"`;
  }
  const hasBody = Boolean(endpoint.requestExample);
  const bodyPart = hasBody
    ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${endpoint.requestExample!.replace(/\s+/g, " ").trim()}'`
    : "";
  return `curl -i -X ${endpoint.method} "${url}"${bodyPart}`;
}

export function ApiDocsClient() {
  const [category, setCategory] = useState<ApiCategory | "All">("All");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>("health-get");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const [healthProbe, setHealthProbe] = useState<LiveProbe | null>(null);
  const [endpointProbes, setEndpointProbes] = useState<Record<string, LiveProbe>>({});
  const [tryingId, setTryingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return API_ENDPOINTS.filter((ep) => {
      if (category !== "All" && ep.category !== category) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.category.toLowerCase().includes(q) ||
        ep.auth.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const runProbe = async (urlPath: string): Promise<LiveProbe> => {
    const started = performance.now();
    const res = await fetch(urlPath, { cache: "no-store" });
    const latencyMs = Math.round(performance.now() - started);
    let body = "";
    try {
      const json = await res.json();
      body = JSON.stringify(json, null, 2);
    } catch {
      body = await res.text();
    }
    return {
      status: res.status,
      latencyMs,
      limit: res.headers.get("x-ratelimit-limit"),
      remaining: res.headers.get("x-ratelimit-remaining"),
      reset: res.headers.get("x-ratelimit-reset"),
      retryAfter: res.headers.get("retry-after"),
      body,
    };
  };

  const checkHealth = async (deep = false) => {
    setHealthBusy(true);
    try {
      const result = await runProbe(deep ? "/api/health?deep=1" : "/api/health");
      setHealthProbe(result);
      studioSound.play("click");
    } catch {
      setHealthProbe({
        status: 0,
        latencyMs: 0,
        limit: null,
        remaining: null,
        reset: null,
        retryAfter: null,
        body: "Network error contacting /api/health.",
      });
    } finally {
      setHealthBusy(false);
    }
  };

  const tryEndpoint = async (ep: ApiEndpointDoc) => {
    if (!ep.tryable || ep.method !== "GET") return;
    setTryingId(ep.id);
    try {
      const result = await runProbe(ep.path);
      setEndpointProbes((prev) => ({ ...prev, [ep.id]: result }));
      studioSound.play("click");
    } catch {
      setEndpointProbes((prev) => ({
        ...prev,
        [ep.id]: {
          status: 0,
          latencyMs: 0,
          limit: null,
          remaining: null,
          reset: null,
          retryAfter: null,
          body: "Request failed.",
        },
      }));
    } finally {
      setTryingId(null);
    }
  };

  const copyCurl = async (ep: ApiEndpointDoc) => {
    try {
      await navigator.clipboard.writeText(buildCurl(ep));
      setCopiedId(ep.id);
      studioSound.play("click");
      window.setTimeout(() => setCopiedId((cur) => (cur === ep.id ? null : cur)), 1600);
    } catch {
      // Clipboard unavailable.
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { All: API_ENDPOINTS.length };
    for (const ep of API_ENDPOINTS) {
      map[ep.category] = (map[ep.category] ?? 0) + 1;
    }
    return map;
  }, []);

  return (
    <div className="space-y-8">
      {/* Live Health + Rate Limit Inspector */}
      <section className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-[18px] glass-panel-strong p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-signal-dim text-signal">
                <Activity className="h-5 w-5" strokeWidth={1.7} />
              </div>
              <div>
                <h2 className="text-[17px] font-medium text-studio-text">
                  Live API &amp; Rate-Limit Probe
                </h2>
                <p className="mt-0.5 text-[13.5px] text-studio-secondary">
                  Ping <code className="font-mono text-studio-text">/api/health</code> to inspect live status and rate-limit headers.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={healthBusy}
                onClick={() => void checkHealth(false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-studio-text px-3.5 text-[12.5px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", healthBusy && "animate-spin")} />
                Ping /api/health
              </button>
              <button
                type="button"
                disabled={healthBusy}
                onClick={() => void checkHealth(true)}
                className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
              >
                Deep check
              </button>
            </div>
          </div>

          {healthProbe ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-[10px] bg-studio-deep/75 p-3 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  <p className="font-mono text-[10.5px] text-studio-muted">HTTP</p>
                  <p
                    className={cn(
                      "mt-1 font-mono text-[16px] font-medium tabular-nums",
                      healthProbe.status >= 200 && healthProbe.status < 300
                        ? "text-signal"
                        : "text-danger"
                    )}
                  >
                    {healthProbe.status || "ERR"} · {healthProbe.latencyMs}ms
                  </p>
                </div>
                <div className="rounded-[10px] bg-studio-deep/75 p-3 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  <p className="font-mono text-[10.5px] text-studio-muted">Limit</p>
                  <p className="mt-1 font-mono text-[16px] font-medium tabular-nums text-studio-text">
                    {healthProbe.limit ?? "—"}
                  </p>
                </div>
                <div className="rounded-[10px] bg-studio-deep/75 p-3 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  <p className="font-mono text-[10.5px] text-studio-muted">Remaining</p>
                  <p className="mt-1 font-mono text-[16px] font-medium tabular-nums text-signal">
                    {healthProbe.remaining ?? "—"}
                  </p>
                </div>
                <div className="rounded-[10px] bg-studio-deep/75 p-3 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  <p className="font-mono text-[10.5px] text-studio-muted">Reset (epoch)</p>
                  <p className="mt-1 truncate font-mono text-[13px] font-medium tabular-nums text-studio-secondary">
                    {healthProbe.reset ?? "—"}
                  </p>
                </div>
              </div>
              <pre className="max-h-[200px] overflow-auto rounded-[11px] bg-studio-deep/85 p-3.5 font-mono text-[12px] leading-[1.6] text-studio-secondary studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                <code>{healthProbe.body}</code>
              </pre>
            </div>
          ) : (
            <div className="rounded-[11px] bg-studio-deep/55 px-4 py-3 text-[13px] text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)]">
              Click <span className="text-studio-text">Ping /api/health</span> to test live response headers and watch <code className="font-mono text-signal">X-RateLimit-Remaining</code> count down in real time.
            </div>
          )}
        </div>

        {/* Rate Limiting Specification */}
        <div className="rounded-[18px] glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-studio-raised text-signal">
              <Gauge className="h-5 w-5" strokeWidth={1.7} />
            </div>
            <div>
              <h2 className="text-[17px] font-medium text-studio-text">
                Rate-Limiting Policy
              </h2>
              <p className="mt-0.5 text-[13.5px] text-studio-secondary">
                Two-layer sliding-window protection on every API endpoint.
              </p>
            </div>
          </div>

          <ul className="space-y-2.5 text-[13px] leading-[1.55] text-studio-secondary">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-signal" strokeWidth={1.7} />
              <span>
                <strong className="text-studio-text">Edge burst shield:</strong>{" "}
                {GLOBAL_RATE_LIMIT.limit} req / {GLOBAL_RATE_LIMIT.windowLabel}{" "}
                {GLOBAL_RATE_LIMIT.scope}.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-signal" strokeWidth={1.7} />
              <span>
                <strong className="text-studio-text">Route &amp; account throttles:</strong>{" "}
                Sensitive auth, OTP, 2FA, passkey, and AI routes enforce stricter per-IP and per-account sliding windows.
              </span>
            </li>
          </ul>

          <div className="rounded-[11px] bg-studio-deep/75 p-3.5 font-mono text-[11.5px] leading-[1.7] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]">
            <p className="text-studio-muted">Response headers on /api/*</p>
            <p>
              <span className="text-signal">X-RateLimit-Limit:</span> 120
            </p>
            <p>
              <span className="text-signal">X-RateLimit-Remaining:</span> 119
            </p>
            <p>
              <span className="text-signal">X-RateLimit-Reset:</span> 1798705200
            </p>
            <p>
              <span className="text-amber">Retry-After:</span> 42{" "}
              <span className="text-studio-muted">(on HTTP 429)</span>
            </p>
          </div>
          <p className="text-[11.5px] text-studio-muted">
            Note: In-memory sliding windows run per server instance. For multi-region deployments, back the limiter with Redis.
          </p>
        </div>
      </section>

      {/* Endpoint Explorer */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-[420px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search endpoints by path, method, or auth..."
              aria-label="Search API endpoints"
              className="h-10 w-full rounded-[10px] bg-studio-surface pl-9 pr-3 text-[13.5px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
            />
          </div>

          <p className="font-mono text-[12px] text-studio-muted">
            Showing {filtered.length} of {API_ENDPOINTS.length} endpoints
          </p>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {API_CATEGORIES.map((cat) => {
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
                  "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium cursor-pointer transition-colors",
                  active
                    ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                    : "glass-control text-studio-secondary hover:text-studio-text"
                )}
              >
                <span>{cat}</span>
                <span className="font-mono text-[10.5px] opacity-75">
                  {categoryCounts[cat] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Endpoints List */}
        {filtered.length === 0 ? (
          <div className="rounded-[16px] glass-tile p-10 text-center text-[14px] text-studio-muted">
            No endpoints match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((ep) => {
              const isOpen = openId === ep.id;
              const probe = endpointProbes[ep.id];
              return (
                <article
                  key={ep.id}
                  className="overflow-hidden rounded-[14px] glass-tile transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : ep.id)}
                    aria-expanded={isOpen}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-studio-raised/45 cursor-pointer sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={cn(
                          "inline-flex w-[62px] shrink-0 items-center justify-center rounded-[6px] py-1 font-mono text-[11px] font-medium",
                          METHOD_STYLE[ep.method]
                        )}
                      >
                        {ep.method}
                      </span>
                      <code className="truncate font-mono text-[13px] font-medium text-studio-text sm:text-[13.5px]">
                        {ep.path}
                      </code>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11.5px] font-mono">
                      <span className="hidden rounded-[6px] bg-studio-deep/70 px-2 py-0.5 text-studio-secondary sm:inline-block">
                        {ep.rateLimit}
                      </span>
                      <span
                        className={cn(
                          "rounded-[6px] bg-studio-deep/70 px-2 py-0.5",
                          AUTH_STYLE[ep.auth]
                        )}
                      >
                        {ep.auth}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 text-studio-muted transition-transform",
                          isOpen && "rotate-180"
                        )}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-hairline bg-studio-deep/45 px-4 py-4 space-y-3.5 sm:px-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 max-w-[700px]">
                          <p className="text-[13.5px] leading-[1.6] text-studio-secondary">
                            {ep.summary}
                          </p>
                          <p className="font-mono text-[11px] text-studio-muted sm:hidden">
                            Rate limit: {ep.rateLimit}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ep.tryable && (
                            <button
                              type="button"
                              disabled={tryingId === ep.id}
                              onClick={() => void tryEndpoint(ep)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-studio-text px-3 text-[12px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              {tryingId === ep.id ? "Running..." : "Try GET"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void copyCurl(ep)}
                            className="glass-control inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium cursor-pointer"
                          >
                            {copiedId === ep.id ? (
                              <Check className="h-3.5 w-3.5 text-signal" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedId === ep.id ? "Copied" : "Copy curl"}
                          </button>
                        </div>
                      </div>

                      {(ep.requestExample || ep.responseExample) && (
                        <div className="grid gap-3 md:grid-cols-2">
                          {ep.requestExample && (
                            <div>
                              <p className="mb-1.5 font-mono text-[11px] text-studio-muted">
                                Request body example
                              </p>
                              <pre className="overflow-x-auto rounded-[10px] bg-studio-deep/85 p-3 font-mono text-[11.5px] leading-[1.6] text-studio-secondary studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                                <code>{ep.requestExample}</code>
                              </pre>
                            </div>
                          )}
                          {ep.responseExample && (
                            <div className={!ep.requestExample ? "md:col-span-2" : undefined}>
                              <p className="mb-1.5 font-mono text-[11px] text-studio-muted">
                                Response shape
                              </p>
                              <pre className="overflow-x-auto rounded-[10px] bg-studio-deep/85 p-3 font-mono text-[11.5px] leading-[1.6] text-studio-secondary studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                                <code>{ep.responseExample}</code>
                              </pre>
                            </div>
                          )}
                        </div>
                      )}

                      {probe && (
                        <div className="rounded-[10px] bg-studio-bg/90 p-3.5 space-y-2 shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
                          <div className="flex flex-wrap items-center gap-3 font-mono text-[11.5px]">
                            <span
                              className={
                                probe.status >= 200 && probe.status < 300
                                  ? "text-signal font-medium"
                                  : "text-danger font-medium"
                              }
                            >
                              HTTP {probe.status || "ERR"}
                            </span>
                            <span className="text-studio-muted">{probe.latencyMs}ms</span>
                            {probe.limit && (
                              <span className="text-studio-secondary">
                                X-RateLimit: {probe.remaining ?? "?"}/{probe.limit}
                              </span>
                            )}
                          </div>
                          <pre className="max-h-[180px] overflow-auto font-mono text-[11.5px] leading-[1.6] text-studio-secondary studio-scroll">
                            <code>{probe.body}</code>
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
