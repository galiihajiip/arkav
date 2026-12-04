export type HelloOut = { message_key: string; total_pings: number; version: string };

export async function hello(signal?: AbortSignal): Promise<HelloOut> {
  const r = await fetch("/api/v1/hello", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ source: "web" }),
    signal,
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as HelloOut;
}
