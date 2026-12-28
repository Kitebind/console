import React, { useCallback, useEffect, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { api, errorOf, Tenant } from "../api";
import { consolePage, PageProps, viewOnly } from "../shell";
import { Actions, ask, Field, Form, Mono, Msg, Note, Page, Pick, Section, Side, State, Table, Tone } from "../ui";

type Policy = { id: string; name: string; priority: number; match: Record<string, any>; action: string; status: number; enabled: boolean; private_ip_mode?: string };
type RL = { id: string; name: string; match: Record<string, any>; limit_count: number; window_seconds: number; enabled: boolean };
const ACTION: Record<string, string> = { block: "Block", allow: "Allow", challenge: "Bot check", log: "Log only" };
const TONE: Record<string, Tone> = { block: "stop", allow: "go", challenge: "look", log: "" };
const applies = (x: Record<string, any>) => [x.method && x.method !== "ANY" ? x.method : "", `${x.host || "any host"}${x.path_prefix || ""}`].filter(Boolean).join(" ");
function matchFrom(f: FormData, old: Record<string, any> = {}) {
  const out: Record<string, any> = { ...old }; // keep keys this form does not show
  for (const [k, field] of [["host", "host"], ["path_prefix", "prefix"], ["method", "method"]]) {
    const v = String(f.get(field) || "").trim();
    if (v && v !== "ANY") out[k] = k === "host" ? v.toLowerCase() : v; else delete out[k];
  }
  return out;
}
function MatchFields({ m }: { m: Record<string, any> }) {
  return (
    <>
      <Field label="Host" hint="Leave empty for every host. *.example.com also works."><Input name="host" defaultValue={m.host || ""} placeholder="example.com" /></Field>
      <Field label="Path starts with" hint="Leave empty for every path."><Input name="prefix" defaultValue={m.path_prefix || ""} placeholder="/admin" pattern="/.*" title="Start with a slash" /></Field>
      <Field label="Method"><Pick name="method" defaultValue={m.method || "ANY"} options={[...new Set<string>(["ANY", "GET", "POST", "PUT", "PATCH", "DELETE", m.method || "ANY"])].map((x) => [x, x === "ANY" ? "Any" : x])} /></Field>
    </>
  );
}

function Rules({ tenant, canManage }: PageProps) {
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [limits, setLimits] = useState<RL[]>([]);
  const [m, setM] = useState<Note>(null);
  const [edit, setEdit] = useState<{ kind: "policy"; item?: Policy } | { kind: "limit"; item?: RL } | null>(null);
  const load = useCallback(async () => {
    const [p, l] = await Promise.all([api("GET", `/api/v1/tenants/${tenant.id}/policies`), api("GET", `/api/v1/tenants/${tenant.id}/rate-limits`)]);
    if (!p.ok || !l.ok) return setM({ text: errorOf(p.ok ? l : p), ok: false });
    setPolicies(p.items); setLimits(l.items);
  }, [tenant.id]);
  useEffect(() => { load(); }, [load]);

  async function starter() {
    const r = await api("POST", `/api/v1/tenants/${tenant.id}/starter-rules`, {});
    setM(r.ok ? { text: r.added ? `Added ${r.added} starter rule${r.added === 1 ? "" : "s"}.` : "Starter rules are already in place.", ok: true } : { text: errorOf(r), ok: false });
    if (r.ok) load();
  }
  async function change(method: string, path: string, body: unknown, text: string) {
    const r = await api(method, path, body);
    setM(r.ok ? { text, ok: true } : { text: errorOf(r), ok: false });
    if (r.ok) load();
    return r.ok ? null : errorOf(r);
  }
  const controls = (kind: "policies" | "rate-limits", x: Policy | RL, open: () => void) => canManage && (
    <Actions of={x.name} items={[
      ["Edit", open],
      [x.enabled ? "Pause" : "Resume", () => change("PATCH", `/api/v1/${kind}/${x.id}`, { enabled: !x.enabled }, x.enabled ? `Paused “${x.name}”.` : `“${x.name}” is live.`)],
      ["Delete", async () => { if (await ask(`Delete “${x.name}”?`, "Agents stop applying it within about 5 seconds.", "Delete")) change("DELETE", `/api/v1/${kind}/${x.id}`, undefined, `Deleted “${x.name}”.`); }],
    ]} />
  );
  const name = (x: Policy | RL) => <span className="flex flex-wrap items-center gap-2"><b className="font-medium">{x.name}</b>{!x.enabled && <Badge variant="secondary">Paused</Badge>}</span>;
  return (
    <Page title="Rules" note={m} lead={<>Your own decisions, checked before the firewall. The lowest order number goes first and the first match wins.{viewOnly(canManage)}</>}
      action={canManage && <><Button variant="outline" onClick={starter} title="Blocks /.env, /.git, /wp-login.php, /xmlrpc.php and /phpmyadmin, and adds a login rate limit">Add starter rules</Button><Button onClick={() => setEdit({ kind: "policy" })}>Add rule</Button></>}>
      {policies && (
        <>
          <Section title="Access rules">
            <Table cols={["Rule", "Then", "Applies to", "Order", ""]} empty="No access rules. Add one to close an admin area or let a partner through."
              rows={policies.map((p) => ({ key: p.id, cells: [name(p), <State tone={TONE[p.action]}>{ACTION[p.action]}</State>, <Mono>{applies(p.match)}</Mono>, p.priority, controls("policies", p, () => setEdit({ kind: "policy", item: p }))] }))} />
          </Section>
          <div id="limits">
            <Section title="Rate limits" action={canManage && <Button variant="outline" onClick={() => setEdit({ kind: "limit" })}>Add limit</Button>}>
              <Table cols={["Limit", "Allowed", "Applies to", ""]} empty="No rate limits. Add one to slow down password guessing."
                rows={limits.map((l) => ({ key: l.id, cells: [name(l), `${l.limit_count} per ${l.window_seconds === 60 ? "minute" : `${l.window_seconds} s`}`, <Mono>{applies(l.match)}</Mono>, controls("rate-limits", l, () => setEdit({ kind: "limit", item: l }))] }))} />
            </Section>
          </div>
        </>
      )}
      {edit?.kind === "policy" && <PolicyForm tenant={tenant} item={edit.item} save={change} onClose={() => setEdit(null)} />}
      {edit?.kind === "limit" && <LimitForm tenant={tenant} item={edit.item} save={change} onClose={() => setEdit(null)} />}
    </Page>
  );
}
type Save = (method: string, path: string, body: unknown, text: string) => Promise<string | null>;
function useSave(onClose: () => void, run: (f: FormData) => Promise<string | null>) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Note>(null);
  return { busy, err, onSubmit: async (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); const e2 = await run(f); setBusy(false); if (e2) setErr({ text: e2, ok: false }); else onClose(); } };
}
function PolicyForm({ tenant, item, save, onClose }: { tenant: Tenant; item?: Policy; save: Save; onClose: () => void }) {
  const { busy, err, onSubmit } = useSave(onClose, (f) => save(item ? "PATCH" : "POST", item ? `/api/v1/policies/${item.id}` : `/api/v1/tenants/${tenant.id}/policies`, {
    name: f.get("name"), action: f.get("action"), priority: Number(f.get("priority")), status: item?.status ?? 403, match: matchFrom(f, item?.match), private_ip_mode: f.get("private_ip_mode"),
  }, `Saved “${f.get("name")}”.`));
  return (
    <Side title={item ? "Edit rule" : "Add rule"} onClose={onClose}>
      <Form onSubmit={onSubmit}>
        <Field label="Name"><Input name="name" required maxLength={100} defaultValue={item?.name} placeholder="Close the admin area" /></Field>
        <Field label="Action" hint="Bot check needs a site on the Bot check page that covers this host."><Pick name="action" defaultValue={item?.action || "block"} options={Object.entries(ACTION)} /></Field>
        <MatchFields m={item?.match || {}} />
        <Collapsible>
          <CollapsibleTrigger asChild><Button type="button" variant="ghost" size="sm" className="group -ml-3">More options<ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" /></Button></CollapsibleTrigger>
          {/* stays mounted, so its values are always part of the form */}
          <CollapsibleContent forceMount className="grid gap-5 pt-3 data-[state=closed]:hidden">
          <Field label="Order" hint="Lower numbers are checked first."><Input name="priority" type="number" required defaultValue={item?.priority ?? 100} /></Field>
          <Field label="Visitors on a private network" hint="Applies to addresses like 10.x and 192.168.x."><Pick name="private_ip_mode" defaultValue={item?.private_ip_mode || "inherit"}
            options={[["inherit", "Use the default"], ["enforce_waf", "Enforce the rule"], ["audit", "Log only"], ["rate_limit_only", "Rate limits only"], ["bypass", "Skip the rule"]]} /></Field>
          </CollapsibleContent>
        </Collapsible>
        <Msg m={err} />
        <Button disabled={busy}>Save rule</Button>
      </Form>
    </Side>
  );
}
function LimitForm({ tenant, item, save, onClose }: { tenant: Tenant; item?: RL; save: Save; onClose: () => void }) {
  const { busy, err, onSubmit } = useSave(onClose, (f) => save(item ? "PATCH" : "POST", item ? `/api/v1/rate-limits/${item.id}` : `/api/v1/tenants/${tenant.id}/rate-limits`, {
    name: f.get("name"), limit_count: Number(f.get("count")), window_seconds: Number(f.get("window")), match: matchFrom(f, item?.match),
  }, `Saved “${f.get("name")}”.`));
  return (
    <Side title={item ? "Edit limit" : "Add limit"} onClose={onClose}>
      <Form onSubmit={onSubmit}>
        <Field label="Name"><Input name="name" required maxLength={100} defaultValue={item?.name} placeholder="Sign-in attempts" /></Field>
        <div className="grid grid-cols-2 items-end gap-4">
          <Field label="Requests allowed"><Input name="count" type="number" min={1} required defaultValue={item?.limit_count ?? 20} /></Field>
          <Field label="Every (seconds)"><Input name="window" type="number" min={1} required defaultValue={item?.window_seconds ?? 60} /></Field>
        </div>
        <MatchFields m={item?.match || {}} />
        <Msg m={err} />
        <Button disabled={busy}>Save limit</Button>
      </Form>
    </Side>
  );
}

consolePage("rules", Rules);
