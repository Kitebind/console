import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorOf } from "../api";
import { consolePage, PageProps, viewOnly } from "../shell";
import { Actions, ask, Field, Form, Mono, Msg, Muted, Note, Page, Section, Side, State, Table } from "../ui";

type Site = { id: string; host: string; upstream: string; exempt: string[]; listen: string; enabled: boolean };
type Draft = { host: string; upstream: string; exempt: string; listen: string };

function Sites({ tenant, canManage }: PageProps) {
  const [items, setItems] = useState<Site[] | null>(null);
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);

  const load = useCallback(async () => {
    const r = await api("GET", `/api/v1/tenants/${tenant.id}/sites`);
    if (r.ok) setItems(r.items); else setM({ text: errorOf(r), ok: false });
  }, [tenant.id]);
  useEffect(() => { load(); }, [load]);

  async function save(d: Draft, id?: string) {
    setBusy(true);
    const body = { host: d.host.trim().toLowerCase(), upstream: d.upstream.trim(), exempt: d.exempt, listen: d.listen.trim() || "127.0.0.1:9320" };
    const r = id ? await api("PATCH", `/api/v1/sites/${id}`, body) : await api("POST", `/api/v1/tenants/${tenant.id}/sites`, body);
    setBusy(false);
    if (!r.ok) return errorOf(r);
    setOpen(false); setEditing(null);
    setM({ text: id ? `Updated ${r.item.host}. The agent applies it within about 5 seconds.` : `Added ${r.item.host}. The agent puts the check in front of it within about 5 seconds.`, ok: true });
    load();
    return "";
  }

  async function remove(s: Site) {
    if (!(await ask(`Remove ${s.host}?`, "The agent deletes its proxy config for this site and reloads Caddy.", "Remove"))) return;
    const r = await api("DELETE", `/api/v1/sites/${s.id}`);
    setM(r.ok ? { text: `Removed ${s.host}.`, ok: true } : { text: errorOf(r), ok: false });
    load();
  }

  async function toggle(s: Site) {
    const r = await api("PATCH", `/api/v1/sites/${s.id}`, { enabled: !s.enabled });
    setM(r.ok ? { text: `${s.host} ${s.enabled ? "paused" : "resumed"}.`, ok: true } : { text: errorOf(r), ok: false });
    load();
  }

  return (
    <Page title="Sites" note={m} lead={<>The sites your servers protect. Add one here and the agent writes the proxy config itself.{viewOnly(canManage)}</>}
      action={canManage && <Button onClick={() => { setEditing(null); setOpen(true); }}>Add a site</Button>}>
        <Section title="Protected sites">
          {items && <Table cols={["Site", "Status", "Sends traffic to", "Paths not checked", ""]} empty="No sites yet. Add one and the agent puts the Kitebind check in front of it within seconds."
            rows={items.map((s) => ({
              key: s.id,
              cells: [
                <b className="font-medium">{s.host}</b>, <State tone={s.enabled ? "go" : ""}>{s.enabled ? "On" : "Paused"}</State>, <Mono>{s.upstream}</Mono>,
                s.exempt.length ? <Mono>{s.exempt.join(", ")}</Mono> : "None",
                canManage && <Actions of={s.host} items={[["Edit", () => { setEditing(s); setOpen(true); }], [s.enabled ? "Pause" : "Resume", () => toggle(s)], ["Remove", () => remove(s)]]} />,
              ],
            }))} />}
        </Section>
        <Section title="What happens after you save">
          <ol className="text-muted-foreground marker:text-foreground grid list-decimal gap-2 pl-5 text-sm">
            <li><span>The site goes into your signed rules.</span></li>
            <li><span>Every server running <code>kite serve</code> for this workspace picks it up in about 5 seconds.</span></li>
            <li><span>The agent writes the Caddy config, checks it and reloads. If Caddy rejects it, the previous config stays live.</span></li>
          </ol>
          <Muted>Sites you already wrote in your Caddyfile are left alone. Remove that block if you want the agent to manage it. To show visitors the bot check, add a <a className="text-foreground underline underline-offset-4" href="/app/rules">rule</a> for the site.</Muted>
        </Section>
      {open && <SiteDialog site={editing} busy={busy} onClose={() => { setOpen(false); setEditing(null); }} onSave={save} />}
    </Page>
  );
}

function SiteDialog({ site, busy, onClose, onSave }: { site: Site | null; busy: boolean; onClose: () => void; onSave: (d: Draft, id?: string) => Promise<string> }) {
  const [err, setErr] = useState<Note>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErr(null);
    const problem = await onSave({
      host: String(f.get("host") || ""), upstream: String(f.get("upstream") || ""),
      exempt: String(f.get("exempt") || ""), listen: String(f.get("listen") || "127.0.0.1:9320"),
    }, site?.id);
    if (problem) setErr({ text: problem, ok: false });
  }
  return (
    <Side title={site ? `Edit ${site.host}` : "Add a site"} onClose={onClose}>
      <Form onSubmit={submit}>
        <Field label="Domain" hint="The public hostname, e.g. shop.example.com or staging.example.com.">
          <Input name="host" required defaultValue={site?.host || ""} disabled={!!site} placeholder="shop.example.com" />
        </Field>
        <Field label="App address" hint="Where allowed requests go afterwards, as host:port on this server.">
          <Input name="upstream" required defaultValue={site?.upstream || ""} placeholder="127.0.0.1:3000" />
        </Field>
        <Field label="Paths the check skips" hint="Optional, comma-separated. For health checks and webhooks, which can't pass a bot check.">
          <Input name="exempt" defaultValue={(site?.exempt || []).join(", ")} placeholder="/healthz, /webhooks" />
        </Field>
        <Field label="Agent listen address" hint="Optional. Where the proxy asks the agent; keep the default unless you run several agents.">
          <Input name="listen" defaultValue={site?.listen || "127.0.0.1:9320"} placeholder="127.0.0.1:9320" />
        </Field>
        <Msg m={err} />
        <Button disabled={busy}>{site ? "Save changes" : "Add site"}</Button>
      </Form>
    </Side>
  );
}

consolePage("sites", Sites);
