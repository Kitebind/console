import { useEffect, useState } from "react";
export type ApiRes = { status: number; [k: string]: any };
export async function api(method: string, path: string, body?: unknown): Promise<ApiRes> {
  try {
    const r = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    let j: any = {};
    try { j = await r.json(); } catch {}
    return { ...j, status: r.status };
  } catch {
    return { status: 0, error: "No connection. Check your network and try again." };
  }
}
export const errorOf = (r: ApiRes) => r.error || `Request failed (${r.status})`;

/** Every page is its own document, so moving on is a normal page load. */
export function go(to: string) { window.location.assign(to); }

export type Tenant = { id: string; slug: string; name: string; role: string; status?: string };
export type Me = { user: { id: string; email: string; name?: string; is_admin: boolean; role: string }; tenants: Tenant[]; bundle_public_key?: string };

/** What this server allows, for the signed-out pages and anything that depends on email. */
export type Instance = { setup: boolean; signups: "open" | "invite"; email: boolean };
export function useInstance(): Instance | null {
  const [i, setI] = useState<Instance | null>(null);
  useEffect(() => { api("GET", "/api/v1/instance").then((r) => r.ok && setI(r as unknown as Instance)); }, []);
  return i;
}
