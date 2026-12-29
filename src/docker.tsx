import React, { useCallback, useEffect, useState } from "react";
import { RefreshCwIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { api, errorOf } from "./api";
import { age, Code, Msg, Note, Pick, Side, Tone } from "./ui";

/* Shared by the Apps, Servers and Templates pages: kite runs the containers, the console tells it what to do. */

export type Container = { id: string; name: string; image: string; state: string; status: string; project: string; service: string; app: string; ports: string; created: string; cpu: number | null; memory_bytes: number | null };
export type Machine = { hostname: string; os: string; arch: string; kernel: string; kite: string; docker: string | null; compose: string | null; cpus: number; memory_bytes: number; memory_used_bytes: number; disk_bytes: number | null; disk_used_bytes: number | null; load: number[]; uptime_s: number; ip: string; proxy: string; proxy_error: string | null; docker_error: string | null; runtimes?: string[] | null; default_runtime?: string | null };
export type Server = { id: string; name: string; hint: string; created_at: string; last_used_at: string | null; machine: Machine | null; containers: Container[] | null; reported_at: string | null; apps: number };
export type Domain = { host: string; path: string; serviceName: string; port: number; https?: boolean; stripPath?: boolean; hostPort?: number };
export type Mount = { filePath: string; content: string };
export type AppStatus = { state: string; generation: number | null; message: string; at: string; services: { service: string; state: string; health: string; container: string }[] } | null;
export type App = { id: string; name: string; slug: string; server_id: string; source: { kind: string; id?: string; version?: string }; desired: string; generation: number; status: AppStatus; created_by: string; created_at: string; updated_at: string; domains: Domain[]; runtime: Runtime; compose?: string; env?: string; mounts?: Mount[] };
export type Runtime = "default" | "drift";

/** Whether the server's Docker can run containers on Drift (kitebind-install drift adds it). */
export const hasDrift = (s?: Server) => !!s?.machine?.runtimes?.includes("drift");
const ADD_DRIFT = `curl -fsSLo kitebind-install https://github.com/Kitebind/installer/releases/latest/download/kitebind-install-$(uname -m)-linux
chmod +x kitebind-install
sudo ./kitebind-install drift`;

/** Docker's default runtime or Drift, for every container of one app. Drift is offered once the server has it. */
export function RuntimeChoice({ value, onChange, server, id = "runtime" }: { value: Runtime; onChange: (v: Runtime) => void; server?: Server; id?: string }) {
  const drift = hasDrift(server);
  const options: [Runtime, string, string, boolean][] = [
    ["default", "Docker's default (runc)", "Works with every image and compose setting. The safe choice.", true],
    ["drift", "Drift", "Kitebind's runtime in Rust, based on youki: starts containers faster and uses a little less memory. A few setups may not work on it yet.", drift || value === "drift"],
  ];
  return (
    <div className="grid gap-3">
      <RadioGroup value={value} onValueChange={(v) => onChange(v as Runtime)} aria-label="Container runtime" className="grid gap-3 sm:grid-cols-2">
        {options.map(([k, name, text, usable]) => (
          <Label key={k} htmlFor={`${id}-${k}`} className={cn("has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5 items-start gap-3 rounded-lg border p-4 leading-normal", !usable && "opacity-60")}>
            <RadioGroupItem id={`${id}-${k}`} value={k} disabled={!usable} className="mt-0.5" /><span className="grid gap-1">{name}<span className="text-muted-foreground font-normal">{text}</span></span>
          </Label>
        ))}
      </RadioGroup>
      {!drift && server && (
        <div className="grid gap-2">
          <p className="text-muted-foreground text-sm">{value === "drift" ? `${serverName(server)} doesn't have Drift, so this app can't start there until it's added.` : `${serverName(server)} doesn't have Drift yet.`} Add it by running this on the server, then come back here:</p>
          <Code label="On the server">{ADD_DRIFT}</Code>
        </div>
      )}
    </div>
  );
}

/** A server is online while its agent reports; it does so every 20 seconds. */
export const online = (s: Server) => age(s.reported_at) < 90;
export const serverName = (s?: Server) => (s ? s.machine?.hostname && s.machine.hostname !== s.name ? `${s.name} (${s.machine.hostname})` : s.name : "Unknown server");

export function appState(a: App, server?: Server): [Tone, string] {
  if (server && !online(server)) return ["look", "Server offline"];
  const s = a.status;
  if (!s) return ["", "Waiting for the server"];
  if (s.generation !== a.generation && s.state !== "failed") return ["look", "Deploying"];
  return ({ running: ["go", "Running"], partial: ["look", "Partly running"], restarting: ["stop", "Keeps restarting"], deploying: ["look", "Deploying"], stopped: ["", "Stopped"], failed: ["stop", "Failed"], pending: ["", "Waiting for the server"] } as Record<string, [Tone, string]>)[s.state] || ["", s.state];
}
export const containerTone = (c: Container): Tone => (c.state === "running" ? (c.status.includes("unhealthy") ? "stop" : "go") : c.state === "restarting" ? "look" : c.state === "exited" && !/Exited \(0\)/.test(c.status) ? "stop" : "");

export function bytes(n: number | null | undefined) {
  if (n == null) return "–";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}
export const url = (d: Domain) => `${d.https === false ? "http" : "https"}://${d.host}${d.path && d.path !== "/" ? d.path : ""}`;

/** A share of a whole, as a thin bar with the numbers beside it. */
export function Meter({ label, used, total, text }: { label: string; used: number; total: number; text: string }) {
  const p = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[13px]"><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{text}</span></div>
      <div className="bg-muted h-1.5 overflow-hidden rounded-full" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)}>
        <div className={p > 90 ? "bg-destructive h-full rounded-full" : p > 75 ? "bg-warning h-full rounded-full" : "bg-chart-1 h-full rounded-full"} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function useServers(tenantId: string) {
  const [servers, setServers] = useState<Server[] | null>(null);
  const [error, setError] = useState<Note>(null);
  const load = useCallback(async () => {
    const r = await api("GET", `/api/v1/tenants/${tenantId}/servers`);
    if (r.ok) { setServers(r.items); setError(null); } else setError({ text: errorOf(r), ok: false });
  }, [tenantId]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  return { servers, error, reload: load };
}

/** Send an action to a server and wait for its agent to do it (it polls every 5 seconds). */
export async function runAction(path: string, body: unknown): Promise<{ ok: boolean; output: string }> {
  const r = await api("POST", path, body);
  if (!r.ok) return { ok: false, output: errorOf(r) };
  for (let i = 0; i < 90; i++) {
    await new Promise((ok) => setTimeout(ok, i < 5 ? 1000 : 2000));
    const c = await api("GET", `/api/v1/commands/${r.id}`);
    if (!c.ok) return { ok: false, output: errorOf(c) };
    if (c.done) return { ok: !!c.success, output: c.output || "" };
  }
  return { ok: false, output: "The server has not picked this up yet. Is its agent running?" };
}

/** Logs in a side panel, fetched through the agent. */
export function Logs({ title, path, body, onClose }: { title: string; path: string; body: Record<string, unknown>; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const fetchLogs = useCallback(async () => {
    setBusy(true);
    const r = await runAction(path, { ...body, tail: 500 });
    setBusy(false);
    if (r.ok) { setText(r.output); setM(null); } else setM({ text: r.output, ok: false });
  }, [path]);
  useEffect(() => { fetchLogs(); }, [fetchLogs]);
  return (
    <Side title={title} lead="The last 500 lines, fetched from the server." wide onClose={onClose}>
      <div className="flex justify-end"><Button variant="outline" size="sm" onClick={fetchLogs} disabled={busy}><RefreshCwIcon className={busy ? "animate-spin" : ""} />{busy ? "Fetching" : "Refresh"}</Button></div>
      <Msg m={m} />
      {text === null && !m ? <p className="text-muted-foreground text-sm">Asking the server…</p>
        : text !== null && <pre tabIndex={0} className="bg-muted/50 max-h-[70vh] overflow-auto rounded-lg border p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">{text.trim() || "No log lines."}</pre>}
    </Side>
  );
}

/** Segmented tabs for a few views of one thing. */
export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string][]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="bg-muted inline-flex w-fit flex-wrap gap-1 rounded-lg p-1">
      {items.map(([k, text]) => (
        <Button key={k} type="button" variant="ghost" size="sm" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={value === k ? "bg-background hover:bg-background h-7 px-3 font-medium shadow-xs" : "text-muted-foreground h-7 px-3 font-normal hover:bg-transparent"}>{text}</Button>
      ))}
    </div>
  );
}

