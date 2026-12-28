import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { api, errorOf, useInstance } from "../api";
import { consolePage, PageProps } from "../shell";
import { Actions, ask, Code, Cols, Field, Form, Muted, Note, Page, Pick, Section, Side, Table } from "../ui";

type Member = { id: string; email: string; role: string; created_at: string };
type Invite = { id: string; email: string; meta: { role?: string }; expires_at: string; used_at: string | null };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function Team({ tenant, canManage, me }: PageProps) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [m, setM] = useState<Note>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const inst = useInstance();
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api("GET", `/api/v1/tenants/${tenant.id}/members`), api("GET", `/api/v1/tenants/${tenant.id}/invites`)]);
    if (!a.ok || !b.ok) return setM({ text: errorOf(a.ok ? b : a), ok: false });
    setMembers(a.items); setInvites(b.items.filter((i: Invite) => !i.used_at && new Date(i.expires_at) > new Date()));
  }, [tenant.id]);
  useEffect(() => { load(); }, [load]);
  async function invite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("POST", `/api/v1/tenants/${tenant.id}/invites`, { email: f.get("email"), role: f.get("role") });
    setBusy(false); setOpen(false);
    setLink(r.ok && r.link ? { email: String(f.get("email")), url: r.link } : null);
    setM(!r.ok ? { text: errorOf(r), ok: false } : r.emailed ? { text: `Invite sent to ${f.get("email")}.`, ok: true }
      : r.mode === "off" ? null : { text: "The email could not be sent, so pass the link below on yourself.", ok: false });
    load();
  }
  async function renameWorkspace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("PATCH", `/api/v1/tenants/${tenant.id}`, { name: f.get("name") });
    setBusy(false);
    setM(r.ok ? { text: "Workspace renamed.", ok: true } : { text: errorOf(r), ok: false });
    if (r.ok) load();
  }
  async function deleteWorkspace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (String(f.get("confirm") || "").trim() !== tenant.slug) { setM({ text: `Type the slug (${tenant.slug}) to confirm.`, ok: false }); return; }
    setBusy(true);
    const r = await api("DELETE", `/api/v1/tenants/${tenant.id}`, { confirm: String(f.get("confirm")).trim() });
    setBusy(false);
    if (r.ok) { window.location.assign("/app/overview"); return; }
    setM({ text: errorOf(r), ok: false });
  }
  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = e.currentTarget as HTMLFormElement;
    const f = new FormData(el);
    if (String(f.get("next") || "") !== String(f.get("again") || "")) { setM({ text: "The new passwords do not match.", ok: false }); return; }
    setBusy(true);
    const r = await api("POST", "/api/v1/auth/password", { current: f.get("current"), next: f.get("next") });
    setBusy(false);
    if (r.ok) { el.reset(); setM({ text: "Password changed. Other devices have been signed out.", ok: true }); }
    else setM({ text: errorOf(r), ok: false });
  }
  const isOwner = tenant.role === "owner" || me.user.is_admin;
  async function remove(x: Member) {
    const self = x.id === me.user.id;
    if (!(await ask(self ? `Leave ${tenant.name}?` : `Remove ${x.email}?`, `${self ? "You" : "They"} lose access right away. Invites ${self ? "you" : "they"} sent stop working too.`, self ? "Leave" : "Remove"))) return;
    const r = await api("DELETE", `/api/v1/tenants/${tenant.id}/members/${x.id}`);
    if (r.ok && self) { window.location.assign("/app/overview"); return; }
    setM(r.ok ? { text: `Removed ${x.email}.`, ok: true } : { text: errorOf(r), ok: false }); load();
  }
  async function revoke(i: Invite) {
    const r = await api("DELETE", `/api/v1/invites/${i.id}`);
    setM(r.ok ? { text: `Revoked the invite for ${i.email}.`, ok: true } : { text: errorOf(r), ok: false }); load();
  }
  return (
    <Page title="Team" note={m} lead={<>People who can see or change {tenant.name}.</>} action={canManage && <Button onClick={() => setOpen(true)}>Invite someone</Button>}>
      <Cols>
        <>
          <Section title="Members">
            {members && <Table cols={["Person", "Role", "Since", ""]} empty="No members." rows={members.map((x) => ({ key: x.id, cells: [<b className="font-medium">{x.email}</b>, cap(x.role), new Date(x.created_at).toLocaleDateString(), (x.id === me.user.id || (canManage && (x.role !== "owner" || isOwner))) && <Actions of={x.email} items={[[x.id === me.user.id ? "Leave" : "Remove", () => remove(x)]]} />] }))} />}
          </Section>
          {link && (
            <Section title={`Invite link for ${link.email}`} action={<Button variant="ghost" size="sm" onClick={() => setLink(null)}>Done</Button>}>
              <Muted>Send this to {link.email} yourself. It works once and expires in 7 days. It isn't shown again.</Muted>
              <Code label="Invite link">{link.url}</Code>
            </Section>
          )}
          {invites.length > 0 && (
            <Section title="Waiting to join">
              <Table cols={["Person", "Role", "Invite expires", ""]} empty="" rows={invites.map((i) => ({ key: i.id, cells: [<b className="font-medium">{i.email}</b>, cap(i.meta?.role || "member"), new Date(i.expires_at).toLocaleDateString(), canManage && <Actions of={i.email} items={[["Revoke", () => revoke(i)]]} />] }))} />
            </Section>
          )}
        </>
        <>
          {canManage && (
            <Section title="Workspace">
              <Form onSubmit={renameWorkspace}>
                <Field label="Name"><Input name="name" required maxLength={80} defaultValue={tenant.name} key={tenant.name} /></Field>
                <Button variant="outline" disabled={busy}>Rename</Button>
              </Form>
              {isOwner && (
                <Collapsible className="grid gap-4 border-t pt-4">
                  <CollapsibleTrigger asChild><Button type="button" variant="ghost" size="sm" className="text-destructive -ml-3 justify-self-start">Delete this workspace</Button></CollapsibleTrigger>
                  <CollapsibleContent className="grid gap-4">
                  <Muted>Deletes its rules, sites, agent keys, invites and memberships. This cannot be undone.</Muted>
                  <Form onSubmit={deleteWorkspace}>
                    <Field label={`Type "${tenant.slug}" to confirm`}><Input name="confirm" required autoComplete="off" /></Field>
                    <Button variant="destructive" disabled={busy}>Delete workspace</Button>
                  </Form>
                  </CollapsibleContent>
                </Collapsible>
              )}
            </Section>
          )}
          <div id="password"><Section title="Your password">
            <Form onSubmit={changePassword}>
              <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
              <Field label="New password" hint="At least 10 characters."><Input name="next" type="password" autoComplete="new-password" minLength={10} required /></Field>
              <Field label="Repeat new password"><Input name="again" type="password" autoComplete="new-password" minLength={10} required /></Field>
              <Button variant="outline" disabled={busy}>Change password</Button>
            </Form>
          </Section></div>
        </>
      </Cols>
      {open && (
        <Side title="Invite someone" onClose={() => setOpen(false)}>
          <Form onSubmit={invite}>
            <Field label="Email"><Input name="email" type="email" required /></Field>
            <Field label="Role" hint="Members can view. Admins can change everything except owners."><Pick name="role" defaultValue="member" options={[["member", "Member"], ["admin", "Admin"], ...(isOwner ? [["owner", "Owner"] as [string, string]] : [])]} /></Field>
            <Button disabled={busy}>{inst && !inst.email ? "Create invite link" : "Send invite"}</Button>
          </Form>
        </Side>
      )}
    </Page>
  );
}

consolePage("team", Team);
