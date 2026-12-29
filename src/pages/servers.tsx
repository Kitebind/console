import { useState } from "react";
import { CpuIcon, ServerIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { bytes, Container, containerTone, Logs, Meter, online, runAction, Server, useServers } from "../docker";
import { consolePage, Loading, PageProps, viewOnly } from "../shell";
import { Actions, ago, ask, Empty, Msg, Muted, Note, Page, Section, State, Table } from "../ui";

function Servers({ tenant, canManage }: PageProps) {
  const { servers, error, reload } = useServers(tenant.id);
  const [m, setM] = useState<Note>(null);
  const [logs, setLogs] = useState<{ server: Server; c: Container } | null>(null);
  const [filter, setFilter] = useState("");

  async function act(s: Server, c: Container, kind: "start" | "stop" | "restart" | "remove") {
    if (kind === "remove" && !(await ask(`Remove ${c.name}?`, c.app ? "kite deploys this container for an app, so it comes back at the next change. To get rid of it, delete the app." : "The container is stopped and deleted. Its volumes are kept.", "Remove container"))) return;
    setM({ text: `${{ start: "Starting", stop: "Stopping", restart: "Restarting", remove: "Removing" }[kind]} ${c.name}…`, ok: true });
    const r = await runAction(`/api/v1/servers/${s.id}/commands`, { kind: `container.${kind}`, target: c.id.slice(0, 64) });
    setM(r.ok ? { text: `${c.name}: done.`, ok: true } : { text: `${c.name}: ${r.output}`, ok: false });
    setTimeout(reload, 2500);
  }

  return (
    <Page title="Servers" note={m || error}
      lead={<>Every machine with a kite agent, and every container on it: the ones kite deploys and the ones you started yourself.{viewOnly(canManage)}</>}
      action={<Button variant="outline" asChild><a href="/app/agents#install">Add a server</a></Button>}>
      {!servers ? <Loading /> : servers.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-xl border border-dashed px-6 py-14 text-center">
          <span className="bg-muted flex size-12 items-center justify-center rounded-xl"><ServerIcon className="text-muted-foreground size-6" /></span>
          <div className="grid gap-1"><h2 className="font-semibold">No servers yet</h2><Muted className="max-w-md">Run the installer on a Linux server. It installs Docker and the kite agent, which then shows up here with its containers.</Muted></div>
          <Button asChild><a href="/app/agents#install">Show the install command</a></Button>
        </div>
      ) : (
        <>
          {servers.length > 1 && <Input className="max-w-xs" placeholder="Filter containers" aria-label="Filter containers" value={filter} onChange={(e) => setFilter(e.target.value)} />}
          {servers.map((s) => <ServerCard key={s.id} s={s} canManage={canManage} filter={servers.length > 1 ? filter : ""} onAct={act} onLogs={(c) => setLogs({ server: s, c })} />)}
        </>
      )}
      {logs && <Logs title={`Logs: ${logs.c.name}`} path={`/api/v1/servers/${logs.server.id}/commands`} body={{ kind: "container.logs", target: logs.c.id.slice(0, 64) }} onClose={() => setLogs(null)} />}
    </Page>
  );
}

