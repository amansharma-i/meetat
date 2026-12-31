"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Gauge,
  Lock,
  Menu,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  X,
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

const METHOD_BADGE: Record<HttpMethod, string> = {
  GET: "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]",
  POST: "bg-studio-raised text-studio-text shadow-[inset_0_0_0_1px_var(--line-strong)]",
  PATCH: "bg-amber/15 text-amber shadow-[inset_0_0_0_1px_rgba(245,185,66,0.35)]",
  DELETE: "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]",
};

const METHOD_DOT: Record<HttpMethod, string> = {
  GET: "text-signal",
  POST: "text-studio-text",
  PATCH: "text-amber",
  DELETE: "text-danger",
};

const AUTH_STYLE: Record<ApiAuthLevel, string> = {
  Public: "text-studio-secondary bg-studio-deep/75",
  Session: "text-studio-text bg-studio-raised/80",
  "Host / Co-Host": "text-signal bg-signal-dim",
  "Host Only": "text-amber bg-amber/15",
  Admin: "text-danger bg-danger-soft",
  "Webhook Sig": "text-signal bg-signal-dim",
};

const HTTP_METHODS: Array<HttpMethod | "ALL"> = [
  "ALL",
  "GET",
  "POST",
  "PATCH",
  "DELETE",
];

type CodeLang = "curl" | "js" | "python";

type LiveProbe = {
  url: string;
  status: number;
  statusText: string;
  latencyMs: number;
  limit: number | null;
  remaining: number | null;
  reset: string | null;
  retryAfter: string | null;
  headers: Array<[string, string]>;
  body: string;
};

function getOrigin(): string {
  return typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:3000";
}

function buildSnippet(
  endpoint: ApiEndpointDoc,
  lang: CodeLang,
  origin: string,
  queryOverride: string
): string {
  const qs = queryOverride.trim();
  const fullPath =
    qs && endpoint.method === "GET"
      ? `${endpoint.path}${qs.startsWith("?") ? qs : `?${qs}`}`
      : endpoint.path;
  const url = `${origin}${fullPath}`;
  const compactBody = endpoint.requestExample
    ? endpoint.requestExample.replace(/\s+/g, " ").trim()
    : null;

  if (lang === "curl") {
    if (endpoint.method === "GET") {
      return `curl -i "${url}"`;
    }
    const headers = compactBody
      ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${compactBody}'`
      : "";
    return `curl -i -X ${endpoint.method} "${url}"${headers}`;
  }

  if (lang === "js") {
    if (endpoint.method === "GET") {
      return `const res = await fetch("${url}", {\n  credentials: "include",\n});\nconst data = await res.json();\nconsole.log(res.status, data);`;
    }
    const bodyBlock = compactBody
      ? `\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${endpoint.requestExample}),`
      : "";
    return `const res = await fetch("${url}", {\n  method: "${endpoint.method}",\n  credentials: "include",${bodyBlock}\n});\nconst data = await res.json();\nconsole.log(res.status, data);`;
  }

  // Python (requests)
  if (endpoint.method === "GET") {
    return `import requests\n\nres = requests.get("${url}")\nprint(res.status_code, res.json())`;
  }
  const pyBody = compactBody ? `,\n    json=${compactBody.replace(/true/g, "True").replace(/false/g, "False").replace(/null/g, "None")}` : "";
  return `import requests\n\nres = requests.${endpoint.method.toLowerCase()}(\n    "${url}"${pyBody}\n)\nprint(res.status_code, res.json())`;
}

