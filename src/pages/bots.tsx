import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorOf } from "../api";
import { consolePage, PageProps, viewOnly } from "../shell";
import { Actions, ask, Code, Cols, Field, Form, Mono, Msg, Muted, Note, Page, Section, Side, State, Table } from "../ui";

type Site = { id: string; name: string; site_key: string; domains: string[]; enabled: boolean; solved_24h: number };
function Bots({ tenant, canManage }: PageProps) {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [m, setM] = useState<Note>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [editErr, setEditErr] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState("");
  const [addErr, setAddErr] = useState<Note>(null);
  const load = useCallback(async () => {
    const r = await api("GET", `/api/v1/tenants/${tenant.id}/challenge-sites`);
    if (r.ok) setSites(r.items); else setM({ text: errorOf(r), ok: false });
  }, [tenant.id]);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("POST", `/api/v1/tenants/${tenant.id}/challenge-sites`, { name: f.get("name"), domains: f.get("domains") });
    setBusy(false);
    if (r.ok) { setAdding(false); setSecret(r.secret); setM(null); load(); } else setAddErr({ text: errorOf(r), ok: false });
  }
  async function saveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("PATCH", `/api/v1/challenge-sites/${editing.id}`, { name: f.get("name"), domains: f.get("domains") });
    setBusy(false);
    if (!r.ok) { setEditErr({ text: errorOf(r), ok: false }); return; }
    setEditing(null);
    setM({ text: `Saved “${r.item.name}”. The agent picks up domain changes within about 5 seconds.`, ok: true });
    load();
  }
  async function toggleEnabled(s: Site) {
    const r = await api("PATCH", `/api/v1/challenge-sites/${s.id}`, { enabled: !s.enabled });
    setM(r.ok ? { text: `${s.name} ${s.enabled ? "paused" : "resumed"}.`, ok: true } : { text: errorOf(r), ok: false });
    load();
  }
  async function rotate(s: Site) {
    if (!(await ask(`Replace the secret for “${s.name}”?`, "The old one stops working right away.", "Replace secret"))) return;
    const r = await api("POST", `/api/v1/challenge-sites/${s.id}/rotate-secret`);
    if (r.ok) setSecret(r.secret); else setM({ text: errorOf(r), ok: false });
  }
  async function remove(s: Site) {
    if (!(await ask(`Delete “${s.name}”?`, "Forms that use it will stop accepting visitors.", "Delete"))) return;
    const r = await api("DELETE", `/api/v1/challenge-sites/${s.id}`);
    setM(r.ok ? { text: `Deleted “${s.name}”.`, ok: true } : { text: errorOf(r), ok: false }); load();
  }
  const o = window.location.origin;
  const key = sites?.[0]?.site_key || "YOUR_SITE_KEY";
  return (
    <Page title="Bot check" note={m} lead={<>A quiet check for your forms. Visitors tick a box while their browser solves a small puzzle. No images, no tracking.{viewOnly(canManage)}</>}
      action={canManage && <Button onClick={() => { setAddErr(null); setAdding(true); }}>Add site</Button>}>
      <Section title="Your sites">
        {sites && <Table cols={["Site", "Status", "Site key", "Passed, 24 h", ""]} empty="No sites yet. Add one to get a site key and a secret."
          rows={sites.map((s) => ({ key: s.id, cells: [
            <div className="grid gap-0.5"><b className="font-medium">{s.name}</b><span className="text-muted-foreground text-[13px]">{s.domains.join(", ")}</span></div>, <State tone={s.enabled ? "go" : ""}>{s.enabled ? "On" : "Paused"}</State>, <Mono>{s.site_key}</Mono>, s.solved_24h.toLocaleString(),
            canManage && <Actions of={s.name} items={[["Edit", () => { setEditErr(null); setEditing(s); }], [s.enabled ? "Pause" : "Resume", () => toggleEnabled(s)], ["New secret", () => rotate(s)], ["Delete", () => remove(s)]]} />] }))} />}
      </Section>
      <Cols half>
        <Section title="Add it to your form">
          <Muted>Put this where the box should appear, inside the form.</Muted>
          <Code label="Page">{`<script src="${o}/challenge/v1/api.js" async></script>\n<div class="kb-challenge" data-sitekey="${key}"></div>`}</Code>
        </Section>
        <Section title="Confirm it on your server">
          <Muted>The form sends <code>kb-challenge-response</code>. Accept the form only if <code>success</code> is true. Each response works once, for 5 minutes.</Muted>
          <Code label="Server">{`curl ${o}/v1/challenge/siteverify \\\n  -d "secret=$KITEBIND_CHALLENGE_SECRET" \\\n  -d "response=$FORM_RESPONSE"`}</Code>
        </Section>
      </Cols>
      <Muted>This makes automated abuse slow and expensive. It cannot prove someone is human, so keep rate limits on sensitive forms.</Muted>
      {adding && (
        <Side title="Add site" onClose={() => setAdding(false)}>
          <Form onSubmit={add}>
            <Field label="Name"><Input name="name" required maxLength={100} placeholder="Sign-up form" /></Field>
            <Field label="Domains" hint="Separate with commas. Subdomains are included."><Input name="domains" required placeholder="example.com" /></Field>
            <Msg m={addErr} />
            <Button disabled={busy}>Add site</Button>
          </Form>
        </Side>
      )}
      {editing && (
        <Side title={`Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <Form onSubmit={saveEdit}>
            <Field label="Name"><Input name="name" required maxLength={100} defaultValue={editing.name} /></Field>
            <Field label="Domains" hint="Separate with commas. Subdomains are included. The agent uses this key for these hosts only."><Input name="domains" required defaultValue={editing.domains.join(", ")} /></Field>
            <Msg m={editErr} />
            <Button disabled={busy}>Save changes</Button>
          </Form>
        </Side>
      )}
      {secret && (
        <Side title="Save your secret" onClose={() => setSecret("")}>
          <Muted>Copy it to your server now. It won't be shown again, and it must never appear in a web page.</Muted>
          <Code label="Secret">{secret}</Code>
        </Side>
      )}
    </Page>
  );
}

consolePage("bots", Bots);
