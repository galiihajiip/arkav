/** Demo mode (Block 17): whether the server runs in demo mode (`make demo`); fetched once per page load. */
import { api } from "@regain/api-client";
import { useEffect, useState } from "react";

let cached: Promise<boolean> | null = null;
export function demoEnabled(): Promise<boolean> {
  cached ??= api.GET("/api/v1/demo").then((r) => Boolean(r.data?.enabled)).catch(() => false);
  return cached;
}
export function useDemoEnabled(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { void demoEnabled().then(setOn); }, []);
  return on;
}