/** Editable list of domains: which service and port each hostname goes to. */
export function DomainsEditor({ value, onChange, services }: { value: Domain[]; onChange: (d: Domain[]) => void; services: string[] }) {
  const set = (i: number, patch: Partial<Domain>) => onChange(value.map((d, j) => (i === j ? { ...d, ...patch } : d)));
  return (
    <div className="grid gap-3">
      {value.map((d, i) => {
        const options = (services.includes(d.serviceName) || !d.serviceName ? services : [d.serviceName, ...services]).map((s) => [s, s] as [string, string]);
        return (
          <fieldset key={i} className="grid gap-2 rounded-lg border p-3">
            <legend className="sr-only">Domain {i + 1}</legend>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
              <Input aria-label="Hostname" value={d.host} placeholder="app.example.com" onChange={(e) => set(i, { host: e.target.value.trim().toLowerCase() })} />
              <Input aria-label="Path" value={d.path || "/"} onChange={(e) => set(i, { path: e.target.value })} />
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_auto] sm:items-center">
              <Pick aria-label="Service" value={d.serviceName} onChange={(v) => set(i, { serviceName: v })} options={options} />
              <Input aria-label="Container port" type="number" min={1} max={65535} value={d.port || ""} onChange={(e) => set(i, { port: Number(e.target.value) })} />
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</Button>
            </div>
            <div className="text-muted-foreground flex flex-wrap gap-4 text-[13px]">
              <Label className="font-normal"><Checkbox checked={d.https ?? !d.host.endsWith(".sslip.io")} onCheckedChange={(c) => set(i, { https: c === true })} />HTTPS certificate</Label>
              {d.path && d.path !== "/" && <Label className="font-normal"><Checkbox checked={!!d.stripPath} onCheckedChange={(c) => set(i, { stripPath: c === true })} />Strip the path before passing it on</Label>}
            </div>
          </fieldset>
        );
      })}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange([...value, { host: "", path: "/", serviceName: services[0] || "", port: 80 }])}>Add a domain</Button>
    </div>
  );
}

/** Text areas for code: the compose file, the environment, config files. */
export const CodeArea = ({ className, ...p }: React.ComponentProps<"textarea">) => (
  <Textarea spellCheck={false} autoCapitalize="off" autoCorrect="off" className={cn("min-h-40 font-mono text-[12.5px] leading-relaxed", className)} {...p} />
);
