import { useCallback, useEffect, useState } from "react";
import { consolePage } from "../shell";
import { Button } from "@/components/ui/button";
import { api, errorOf } from "../api";
import { Actions, ask, Code, Cols, Facts, Field, Mono, Muted, Note, Page, Pick, Section, State, Table } from "../ui";

/** Instance admins only. Every /api/v1/admin/* route enforces this on the server. */
function Admin() {
  const [d, setD] = useState<any>(null);
  const [m, setM] = useState<Note>(null);
  const [reset, setReset] = useState<{ email: string; url: string } | null>(null);
  const load = useCallback(async () => {
    const r = await api("GET", "/api/v1/admin/overview");
    if (r.ok) setD(r); else setM({ text: errorOf(r), ok: false });
  }, []);
  useEffect(() => { load(); }, [load]);
  async function rotate() {
    if (!(await ask("Rotate the signing key?", "Every agent rejects new rules until you pin the new public key on it.", "Rotate key"))) return;
    const r = await api("POST", "/api/v1/admin/signing-keys/rotate", {});
    setM(r.ok ? { text: `Rotated to ${r.key_id}. Pin the new public key on every agent.`, ok: true } : { text: errorOf(r), ok: false });
    load();
  }
  async function flag(u: any) {
    if (!(await ask(u.is_admin ? `Remove admin from ${u.email}?` : `Make ${u.email} an instance admin?`, u.is_admin ? "They keep access to their own workspaces." : "They will see and can change every workspace.", u.is_admin ? "Remove admin" : "Make admin"))) return;
    const r = await api("POST", `/api/v1/admin/users/${u.id}/flag`, { is_admin: !u.is_admin });
    if (!r.ok) setM({ text: errorOf(r), ok: false });
    load();
  }
  async function resetLink(u: any) {
    const r = await api("POST", `/api/v1/admin/users/${u.id}/reset-link`, {});
    if (r.ok) setReset({ email: u.email, url: r.link }); else setM({ text: errorOf(r), ok: false });
  }
  async function signups(v: string) {
    const r = await api("PUT", "/api/v1/admin/settings", { signups: v });
    setM(r.ok ? { text: v === "open" ? "Anyone who can reach this server can now create an account." : "New people now need an invite.", ok: true } : { text: errorOf(r), ok: false });
    load();
  }
  const EMAIL: Record<string, string> = { smtp: "Sent through your SMTP server", reloop: "Sent through Reloop", log: "Printed to the server log, not sent", off: "Not set up. Invite and reset links are shown here to copy" };
  const time = (t: string) => new Date(t).toLocaleString();
  return (
    <Page title="Admin" lead="Settings for this Kitebind server, across every workspace." note={m}>
      {d && (
        <>
          <Facts items={[["Workspaces", d.counts.tenants], ["Users", d.counts.users], ["Access rules", d.counts.policies], ["Rules version", d.bundle.version]]} />
          <Cols>
            <>
              <Section title="Users">
                <Table cols={["Email", "Access", "Address", ""]} empty="No users." rows={d.users.map((u: any) => ({ key: u.id, cells: [<b>{u.email}</b>, u.is_admin ? "Instance admin" : "User", <State tone={u.email_verified_at ? "go" : ""}>{u.email_verified_at ? "Verified" : "Not verified"}</State>, <Actions of={u.email} items={[["Reset link", () => resetLink(u)], [u.is_admin ? "Remove admin" : "Make admin", () => flag(u)]]} />] }))} />
                {reset && <>
                  <Muted>Send this to {reset.email}. It sets a new password, works once and expires in an hour.</Muted>
                  <Code label="Reset link">{reset.url}</Code>
                </>}
              </Section>
            </>
            <>
              <Section title="Server">
                <Field label="Who can create an account"><Pick value={d.settings.signups} onChange={signups} options={[["invite", "Only people who are invited"], ["open", "Anyone who can reach this server"]]} /></Field>
                <div className="grid gap-1 text-sm"><span className="font-medium">Email</span><Muted>{EMAIL[d.settings.email] || d.settings.email}</Muted></div>
              </Section>
            </>
          </Cols>
          <Section title="Recent email">
            <Table cols={["Time", "To", "Kind", "Status"]} empty="No email yet." rows={d.emails.map((e: any, i: number) => ({ key: String(i), cells: [time(e.created_at), e.to_email, e.kind.replace(/_/g, " "), e.status] }))} />
            </Section>
          <Section title="Recent agent reports">
            <Table cols={["Time", "Agent", "Workspace", "Metric"]} empty="No reports yet." rows={d.telemetry.map((t: any, i: number) => ({ key: String(i), cells: [time(t.received_at), t.agent_id || "Unknown", t.tenant_slug || "Unknown", <Mono>{t.metric} = {t.value}</Mono>] }))} />
            </Section>
          <Section title="Signing key" action={<Button variant="outline" onClick={rotate}>Rotate key</Button>}>
            <Muted>Agents only accept rules signed by <code>{d.key?.key_id}</code>.</Muted>
            <Code label="Public key">{(d.key?.public_key_pem || "").trim()}</Code>
          </Section>
        </>
      )}
    </Page>
  );
}

consolePage("admin", Admin);
