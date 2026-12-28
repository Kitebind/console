import { useEffect, useState } from "react";
import { CircleCheckIcon, CircleIcon, GlobeIcon, ListChecksIcon, LucideIcon, ShieldCheckIcon, TimerIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { api, errorOf } from "../api";
import { App, appState, serverName, url, useServers } from "../docker";
import { consolePage, Loading, PageProps } from "../shell";
import { age, ago, Cols, Empty, Facts, Muted, Note, Page, Section, State } from "../ui";

const MODE: Record<string, string> = { off: "Off", monitor: "Watching", block: "Blocking" };
/** The title is the state of what the workspace runs: servers connected, apps deployed and working. */
function verdict(s: any, installed: boolean): [string, string] {
  if (!installed) return ["Let's get your first server online", "Install the agent on your server — apps, servers and activity show up here."];
  const checked = s.last_report ? `Last check-in ${ago(s.last_report)}.` : "No recent check-in.";
  if (s.last_report && age(s.last_report) > 600) return [`Your agent hasn't checked in ${ago(s.last_report)}`, "Agents check in every minute — make sure kite is running on your server."];
  const online = s.servers?.online ?? 0, total = s.servers?.total ?? 0;
  if (!total) return ["Connect a server", "Install the agent on a server to deploy apps to it and protect its sites from the console."];
  if (!online) return ["No server is online", `None of the ${total} connected server${total === 1 ? "" : "s"} is reporting right now. Check that kite-manager, kite-serve and kite-sync are running on it.`];
  const running = s.apps?.running ?? 0, failed = s.apps?.failed ?? 0;
  if (failed > 0) return [`${failed} app${failed === 1 ? " needs" : "s need"} attention`, `Open Apps to see what went wrong on the last deploy. ${checked}`];
  if (running > 0) return ["Your apps are running", `${running} app${running === 1 ? "" : "s"} running on ${online} server${online === 1 ? "" : "s"}. ${checked}`];
  return ["Your servers are ready", `${online} of ${total} server${total === 1 ? "" : "s"} online. Deploy an app from Templates, or protect a site with the firewall.`];
}

function Overview({ tenant }: PageProps) {
  const [s, setS] = useState<any>(null);
  const [m, setM] = useState<Note>(null);
  const [activity, setActivity] = useState<any[]>([]);
  const [apps, setApps] = useState<App[] | null>(null);
  const { servers } = useServers(tenant.id);
  useEffect(() => { api("GET", `/api/v1/tenants/${tenant.id}/summary`).then((r) => (r.ok ? setS(r) : setM({ text: errorOf(r), ok: false }))); }, [tenant.id]);
  useEffect(() => { api("GET", `/api/v1/tenants/${tenant.id}/activity`).then((r) => { if (r.ok) setActivity(r.items || []); }); }, [tenant.id]);
  useEffect(() => { api("GET", `/api/v1/tenants/${tenant.id}/apps`).then((r) => { if (r.ok) setApps(r.items || []); }); }, [tenant.id]);
  if (!s) return <Page title="Overview" note={m}>{!m && <Loading />}</Page>;
  // any sign of life counts as installed: a report, an agent key, or traffic already flowing
  const installed = !!s.last_report || s.agent_keys > 0 || s.requests_24h > 0;
  const [title, lead] = verdict(s, installed);
  const steps = [
    { done: installed, title: "Install the agent on your server", text: "It pulls your signed rules, protects your sites and reports activity here.", href: "/app/agents#install", cta: "Show commands" },
    { done: s.sites > 0, title: "Add a site", text: "The agent writes the proxy config and reloads Caddy.", href: "/app/sites", cta: "Add a site" },
    { done: s.waf.mode !== "off", title: "Turn on the firewall", text: "Start by watching. Nothing is blocked until you say so.", href: "/app/firewall", cta: "Open firewall" },
    { done: s.challenge_sites > 0, title: "Add a bot check", text: "Slows down scripted sign-ups without picture puzzles.", href: "/app/bots", cta: "Set up" },
  ];
  const left = steps.filter((x) => !x.done).length;
  const stages: [LucideIcon, string, string, string, boolean][] = [
    [ListChecksIcon, "Rules", s.policies ? `${s.policies} live` : "None yet", "/app/rules", s.policies > 0],
    [TimerIcon, "Rate limits", s.rate_limits ? `${s.rate_limits} live` : "None yet", "/app/rules#limits", s.rate_limits > 0],
    [ShieldCheckIcon, "Firewall", MODE[s.waf.mode], "/app/firewall", s.waf.mode !== "off"],
    [GlobeIcon, "Your sites", s.sites ? `${s.sites} protected` : "None yet", "/app/sites", s.sites > 0],
  ];
  const appsTotal = s.apps?.total ?? 0, appsRunning = s.apps?.running ?? 0, appsFailed = s.apps?.failed ?? 0;
  const srvOnline = s.servers?.online ?? 0, srvTotal = s.servers?.total ?? 0;
  return (
    <Page title={title} lead={lead} note={m} action={!installed ? <Button variant="outline" asChild><a href="/app/agents#install">Install an agent</a></Button> : undefined}>
      <Facts items={[
        ["Apps", appsTotal, appsTotal === 0 ? "None deployed yet" : appsFailed > 0 ? `${appsRunning} running, ${appsFailed} failed` : `${appsRunning} running`],
        ["Servers", srvOnline, srvTotal === 0 ? "None connected yet" : `of ${srvTotal} connected`],
        ["Sites", s.sites ?? 0, s.sites ? "Behind the firewall" : "None protected yet"],
        ["Bot checks", s.challenge_sites ?? 0, s.challenge_sites ? "Active" : "None set up yet"],
      ]} />
      <Cols>
        <>
          <Section title="Your apps" action={apps && apps.length > 0 ? <Button variant="outline" size="sm" asChild><a href="/app/templates">Deploy an app</a></Button> : undefined}>
            {!apps ? <Loading /> : apps.length === 0 ? (
              <Empty>No apps deployed yet. Pick one of 850+ templates or paste a compose file — kite starts it on your server.</Empty>
            ) : (
              <ul className="grid gap-3 text-sm">
                {apps.slice(0, 5).map((a) => {
                  const srv = (servers || []).find((x) => x.id === a.server_id);
                  const [tone, label] = appState(a, srv);
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3">
                      <span className="grid min-w-0">
                        <a className="truncate font-medium hover:underline" href={`/app/apps?app=${a.id}`}>{a.name}</a>
                        <span className="text-muted-foreground truncate text-[13px]">{serverName(srv)}{a.domains?.[0] ? ` · ${url(a.domains[0])}` : ""}</span>
                      </span>
                      <State tone={tone}>{label}</State>
                    </li>
                  );
                })}
                {apps.length > 5 && <li><a className="text-muted-foreground underline underline-offset-4" href="/app/apps">All {apps.length} apps</a></li>}
              </ul>
            )}
          </Section>
          <Section title="How each request is checked">
            <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stages.map(([Icon, name, text, href, on], i) => (
              <li key={name}><a href={href} className="hover:bg-accent grid gap-1 rounded-lg border p-4 text-sm transition-colors"><span className="mb-1 flex items-center justify-between"><Icon className={cn("size-5", on ? "text-primary" : "text-muted-foreground")} /><span className="text-muted-foreground text-xs tabular-nums">{i + 1}</span></span><b className="font-medium">{name}</b><span className="text-muted-foreground">{text}</span></a></li>
            ))}</ol>
          </Section>
        </>
        <>
          {left > 0 && (
            <Section title="Finish setting up" action={<span className="text-muted-foreground text-sm">{steps.length - left} of {steps.length} done</span>}>
              <ol className="grid gap-4 text-sm">{steps.map((x) => (
                <li key={x.title} className="flex gap-3">
                  {x.done ? <CircleCheckIcon role="img" aria-label="Done" className="text-success mt-0.5 size-4 shrink-0" /> : <CircleIcon aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />}
                  <div className="grid justify-items-start gap-1.5"><b className={cn("font-medium", x.done && "text-muted-foreground")}>{x.title}</b>{!x.done && <><span className="text-muted-foreground">{x.text}</span><Button variant="outline" size="sm" asChild><a href={x.href}>{x.cta}</a></Button></>}</div>
                </li>
              ))}</ol>
            </Section>
          )}
          <Section title="Recent changes">
            {activity.length ? <ul className="grid gap-3 text-sm">{activity.slice(0, 6).map((a: any) => <li key={a.id}>{a.text.charAt(0).toUpperCase() + a.text.slice(1)}<span className="text-muted-foreground block text-[13px] break-words">{a.actor}, {ago(a.created_at)}</span></li>)}</ul> : <Muted>No changes yet.</Muted>}
          </Section>
        </>
      </Cols>
    </Page>
  );
}

consolePage("overview", Overview);
