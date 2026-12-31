"use client";

import { useCallback, useEffect, useState } from "react";

export function parseRetryAfter(
  res: Response,
  data?: { retryAfterSeconds?: unknown }
): number {
  if (
    typeof data?.retryAfterSeconds === "number" &&
    Number.isFinite(data.retryAfterSeconds) &&
    data.retryAfterSeconds > 0
  ) {
    return Math.ceil(data.retryAfterSeconds);
  }
  const header = Number(res.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) {
    return Math.ceil(header);
  }
  return res.status === 429 ? 60 : 0;
}

export function useCooldown() {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  const start = useCallback((seconds: number) => {
    const clean = Math.max(0, Math.ceil(seconds));
    setSecondsLeft(clean);
  }, []);

  return { secondsLeft, coolingDown: secondsLeft > 0, start };
}
