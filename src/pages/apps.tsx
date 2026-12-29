import { useCallback, useEffect, useState } from "react";
import { BoxesIcon, ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorOf } from "../api";
import { App, appState, CodeArea, DomainsEditor, Logs, Mount, runAction, Runtime, RuntimeChoice, Server, serverName, Tabs, url, useServers } from "../docker";
import { consolePage, Loading, PageProps, viewOnly } from "../shell";
import { Actions, ago, ask, Empty, Field, Msg, Muted, Note, Page, Section, Side, State, Table } from "../ui";

function Apps({ tenant, canManage }: PageProps) {
  const [apps, setApps] = useState<App[] | null>(null);
  const [m, setM] = useState<Note>(null);
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("app"));
  const [logs, setLogs] = useState<App | null>(null);
  const { servers } = useServers(tenant.id);
  const load = useCallback(async () => {
    const r = await api("GET", `/api/v1/tenants/${tenant.id}/apps`);
    if (r.ok) setApps(r.items); else setM({ text: errorOf(r), ok: false });
  }, [tenant.id]);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  const server = (a: App) => servers?.find((s) => s.id === a.server_id);

  async function act(a: App, action: "redeploy" | "restart") {
    setM({ text: `${action === "redeploy" ? "Pulling images and redeploying" : "Restarting"} ${a.name}…`, ok: true });
    const r = await runAction(`/api/v1/apps/${a.id}/${action}`, {});
    setM(r.ok ? { text: `${a.name}: ${action === "redeploy" ? "redeployed" : "restarted"}.`, ok: true } : { text: `${a.name}: ${r.output.split("\n").slice(-3).join(" ")}`, ok: false });
    load();
  }
  async function toggle(a: App) {
    const r = await api("PATCH", `/api/v1/apps/${a.id}`, { desired: a.desired === "stopped" ? "running" : "stopped" });
    setM(r.ok ? { text: `${a.name} will ${a.desired === "stopped" ? "start" : "stop"} in a few seconds.`, ok: true } : { text: errorOf(r), ok: false });
    load();
  }
  async function remove(a: App) {
    if (!(await ask(`Delete ${a.name}?`, "Its containers are removed from the server. Its data volumes are kept, so a new app with the same name can pick them up again. To delete the data as well, use Delete with data in the app's panel.", "Delete app"))) return;
    const r = await api("DELETE", `/api/v1/apps/${a.id}`);
    setM(r.ok ? { text: `Deleted ${a.name}.`, ok: true } : { text: errorOf(r), ok: false });
    load();
  }

  return (
    <Page title="Apps" note={m}
      lead={<>Containers kite runs for you, from a template or your own compose file. Each app lives on one server and its agent keeps it running.{viewOnly(canManage)}</>}
      action={canManage && <Button asChild><a href="/app/templates">Deploy an app</a></Button>}>
      {!apps || !servers ? <Loading /> : apps.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-xl border border-dashed px-6 py-14 text-center">
          <span className="bg-muted flex size-12 items-center justify-center rounded-xl"><BoxesIcon className="text-muted-foreground size-6" /></span>
          <div className="grid gap-1"><h2 className="font-semibold">No apps yet</h2><Muted className="max-w-md">Pick one of 850+ templates, from databases to analytics and AI tools, or paste a compose file. kite deploys it on your server and gives it a domain.</Muted></div>
          {servers.length === 0 ? <Button variant="outline" asChild><a href="/app/agents#install">Connect a server first</a></Button> : canManage && <Button asChild><a href="/app/templates">Browse templates</a></Button>}
        </div>
      ) : (
        <Section title={`${apps.length} ${apps.length === 1 ? "app" : "apps"}`}>
          <Table cols={["App", "Status", "Server", "Domains", "Updated", ""]} empty=""
            rows={apps.map((a) => {
              const [tone, label] = appState(a, server(a));
              return {
                key: a.id, cells: [
                  <span className="grid"><Button variant="link" className="text-foreground h-auto justify-self-start p-0 font-medium" onClick={() => setOpen(a.id)}>{a.name}</Button><span className="text-muted-foreground text-xs">{a.source.kind === "template" && a.source.id ? `Template: ${a.source.id}` : "Compose file"}</span></span>,
                  <State tone={tone}>{a.desired === "stopped" && tone !== "look" ? "Stopped" : label}</State>,
                  serverName(server(a)),
                  a.domains.length ? <span className="grid">{a.domains.slice(0, 2).map((d) => <a key={d.host + d.path} href={url(d)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm hover:underline">{d.host}{d.path !== "/" && d.path}<ExternalLinkIcon className="size-3" /></a>)}{a.domains.length > 2 && <span className="text-muted-foreground text-xs">+{a.domains.length - 2} more</span>}</span> : <span className="text-muted-foreground">None</span>,
                  ago(a.updated_at),
                  canManage ? <Actions of={a.name} items={[["Open", () => setOpen(a.id)], ["Logs", () => setLogs(a)], ["Restart", () => act(a, "restart")], ["Pull and redeploy", () => act(a, "redeploy")], [a.desired === "stopped" ? "Start" : "Stop", () => toggle(a)], ["Delete", () => remove(a)]]} />
                    : <Button variant="outline" size="sm" onClick={() => setOpen(a.id)}>Open</Button>,
                ],
              };
            })} />
        </Section>
      )}
      {open && <AppPanel id={open} servers={servers || []} canManage={canManage} onClose={() => { setOpen(null); history.replaceState(null, "", location.pathname); }} onChange={load} onLogs={setLogs} />}
      {logs && <Logs title={`Logs: ${logs.name}`} path={`/api/v1/apps/${logs.id}/logs`} body={{}} onClose={() => setLogs(null)} />}
    </Page>
  );
}

function AppPanel({ id, servers, canManage, onClose, onChange, onLogs }: { id: string; servers: Server[]; canManage: boolean; onClose: () => void; onChange: () => void; onLogs: (a: App) => void }) {
  const [a, setA] = useState<App | null>(null);
  const [tab, setTab] = useState<"status" | "domains" | "env" | "compose" | "files" | "runtime">("status");
  const [draft, setDraft] = useState<{ name: string; compose: string; env: string; domains: App["domains"]; mounts: Mount[]; runtime: Runtime } | null>(null);
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await api("GET", `/api/v1/apps/${id}`);
    if (!r.ok) return setM({ text: errorOf(r), ok: false });
    setA(r.app);
    setDraft((d) => d || { name: r.app.name, compose: r.app.compose || "", env: r.app.env || "", domains: r.app.domains, mounts: r.app.mounts || [], runtime: r.app.runtime || "default" });
  }, [id]);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  if (!a || !draft) return <Side title="App" onClose={onClose}>{m ? <Msg m={m} /> : <Loading />}</Side>;
  const server = servers.find((s) => s.id === a.server_id);
  const [tone, label] = appState(a, server);
  const services = Array.from(new Set([...(a.status?.services || []).map((s) => s.service), ...draft.domains.map((d) => d.serviceName), ...[...draft.compose.matchAll(/^ {2}([A-Za-z0-9._-]+):\s*$/gm)].map((x) => x[1])])).filter(Boolean);

  async function save() {
    setBusy(true);
    const r = await api("PATCH", `/api/v1/apps/${a!.id}`, draft);
    setBusy(false);
    if (!r.ok) return setM({ text: errorOf(r), ok: false });
    setA(r.app); setM({ text: "Saved. The server applies it in a few seconds.", ok: true }); onChange();
  }
  async function wipe() {
    if (!(await ask(`Delete ${a!.name} and its data?`, "Its containers and its Docker volumes are removed from the server. Databases and uploads in those volumes are gone for good.", "Delete app and data"))) return;
    const r = await api("DELETE", `/api/v1/apps/${a!.id}?volumes=1`);
    if (!r.ok) return setM({ text: errorOf(r), ok: false });
    onChange(); onClose();
  }

  return (
    <Side title={a.name} lead={`${serverName(server)} · ${a.source.kind === "template" && a.source.id ? `from the ${a.source.id} template` : "from a compose file"}`} wide onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <State tone={tone}>{label}</State>
        {canManage && <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => onLogs(a)}>Logs</Button><Button variant="outline" size="sm" onClick={async () => { setM({ text: "Pulling images and redeploying…", ok: true }); const r = await runAction(`/api/v1/apps/${a.id}/redeploy`, {}); setM(r.ok ? { text: "Redeployed.", ok: true } : { text: r.output.split("\n").slice(-3).join(" "), ok: false }); load(); }}>Pull and redeploy</Button></div>}
      </div>
      <Msg m={m} />
      <Tabs label="App" value={tab} onChange={setTab} items={canManage ? [["status", "Status"], ["domains", "Domains"], ["env", "Environment"], ["compose", "Compose"], ["files", `Files${draft.mounts.length ? ` (${draft.mounts.length})` : ""}`], ["runtime", "Runtime"]] : [["status", "Status"], ["domains", "Domains"]]} />
      {tab === "status" && (
        <div className="grid gap-4">
          <Table cols={["Service", "Container", "State"]} empty={a.status ? "No containers yet." : "The server has not reported on this app yet."}
            rows={(a.status?.services || []).map((s) => ({ key: s.container, cells: [<b className="font-medium">{s.service}</b>, <span className="font-mono text-xs">{s.container}</span>, <State tone={s.state === "running" ? (s.health === "unhealthy" ? "stop" : "go") : "stop"}>{s.state}{s.health ? `, ${s.health}` : ""}</State>] }))} />
          {a.status?.message && <div className="grid gap-2"><h3 className="text-sm font-medium">{a.status.state === "failed" ? "What went wrong" : "Last deploy"}</h3><pre tabIndex={0} className="bg-muted/50 max-h-64 overflow-auto rounded-lg border p-3 font-mono text-[12px] whitespace-pre-wrap">{a.status.message}</pre></div>}
          <Muted>Change {a.generation} · updated {ago(a.updated_at)} · {a.runtime === "drift" ? "runs on Drift" : "Docker's default runtime"} · files in /var/lib/kitebind/apps/{a.slug} on the server</Muted>
        </div>
      )}
      {tab === "domains" && (canManage
        ? <><DomainsEditor value={draft.domains} onChange={(domains) => setDraft({ ...draft, domains })} services={services} /><Muted>Point each hostname's DNS at the server. kite routes it through Caddy, with a certificate for real domains. Names under sslip.io work at once, over plain HTTP.</Muted></>
        : a.domains.length ? <ul className="grid gap-1">{a.domains.map((d) => <li key={d.host + d.path}><a className="hover:underline" href={url(d)} target="_blank" rel="noreferrer">{url(d)}</a> → {d.serviceName}:{d.port}</li>)}</ul> : <Empty>No domains.</Empty>)}
      {tab === "env" && <Field label="Environment" hint="KEY=value, one per line. Written to code/.env next to the compose file, so ${KEY} works in it."><CodeArea rows={14} value={draft.env} onChange={(e) => setDraft({ ...draft, env: e.target.value })} /></Field>}
      {tab === "compose" && <><Field label="Name"><Input value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field><Field label="docker-compose.yml" hint="Files from the Files tab are in ../files/ relative to this file."><CodeArea rows={22} value={draft.compose} onChange={(e) => setDraft({ ...draft, compose: e.target.value })} /></Field></>}
      {tab === "runtime" && (
        <div className="grid gap-3">
          <p className="text-muted-foreground text-sm">The container runtime starts and runs this app's containers. Changing it recreates them; volumes and data stay.</p>
          <RuntimeChoice value={draft.runtime} onChange={(runtime) => setDraft({ ...draft, runtime })} server={server} />
        </div>
      )}
      {tab === "files" && (
        <div className="grid gap-3">
          {draft.mounts.length === 0 && <Empty>No files. Templates use these for config files the compose file mounts from ../files/.</Empty>}
          {draft.mounts.map((f, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-3">
              <div className="flex gap-2"><Input aria-label="File path" value={f.filePath} onChange={(e) => setDraft({ ...draft, mounts: draft.mounts.map((x, j) => (j === i ? { ...x, filePath: e.target.value } : x)) })} /><Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, mounts: draft.mounts.filter((_, j) => j !== i) })}>Remove</Button></div>
              <CodeArea aria-label={`Contents of ${f.filePath}`} rows={8} value={f.content} onChange={(e) => setDraft({ ...draft, mounts: draft.mounts.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)) })} />
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setDraft({ ...draft, mounts: [...draft.mounts, { filePath: "config/new-file", content: "" }] })}>Add a file</Button>
        </div>
      )}
      {canManage && tab !== "status" && <Button className="justify-self-start" disabled={busy} onClick={save}>{busy ? "Saving" : "Save and redeploy"}</Button>}
      {canManage && tab === "status" && <div className="flex flex-wrap gap-2 border-t pt-4"><Button variant="outline" onClick={async () => { await api("PATCH", `/api/v1/apps/${a.id}`, { desired: a.desired === "stopped" ? "running" : "stopped" }); load(); onChange(); }}>{a.desired === "stopped" ? "Start" : "Stop"}</Button><Button variant="ghost" className="text-destructive" onClick={wipe}>Delete with data</Button></div>}
    </Side>
  );
}

consolePage("apps", Apps);