function formatJsonPreview(raw?: string): string {
  if (!raw) return "";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function ApiDocsClient() {
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [query, setQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<HttpMethod | "ALL">("ALL");
  const [selectedId, setSelectedId] = useState<string>(
    API_ENDPOINTS[0]?.id ?? "health-get"
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [codeLang, setCodeLang] = useState<CodeLang>("curl");
  const [queryInputs, setQueryInputs] = useState<Record<string, string>>({
    "health-get": "",
  });
  const [responseTab, setResponseTab] = useState<"body" | "headers">("body");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [probes, setProbes] = useState<Record<string, LiveProbe>>({});
  const [runningId, setRunningId] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(getOrigin());
  }, []);

  // Press "/" anywhere outside inputs to focus endpoint search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return API_ENDPOINTS.filter((ep) => {
      if (methodFilter !== "ALL" && ep.method !== methodFilter) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.category.toLowerCase().includes(q) ||
        ep.auth.toLowerCase().includes(q)
      );
    });
  }, [query, methodFilter]);

  const grouped = useMemo(() => {
    const map = new Map<ApiCategory, ApiEndpointDoc[]>();
    for (const cat of API_CATEGORIES) {
      if (cat === "All") continue;
      map.set(cat, []);
    }
    for (const ep of filtered) {
      const list = map.get(ep.category) ?? [];
      list.push(ep);
      map.set(ep.category, list);
    }
    return Array.from(map.entries()).filter(([, items]) => items.length > 0);
  }, [filtered]);

  const selectedIndex = useMemo(() => {
    const idx = API_ENDPOINTS.findIndex((ep) => ep.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [selectedId]);

  const selected = API_ENDPOINTS[selectedIndex] ?? API_ENDPOINTS[0];
  const prevEndpoint = selectedIndex > 0 ? API_ENDPOINTS[selectedIndex - 1] : null;
  const nextEndpoint =
    selectedIndex < API_ENDPOINTS.length - 1
      ? API_ENDPOINTS[selectedIndex + 1]
      : null;

  const activeQuery = queryInputs[selected.id] ?? "";
  const activeProbe = probes[selected.id] ?? null;
  const snippet = useMemo(
    () => buildSnippet(selected, codeLang, origin, activeQuery),
    [selected, codeLang, origin, activeQuery]
  );

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      studioSound.play("click");
      window.setTimeout(
        () => setCopiedKey((cur) => (cur === key ? null : cur)),
        1500
      );
    } catch {
      // Clipboard unavailable.
    }
  };

  const runLiveRequest = async (ep: ApiEndpointDoc, customQuery?: string) => {
    if (!ep.tryable || ep.method !== "GET") return;
    const rawQs = (customQuery ?? queryInputs[ep.id] ?? "").trim();
    const cleanQs = rawQs ? (rawQs.startsWith("?") ? rawQs : `?${rawQs}`) : "";
    const targetPath = `${ep.path}${cleanQs}`;
    // Safety: keep requests strictly same-origin relative to /api/
    if (!targetPath.startsWith("/api/") || targetPath.includes("://")) return;

    setRunningId(ep.id);
    setResponseTab("body");
    try {
      const started = performance.now();
      const res = await fetch(targetPath, { cache: "no-store" });
      const latencyMs = Math.round(performance.now() - started);
      let body = "";
      try {
        const json = await res.json();
        body = JSON.stringify(json, null, 2);
      } catch {
        body = await res.text();
      }
      const headerEntries: Array<[string, string]> = [];
      res.headers.forEach((value, name) => {
        if (
          name.startsWith("x-ratelimit") ||
          name === "content-type" ||
          name === "retry-after" ||
          name === "cache-control"
        ) {
          headerEntries.push([name, value]);
        }
      });
      const limitNum = Number(res.headers.get("x-ratelimit-limit"));
      const remNum = Number(res.headers.get("x-ratelimit-remaining"));

      setProbes((prev) => ({
        ...prev,
        [ep.id]: {
          url: targetPath,
          status: res.status,
          statusText: res.statusText || (res.ok ? "OK" : "Error"),
          latencyMs,
          limit: Number.isFinite(limitNum) && limitNum > 0 ? limitNum : null,
          remaining: Number.isFinite(remNum) && res.headers.get("x-ratelimit-remaining") !== null ? remNum : null,
          reset: res.headers.get("x-ratelimit-reset"),
          retryAfter: res.headers.get("retry-after"),
          headers: headerEntries.sort(([a], [b]) => a.localeCompare(b)),
          body,
        },
      }));
      studioSound.play("click");
    } catch {
      setProbes((prev) => ({
        ...prev,
        [ep.id]: {
          url: targetPath,
          status: 0,
          statusText: "Network Error",
          latencyMs: 0,
          limit: null,
          remaining: null,
          reset: null,
          retryAfter: null,
          headers: [],
          body: `Could not reach ${targetPath}.`,
        },
      }));
    } finally {
      setRunningId(null);
    }
  };

  const selectEndpoint = (id: string) => {
    setSelectedId(id);
    setMobileNavOpen(false);
    studioSound.play("click");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col gap-3">
      {/* Base URL */}
      <div className="rounded-[10px] bg-studio-deep/70 p-2.5 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-studio-muted">
            Base URL
          </span>
          <button
            type="button"
            onClick={() => void copyText("base-url", `${origin}/api`)}
            className="inline-flex items-center gap-1 font-mono text-[10px] text-studio-secondary hover:text-signal cursor-pointer"
          >
            {copiedKey === "base-url" ? (
              <Check className="h-3 w-3 text-signal" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedKey === "base-url" ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-1 truncate font-mono text-[11.5px] text-studio-text">
          {origin}/api
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-studio-muted" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter endpoints..."
          aria-label="Filter API endpoints"
          className="h-9 w-full rounded-[9px] bg-studio-surface pl-8 pr-8 text-[12.5px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
        />
        <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded bg-studio-deep px-1.5 py-0.5 font-mono text-[10px] text-studio-muted lg:inline-block">
          /
        </kbd>
      </div>

      {/* Method Filter */}
      <div className="flex flex-wrap gap-1">
        {HTTP_METHODS.map((m) => {
          const active = methodFilter === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={cn(
                "rounded-[6px] px-2 py-1 font-mono text-[10px] font-medium transition-colors cursor-pointer",
                active
                  ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                  : "bg-studio-deep/55 text-studio-muted hover:text-studio-text"
              )}
            >
              {m}
            </button>
          );
        })}
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label="API endpoints"
        className="flex-1 overflow-y-auto pr-1 space-y-4 studio-scroll max-h-[60vh] lg:max-h-[calc(100vh-22rem)]"
      >
        {grouped.length === 0 ? (
          <p className="px-2 py-6 text-center text-[12.5px] text-studio-muted">
            No matching endpoints.
          </p>
        ) : (
          grouped.map(([cat, items]) => (
            <div key={cat} className="space-y-1">
              <p className="px-2 font-mono text-[10px] uppercase tracking-wider text-studio-muted">
                {cat} · {items.length}
              </p>
              <div className="space-y-0.5">
                {items.map((ep) => {
                  const isActive = ep.id === selected.id;
                  const shortPath = ep.path.replace(/^\/api/, "") || "/";
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => selectEndpoint(ep.id)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition-colors cursor-pointer",
                        isActive
                          ? "bg-signal-dim/70 text-studio-text shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                          : "text-studio-secondary hover:bg-studio-raised/60 hover:text-studio-text"
                      )}
                    >
                      <span
                        className={cn(
                          "w-[40px] shrink-0 font-mono text-[9.5px] font-semibold",
                          METHOD_DOT[ep.method]
                        )}
                      >
                        {ep.method}
                      </span>
                      <span className="min-w-0 truncate font-mono text-[11.5px]">
                        {shortPath}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </nav>
    </div>
  );

  const reqJson = formatJsonPreview(selected.requestExample);
  const resJson = formatJsonPreview(selected.responseExample);
  const ratePct =
    activeProbe && activeProbe.limit && activeProbe.remaining !== null
      ? Math.max(0, Math.min(100, (activeProbe.remaining / activeProbe.limit) * 100))
      : null;

  return (
    <div className="space-y-5">
      {/* Mobile Endpoint Picker Trigger */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="glass-control inline-flex h-10 flex-1 items-center justify-between gap-2 rounded-[10px] px-3 text-[13px] cursor-pointer"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[10px] font-medium",
                METHOD_BADGE[selected.method]
              )}
            >
              {selected.method}
            </span>
            <span className="truncate font-mono text-[12px] text-studio-text">
              {selected.path}
            </span>
          </span>
          {mobileNavOpen ? (
            <X className="h-4 w-4 shrink-0 text-studio-muted" />
          ) : (
            <Menu className="h-4 w-4 shrink-0 text-studio-muted" />
          )}
        </button>
      </div>

      {mobileNavOpen && (
        <div className="rounded-[16px] glass-panel-strong p-4 lg:hidden">
          {sidebarContent}
        </div>
      )}

      {/* 3-Column REST API Workbench */}
      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[268px_minmax(0,1.08fr)_minmax(360px,0.92fr)] items-start">
        {/* Column 1: Sticky Endpoint Sidebar */}
        <aside className="hidden lg:block lg:sticky lg:top-20 rounded-[18px] glass-panel p-3.5">
          {sidebarContent}
        </aside>

        {/* Column 2: Endpoint Spec */}
        <section className="space-y-5 min-w-0">
          <div className="rounded-[18px] glass-panel-strong p-5 sm:p-6 space-y-5">
            {/* Endpoint Header */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="rounded-[6px] bg-studio-deep/75 px-2 py-0.5 text-studio-muted">
                  {selected.category}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5",
                    AUTH_STYLE[selected.auth]
                  )}
                >
                  <Lock className="h-3 w-3" strokeWidth={1.7} />
                  {selected.auth}
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-studio-deep/75 px-2 py-0.5 text-studio-secondary">
                  <Gauge className="h-3 w-3 text-signal" strokeWidth={1.7} />
                  {selected.rateLimit}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 rounded-[12px] bg-studio-deep/80 p-3 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                <span
                  className={cn(
                    "inline-flex min-w-[66px] shrink-0 items-center justify-center rounded-[7px] px-2.5 py-1 font-mono text-[12px] font-semibold",
                    METHOD_BADGE[selected.method]
                  )}
                >
                  {selected.method}
                </span>
                <code className="min-w-0 flex-1 break-all font-mono text-[13.5px] font-medium text-studio-text sm:text-[15px]">
                  {selected.path}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void copyText("endpoint-url", `${origin}${selected.path}`)
                  }
                  className="glass-control inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[11.5px] font-medium cursor-pointer"
                >
                  {copiedKey === "endpoint-url" ? (
                    <Check className="h-3.5 w-3.5 text-signal" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === "endpoint-url" ? "Copied" : "Copy URL"}
                </button>
              </div>

              <p className="text-[14.5px] leading-[1.65] text-studio-secondary">
                {selected.summary}
              </p>
            </div>

            {/* Request Body */}
            {reqJson && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-[11.5px] uppercase tracking-wider text-studio-muted">
                    Request body · application/json
                  </h2>
                  <button
                    type="button"
                    onClick={() => void copyText("req-json", reqJson)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-studio-secondary hover:text-signal cursor-pointer"
                  >
                    {copiedKey === "req-json" ? (
                      <Check className="h-3 w-3 text-signal" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === "req-json" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-[12px] bg-studio-deep/90 p-4 font-mono text-[12px] leading-[1.65] text-studio-text/90 studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  <code>{reqJson}</code>
                </pre>
              </div>
            )}

            {/* Response Body */}
            {resJson && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-[11.5px] uppercase tracking-wider text-studio-muted">
                    Example response · 200 OK
                  </h2>
                  <button
                    type="button"
                    onClick={() => void copyText("res-json", resJson)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-studio-secondary hover:text-signal cursor-pointer"
                  >
                    {copiedKey === "res-json" ? (
                      <Check className="h-3 w-3 text-signal" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === "res-json" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-[12px] bg-studio-deep/90 p-4 font-mono text-[12px] leading-[1.65] text-signal/90 studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  <code>{resJson}</code>
                </pre>
              </div>
            )}

            {/* Rate Limit Headers Spec */}
            <div className="rounded-[12px] bg-studio-deep/65 p-4 space-y-2.5 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-signal" strokeWidth={1.7} />
                <h2 className="text-[13px] font-medium text-studio-text">
                  Rate-Limit Headers
                </h2>
              </div>
              <div className="grid gap-1.5 font-mono text-[11.5px] sm:grid-cols-2">
                <p className="text-studio-secondary">
                  <span className="text-signal">X-RateLimit-Limit</span> · Window max
                </p>
                <p className="text-studio-secondary">
                  <span className="text-signal">X-RateLimit-Remaining</span> · Left
                </p>
                <p className="text-studio-secondary">
                  <span className="text-signal">X-RateLimit-Reset</span> · Epoch sec
                </p>
                <p className="text-studio-secondary">
                  <span className="text-amber">Retry-After</span> · Wait sec (429)
                </p>
              </div>
              <p className="text-[11.5px] text-studio-muted">
                Edge burst shield: {GLOBAL_RATE_LIMIT.limit} req /{" "}
                {GLOBAL_RATE_LIMIT.windowLabel} {GLOBAL_RATE_LIMIT.scope}. In-memory
                windows run per server instance; use Redis for multi-region scale.
              </p>
            </div>

            {/* Prev / Next Navigation */}
            <div className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
              {prevEndpoint ? (
                <button
                  type="button"
                  onClick={() => selectEndpoint(prevEndpoint.id)}
                  className="glass-control inline-flex min-w-0 max-w-[48%] items-center gap-2 rounded-[9px] px-3 py-2 text-left cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-studio-muted" />
                  <span className="truncate font-mono text-[11.5px] text-studio-secondary">
                    {prevEndpoint.path.replace(/^\/api/, "")}
                  </span>
                </button>
              ) : (
                <span />
              )}
              {nextEndpoint ? (
                <button
                  type="button"
                  onClick={() => selectEndpoint(nextEndpoint.id)}
                  className="glass-control inline-flex min-w-0 max-w-[48%] items-center gap-2 rounded-[9px] px-3 py-2 text-right cursor-pointer"
                >
                  <span className="truncate font-mono text-[11.5px] text-studio-secondary">
                    {nextEndpoint.path.replace(/^\/api/, "")}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-studio-muted" />
                </button>
              ) : (
                <span />
              )}
            </div>
          </div>
        </section>

        {/* Column 3: Sticky Code Snippet & Live Request Console */}
        <aside className="space-y-4 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20">
          {/* Code Snippet Card */}
          <div className="overflow-hidden rounded-[18px] glass-panel shadow-[inset_0_0_0_1px_var(--line-subtle)]">
            <div className="flex items-center justify-between gap-2 border-b border-hairline bg-studio-deep/55 px-3.5 py-2.5">
              <div className="flex items-center gap-1">
                <Terminal className="mr-1.5 h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
                {(
                  [
                    { id: "curl", label: "cURL" },
                    { id: "js", label: "fetch" },
                    { id: "python", label: "Python" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCodeLang(t.id)}
                    className={cn(
                      "rounded-[6px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                      codeLang === t.id
                        ? "bg-studio-raised text-studio-text"
                        : "text-studio-muted hover:text-studio-secondary"
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void copyText("snippet", snippet)}
                className="inline-flex h-7 items-center gap-1 rounded-[6px] px-2 font-mono text-[11px] text-studio-secondary hover:bg-studio-raised hover:text-studio-text cursor-pointer"
              >
                {copiedKey === "snippet" ? (
                  <Check className="h-3.5 w-3.5 text-signal" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === "snippet" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="max-h-[260px] overflow-auto bg-studio-deep/85 p-4 font-mono text-[11.5px] leading-[1.65] text-studio-secondary studio-scroll">
              <code>{snippet}</code>
            </pre>
          </div>

          {/* Interactive REST Console */}
          <div className="overflow-hidden rounded-[18px] glass-panel-strong">
            <div className="flex items-center justify-between gap-2 border-b border-hairline bg-studio-deep/55 px-4 py-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-signal" strokeWidth={1.7} />
                <span className="text-[13px] font-medium text-studio-text">
                  Try it live
                </span>
              </div>
              {selected.id === "health-get" && (
                <button
                  type="button"
                  disabled={runningId === selected.id}
                  onClick={() => {
                    setQueryInputs((prev) => ({
                      ...prev,
                      "health-get": "deep=1",
                    }));
                    void runLiveRequest(selected, "deep=1");
                  }}
                  className="font-mono text-[10.5px] text-signal hover:underline cursor-pointer disabled:opacity-50"
                >
                  Run ?deep=1
                </button>
              )}
            </div>

            <div className="p-4 space-y-3">
              {selected.tryable && selected.method === "GET" ? (
                <>
                  <div className="flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 items-center rounded-[9px] bg-studio-deep/85 px-2.5 shadow-[inset_0_0_0_1px_var(--line-subtle)] focus-within:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]">
                      <span className="shrink-0 font-mono text-[11px] text-studio-muted">
                        ?
                      </span>
                      <input
                        type="text"
                        value={activeQuery}
                        onChange={(e) =>
                          setQueryInputs((prev) => ({
                            ...prev,
                            [selected.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          selected.id === "health-get" ? "deep=1" : "query params"
                        }
                        aria-label="Optional query string"
                        className="h-9 min-w-0 flex-1 bg-transparent pl-1.5 font-mono text-[12px] text-studio-text placeholder:text-studio-muted focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={runningId === selected.id}
                      onClick={() => void runLiveRequest(selected)}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] bg-studio-text px-3.5 text-[12.5px] font-medium text-studio-deep hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {runningId === selected.id ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                      Send
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-[10px] bg-studio-deep/65 p-3 text-[12.5px] leading-[1.55] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                  This <span className="font-mono text-studio-text">{selected.method}</span>{" "}
                  endpoint requires{" "}
                  <span className="text-studio-text">{selected.auth}</span> auth or
                  mutates data. Copy the <span className="font-mono">cURL</span> /{" "}
                  <span className="font-mono">fetch</span> snippet above to call it safely.
                </div>
              )}

              {activeProbe ? (
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11.5px]">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-[6px] px-2 py-0.5 font-semibold",
                        activeProbe.status >= 200 && activeProbe.status < 300
                          ? "bg-signal-dim text-signal"
                          : "bg-danger-soft text-danger"
                      )}
                    >
                      {activeProbe.status || "ERR"} {activeProbe.statusText}
                    </span>
                    <span className="text-studio-muted tabular-nums">
                      {activeProbe.latencyMs}ms
                    </span>
                  </div>

                  {ratePct !== null && activeProbe.limit !== null && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10.5px] text-studio-muted">
                        <span>Rate limit remaining</span>
                        <span className="text-studio-secondary tabular-nums">
                          {activeProbe.remaining} / {activeProbe.limit}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-studio-deep">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            ratePct > 25 ? "bg-signal" : ratePct > 10 ? "bg-amber" : "bg-danger"
                          )}
                          style={{ width: `${ratePct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-b border-hairline">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setResponseTab("body")}
                        className={cn(
                          "px-2.5 py-1.5 font-mono text-[11px] font-medium cursor-pointer border-b-2 transition-colors",
                          responseTab === "body"
                            ? "border-signal text-studio-text"
                            : "border-transparent text-studio-muted hover:text-studio-secondary"
                        )}
                      >
                        Body
                      </button>
                      <button
                        type="button"
                        onClick={() => setResponseTab("headers")}
                        className={cn(
                          "px-2.5 py-1.5 font-mono text-[11px] font-medium cursor-pointer border-b-2 transition-colors",
                          responseTab === "headers"
                            ? "border-signal text-studio-text"
                            : "border-transparent text-studio-muted hover:text-studio-secondary"
                        )}
                      >
                        Headers ({activeProbe.headers.length})
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText("probe-body", activeProbe.body)}
                      className="font-mono text-[10.5px] text-studio-muted hover:text-signal cursor-pointer"
                    >
                      {copiedKey === "probe-body" ? "Copied" : "Copy"}
                    </button>
                  </div>

                  {responseTab === "body" ? (
                    <pre className="max-h-[260px] overflow-auto rounded-[10px] bg-studio-deep/90 p-3 font-mono text-[11.5px] leading-[1.6] text-studio-secondary studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                      <code>{activeProbe.body}</code>
                    </pre>
                  ) : (
                    <div className="max-h-[220px] overflow-auto rounded-[10px] bg-studio-deep/90 p-3 font-mono text-[11.5px] space-y-1.5 studio-scroll shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                      {activeProbe.headers.length === 0 ? (
                        <p className="text-studio-muted">No headers captured.</p>
                      ) : (
                        activeProbe.headers.map(([k, v]) => (
                          <div key={k} className="flex flex-col sm:flex-row sm:gap-2">
                            <span className="shrink-0 text-signal">{k}:</span>
                            <span className="break-all text-studio-secondary">{v}</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ) : (
                selected.tryable && (
                  <p className="text-[12px] text-studio-muted">
                    Click <strong className="text-studio-text">Send</strong> to inspect
                    live status, JSON body, and{" "}
                    <code className="font-mono text-signal">X-RateLimit-*</code> headers.
                  </p>
                )
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
