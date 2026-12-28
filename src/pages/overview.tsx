import { useEffect, useState } from "react";
import { CircleCheckIcon, CircleIcon, GlobeIcon, ListChecksIcon, LucideIcon, ShieldCheckIcon, TimerIcon } from "lucide-react";
import { cn } from "cn";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { api, errorOf } from "../api";
import { consolePage, Loading, PageProps } from "../shell";
import { age, ago, Cols, Empty, Facts, Muted, Note, Page, Section } from "../ui";

const MODE: Record<string, string> = { off: "Off", monitor: "Watching", block: "Blocking" };
/** The title is the answer: is anything being checked right now? */
function verdict(s: any): [string, string] {
  if (!s.last_report) return ["Nothing is being checked yet", "Your rules only take effect once the agent runs on your server."];
  if (age(s.last_report) > 600) return [`The agent went quiet ${ago(s.last_report)}`, "Agents report every minute. Check that kite serve is running on your server."];
  if (s.waf.mode === "block") return ["Attacks are being blocked", `The agent last reported ${ago(s.last_report)}.`];
  if (s.waf.mode === "monitor") return ["Attacks are logged, not blocked", "Switch the firewall to Block when the log looks right."];
  return ["The firewall is off", "The agent is running and applies your own rules, but doesn't look for attacks."];
}

function Overview({ tenant }: PageProps) {
  const [s, setS] = useState<any>(null);
  const [m, setM] = useState<Note>(null);
  const [activity, setActivity] = useState<any[]>([]);
  useEffect(() => { api("GET", `/api/v1/tenants/${tenant.id}/summary`).then((r) => (r.ok ? setS(r) : setM({ text: errorOf(r), ok: false }))); }, [tenant.id]);
  useEffect(() => { api("GET", `/api/v1/tenants/${tenant.id}/activity`).then((r) => { if (r.ok) setActivity(r.items || []); }); }, [tenant.id]);
  if (!s) return <Page title="Overview" note={m}>{!m && <Loading />}</Page>;
  const [title, lead] = verdict(s);
  const agents = s.agents || [];
  const steps = [
    { done: !!s.last_report, title: "Install the agent on your server", text: "It fetches your signed rules and checks each request there.", href: "/app/agents#install", cta: "Show commands" },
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
  const attacks = s.hits_24h.reduce((n: number, h: any) => n + h.count, 0);
  const top = Math.max(1, ...s.hits_24h.map((h: any) => h.count));
  const online = agents.filter((a: any) => age(a.last_seen) <= 600).length;
  const share = s.requests_24h ? `${((s.blocked_24h / s.requests_24h) * 100).toFixed(1)}% of requests` : "No traffic yet";
  return (
    <Page title={title} lead={lead} note={m} action={<Button variant="outline" asChild><a href="/app/agents#install">Install an agent</a></Button>}>
      <Facts items={[["Requests", s.requests_24h, "Last 24 hours", s.hours.map((h: Hour) => h.total)], ["Blocked", s.blocked_24h, share, s.hours.map((h: Hour) => h.blocked)], ["Attacks found", attacks, "By the firewall"], ["Agents online", online, agents.length ? `Last report ${ago(s.last_report)}` : "None installed"]]} />
      <Cols>
        <>
          <Section title="Traffic, last 24 hours">
            {s.requests_24h > 0 ? <Traffic hours={s.hours} /> : <Empty>Traffic shows up here about a minute after your agent handles its first request.</Empty>}
          </Section>
          <Section title="How each request is checked">
            <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stages.map(([Icon, name, text, href, on], i) => (
              <li key={name}><a href={href} className="hover:bg-accent grid gap-1 rounded-lg border p-4 text-sm transition-colors"><span className="mb-1 flex items-center justify-between"><Icon className={cn("size-5", on ? "text-primary" : "text-muted-foreground")} /><span className="text-muted-foreground text-xs tabular-nums">{i + 1}</span></span><b className="font-medium">{name}</b><span className="text-muted-foreground">{text}</span></a></li>
            ))}</ol>
          </Section>
          <Section title="Attacks seen in the last 24 hours">
            {s.hits_24h.length ? (
              <>
                <ul className="grid gap-3 text-sm">{s.hits_24h.map((h: any) => (
                  <li key={h.group} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 max-sm:grid-cols-[1fr_auto]"><span>{h.group}</span><span className="max-sm:order-last max-sm:col-span-2"><span className="bg-chart-2 block h-2.5 min-w-1 rounded-r" style={{ width: `${(h.count / top) * 100}%` }} /></span><span className="text-right tabular-nums">{h.count.toLocaleString()}</span></li>
                ))}</ul>
                {s.watched_24h > 0 && <Muted>{s.watched_24h.toLocaleString()} {s.watched_24h === 1 ? "was" : "were"} let through because the firewall was only watching.</Muted>}
              </>
            ) : <Empty>{s.waf.mode === "off" ? "The firewall is off, so attacks are not counted." : "None so far."}</Empty>}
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

type Hour = { start: string; total: number; blocked: number };
const SERIES = { pass: { label: "Let through", color: "var(--chart-1)" }, blocked: { label: "Blocked", color: "var(--chart-2)" } } satisfies ChartConfig;
const clock = (t: string | number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const compact = new Intl.NumberFormat("en", { notation: "compact" });
/** One column per hour, blocked stacked on what was let through. Hover, tap or use the arrow keys to read a column. */
function Traffic({ hours }: { hours: Hour[] }) {
  const data = hours.map((h) => ({ start: h.start, pass: Math.max(0, h.total - h.blocked), blocked: h.blocked }));
  return (
    <ChartContainer config={SERIES} className="aspect-auto h-60 w-full tabular-nums" role="group" aria-label="Requests per hour">
      <BarChart accessibilityLayer data={data} margin={{ left: 0, right: 0, top: 8 }} maxBarSize={24}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="start" tickFormatter={clock} tickLine={false} axisLine={false} tickMargin={8} minTickGap={40} />
        <YAxis width={40} tickFormatter={(n) => compact.format(n)} tickLine={false} axisLine={false} allowDecimals={false} tickCount={4} />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => { const t = p?.[0]?.payload?.start; return t ? `${clock(t)} to ${clock(new Date(t).getTime() + 36e5)}` : ""; }} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="pass" stackId="a" fill="var(--color-pass)" stroke="var(--card)" isAnimationActive={false} />
        <Bar dataKey="blocked" stackId="a" fill="var(--color-blocked)" stroke="var(--card)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

consolePage("overview", Overview);