function ServerCard({ s, canManage, filter, onAct, onLogs }: { s: Server; canManage: boolean; filter: string; onAct: (s: Server, c: Container, k: "start" | "stop" | "restart" | "remove") => void; onLogs: (c: Container) => void }) {
  const [own, setOwn] = useState(filter);
  const q = (filter || own).toLowerCase();
  const mc = s.machine;
  const all = s.containers || [];
  const list = all.filter((c) => !q || [c.name, c.image, c.app, c.project].some((x) => (x || "").toLowerCase().includes(q)));
  const running = all.filter((c) => c.state === "running").length;
  const up = online(s);
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-4 border-b py-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg"><ServerIcon className="size-5" /></span>
          <div className="grid min-w-0">
            <h2 className="truncate font-semibold">{s.name}{mc?.hostname && mc.hostname !== s.name && <span className="text-muted-foreground font-normal"> · {mc.hostname}</span>}</h2>
            <span className="text-muted-foreground truncate text-[13px]">{mc ? [mc.os, mc.ip, mc.docker && `Docker ${mc.docker}`, mc.runtimes?.includes("youki") && "youki", `kite ${mc.kite}`].filter(Boolean).join(" · ") : "Waiting for its first report"}</span>
          </div>
        </div>
        <div className="flex items-center gap-3"><State tone={up ? "go" : s.reported_at ? "stop" : ""}>{up ? "Online" : s.reported_at ? `Offline since ${ago(s.reported_at)}` : "Never reported"}</State></div>
      </CardHeader>
      <CardContent className="grid gap-6 py-5">
        {!mc ? <Muted>This key has not been used by a kite agent with Docker management yet. Install or update the agent on the server, and it appears here within seconds.</Muted> : (
          <>
            {mc.docker_error && <Msg m={{ text: mc.docker_error, ok: false }} />}
            {mc.proxy_error && <Msg m={{ text: `Domains: ${mc.proxy_error}`, ok: false }} />}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="grid gap-1.5 text-[13px]"><span className="text-muted-foreground flex items-center gap-1.5"><CpuIcon className="size-3.5" />CPU</span><span className="tabular-nums">{mc.cpus} cores · load {mc.load?.map((x) => x.toFixed(2)).join(" ") || "–"}</span></div>
              <Meter label="Memory" used={mc.memory_used_bytes} total={mc.memory_bytes} text={`${bytes(mc.memory_used_bytes)} of ${bytes(mc.memory_bytes)}`} />
              <Meter label="Disk" used={mc.disk_used_bytes || 0} total={mc.disk_bytes || 0} text={`${bytes(mc.disk_used_bytes)} of ${bytes(mc.disk_bytes)}`} />
              <div className="grid gap-1.5 text-[13px]"><span className="text-muted-foreground">Containers</span><span className="tabular-nums">{running} running · {all.length - running} stopped · {s.apps} {s.apps === 1 ? "app" : "apps"}</span></div>
            </div>
            <Section title="Containers" action={!filter && all.length > 8 && <Input className="h-8 max-w-56" placeholder="Filter" aria-label={`Filter containers on ${s.name}`} value={own} onChange={(e) => setOwn(e.target.value)} />}>
              {list.length === 0 ? <Empty>{all.length ? "No container matches." : "No containers on this server yet."}</Empty> : (
                <Table cols={["Container", "State", "App", "CPU", "Memory", ""]} empty=""
                  rows={list.map((c) => ({
                    key: c.id, cells: [
                      <span className="grid min-w-0"><b className="truncate font-medium">{c.name}</b><span className="text-muted-foreground truncate font-mono text-xs">{c.image}</span></span>,
                      <span className="grid gap-0.5"><State tone={containerTone(c)}>{c.state}</State><span className="text-muted-foreground text-xs">{c.status}</span></span>,
                      c.app ? <a className="hover:underline" href="/app/apps">{c.app}</a> : c.name === "kite-proxy" ? <span className="text-muted-foreground">kite proxy</span> : c.project ? <span className="text-muted-foreground">{c.project}</span> : <span className="text-muted-foreground">–</span>,
                      c.cpu == null ? "–" : `${c.cpu.toFixed(1)}%`,
                      bytes(c.memory_bytes),
                      canManage && up ? <Actions of={c.name} items={[["Logs", () => onLogs(c)], ...(c.state === "running" ? [["Restart", () => onAct(s, c, "restart")], ["Stop", () => onAct(s, c, "stop")]] as [string, () => void][] : [["Start", () => onAct(s, c, "start")]] as [string, () => void][]), ["Remove", () => onAct(s, c, "remove")]]} /> : null,
                    ],
                  }))} />
              )}
            </Section>
          </>
        )}
      </CardContent>
    </Card>
  );
}

consolePage("servers", Servers);
