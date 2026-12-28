import React, { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "./api";
import { Actions, ask, Empty, Field, Form, Mono, Muted, Page, Pick, Section, State, Table } from "./ui";

type Conn = {
  id: string; zone_id: string; zone_name: string; zone_status: string; status: string; auth_method?: string;
  scopes: string[]; token_hint: string; last_sync_at: string | null; created_at: string;
  needs_reconnect?: boolean; token_expires_at?: string | null;
};
type AuditRow = {
  id: number; actor: string; action: string; dry_run: boolean; record_type?: string; record_name?: string;
  record_content?: string; proxied?: boolean; result: string; created_at: string;
};
type PlanStep = { action: string; type: string; name: string; content: string; proxied?: boolean };
type Pending = { id: string; zones: { id: string; name: string; status: string }[]; created_at: string };
type OAuthInfo = { configured: boolean; redirect_uri: string; scopes: string; pending: Pending[] };

export default function CloudflareSection({ tenantId, canManage }: { tenantId: string; canManage: boolean }) {
  const [conns, setConns] = useState<Conn[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [liveZones, setLiveZones] = useState<any[] | null>(null);
  const [oauth, setOauth] = useState<OAuthInfo>({ configured: false, redirect_uri: "", scopes: "", pending: [] });
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [proxied, setProxied] = useState(true);
  const [recordsText, setRecordsText] = useState("");
  const [plan, setPlan] = useState<PlanStep[] | null>(null);
  const [planDry, setPlanDry] = useState<boolean>(true);
  const [pendingSel, setPendingSel] = useState<Record<string, string>>({});
  const [tokenZones, setTokenZones] = useState<{ id: string; name: string; status: string }[] | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (!tenantId) return;
    const r = await api("GET", `/v1/integrations/cloudflare/status?tenant_id=${tenantId}${refresh ? "&refresh=1" : ""}`);
    if (!r.ok) { setMsg({ text: r.error || `Failed (${r.status})`, ok: false }); return; }
    setConns(r.connections || []);
    setAudit(r.audit || []);
    setOauth(r.oauth || { configured: false, redirect_uri: "", scopes: "", pending: [] });
    if (r.live_zones) setLiveZones(r.live_zones);
    if ((r.default_records_hint || []).length && !recordsText) {
      setRecordsText(r.default_records_hint.map((x: any) => `${x.type} ${x.name} ${x.content}`).join("\n"));
    }
  }, [tenantId, recordsText]);

  // callback landing banner (?cloudflare=connected|choose|error) — stripped from the URL afterwards
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const cfq = q.get("cloudflare");
    if (cfq === "connected") setMsg({ text: "Cloudflare connected via OAuth.", ok: true });
    else if (cfq === "choose") setMsg({ text: "OAuth complete — choose the zone to connect below.", ok: true });
    else if (cfq === "error") setMsg({ text: `Cloudflare OAuth failed: ${q.get("reason") || "unknown error"}`, ok: false });
    if (cfq) {
      q.delete("cloudflare"); q.delete("reason");
      const qs = q.toString();
      window.history.replaceState({}, "", window.location.pathname + (qs ? "?" + qs : ""));
    }
  }, []);
  useEffect(() => { setRecordsText(""); setPlan(null); setLiveZones(null); load(); }, [tenantId]);

  function parseRecords() {
    const out: { type: string; name: string; content: string }[] = [];
    for (const line of recordsText.split(/\r?\n/)) {
      const p = line.trim().split(/\s+/);
      if (p.length >= 3) out.push({ type: p[0].toUpperCase(), name: p[1], content: p.slice(2).join(" ") });
    }
    return out;
  }

  async function completePending(p: Pending) {
    const zoneId = pendingSel[p.id] || p.zones[0]?.id;
    if (!zoneId) return;
    setBusy(true);
    const r = await api("POST", "/v1/integrations/cloudflare/oauth/complete", { pending_id: p.id, zone_id: zoneId });
    setBusy(false);
    if (r.ok) { setMsg({ text: `Connected ${r.connection.zone_name} (${r.connection.status}).`, ok: true }); load(); }
    else setMsg({ text: r.error || "Could not complete OAuth connection", ok: false });
  }

  /** Without Cloudflare OAuth on this server, connect with an API token. The server keeps it encrypted and never shows it again. */
  async function connectToken(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("POST", "/v1/integrations/cloudflare/connect", { tenant_id: tenantId, token: f.get("token"), zone_id: f.get("zone") || undefined });
    setBusy(false);
    if (r.ok) { setTokenZones(null); setMsg({ text: `Connected ${r.connection.zone_name}.`, ok: true }); load(); }
    else if (r.code === "choose_zone") { setTokenZones(r.zones); setMsg(null); }
    else setMsg({ text: r.error || "Could not connect", ok: false });
  }

  async function sync(dry: boolean) {
    if (!conns[0]) return;
    setBusy(true);
    const recs = parseRecords();
    const r = await api("POST", "/v1/integrations/cloudflare/dns/sync", {
      connection_id: conns[0].id, tenant_id: tenantId, dry_run: dry, proxied, records: recs.length ? recs : undefined,
    });
    setBusy(false);
    if (r.ok || r.plan) {
      setPlan(r.plan || []); setPlanDry(!!r.dry_run);
      setMsg({ text: r.dry_run ? `Preview ready: ${r.plan.filter((x: PlanStep) => x.action !== "unchanged").length} change(s), ${r.plan.filter((x: PlanStep) => x.action === "unchanged").length} unchanged.` : `Applied: ${r.applied} change(s), ${r.failed} failed.`, ok: r.ok });
      load();
    } else {
      setMsg({ text: `${r.code === "scope_error" ? "Scope error: " : ""}${r.error || "Sync failed"}${r.detail ? " — " + r.detail : ""}`, ok: false });
    }
  }

  async function disconnect(id: string) {
    if (!(await ask("Disconnect this domain?", "Kitebind deletes its Cloudflare access. Your DNS records stay as they are.", "Disconnect"))) return;
    setBusy(true);
    const r = await api("DELETE", `/v1/integrations/cloudflare/disconnect?connection_id=${id}`, { connection_id: id });
    setBusy(false);
    if (r.ok) { setMsg({ text: "Disconnected; stored credentials deleted.", ok: true }); setPlan(null); load(); }
    else setMsg({ text: r.error || "Disconnect failed", ok: false });
  }

  const oauthStart = `/v1/integrations/cloudflare/oauth/start?tenant_id=${encodeURIComponent(tenantId)}`;

  const shown = (c: Conn) => (c.needs_reconnect || c.status === "expired" ? "Access expired" : c.status === "connected" ? "Connected" : c.status === "pending_zone" ? "Waiting for nameservers" : c.status === "scope_error" ? "Missing permission" : c.status === "auth_error" ? "Sign in again" : c.status);
  const expired = conns.filter((c) => c.needs_reconnect || c.status === "expired");
  return (
    <Page title="Domains" lead="Connect Cloudflare to manage DNS records from here." note={msg}
      action={canManage && oauth.configured && (conns.length === 0 ? <Button asChild><a href={oauthStart}>Connect with Cloudflare</a></Button> : expired.length > 0 && <Button asChild><a href={oauthStart}>Reconnect with Cloudflare</a></Button>)}>
      {expired.length > 0 && <Alert variant="destructive" role="status"><AlertDescription>Cloudflare access for {expired.map((c) => c.zone_name).join(", ")} has expired. DNS can't be read or changed until you reconnect.</AlertDescription></Alert>}
      {conns.length === 0 && (
        <Section title="Connected domains">
          {!canManage ? <Empty>No domain connected. Only owners and admins can connect one.</Empty>
            : oauth.configured ? <Empty>No domain connected. You approve access on Cloudflare and come straight back. There is no API key to paste.</Empty>
            : (
              <Form onSubmit={connectToken}>
                <Muted>Create an API token in Cloudflare (My Profile, API Tokens) with <b>Zone: Read</b> and <b>DNS: Edit</b> for your domain, and paste it here. It's stored encrypted and never shown again.</Muted>
                <Field label="Cloudflare API token"><Input name="token" type="password" autoComplete="off" required /></Field>
                {tokenZones && <Field label="Domain"><Pick name="zone" defaultValue={tokenZones[0]?.id} options={tokenZones.map((z) => [z.id, `${z.name} (${z.status})`])} /></Field>}
                <div><Button disabled={busy}>{tokenZones ? "Connect domain" : "Connect"}</Button></div>
              </Form>
            )}
        </Section>
      )}

      {canManage && oauth.pending.map((p) => (
        <Section key={p.id} title="Choose a domain to connect">
          <Form onSubmit={(e) => { e.preventDefault(); completePending(p); }}>
            <Pick aria-label="Domain" value={pendingSel[p.id] || p.zones[0]?.id || ""} onChange={(v) => setPendingSel({ ...pendingSel, [p.id]: v })} options={p.zones.map((z) => [z.id, `${z.name} (${z.status})`])} />
            <Button disabled={busy}>Connect domain</Button>
          </Form>
        </Section>
      ))}

      {conns.length > 0 && (
        <Section title="Connected domains" action={canManage && <Button variant="outline" disabled={busy} onClick={() => load(true)}>Refresh</Button>}>
          <Table cols={["Domain", "Status", "Last sync", ""]} empty="" rows={conns.map((c) => ({ key: c.id, cells: [
            <b className="font-medium">{c.zone_name}</b>, <State tone={c.needs_reconnect || /expired|error/.test(c.status) ? "stop" : c.status === "connected" ? "go" : "look"}>{shown(c)}</State>, c.last_sync_at ? new Date(c.last_sync_at).toLocaleString() : "Never",
            canManage && <Actions of={c.zone_name} items={[["Disconnect", () => { if (!busy) disconnect(c.id); }]]} />,
          ] }))} />
          {conns.some((c) => c.zone_status !== "active") && <Muted>Sync works once the domain's nameservers point to Cloudflare.</Muted>}
          {liveZones && <Muted>Cloudflare shares: {liveZones.map((z: any) => `${z.name} (${z.status})`).join(", ")}</Muted>}
        </Section>
      )}

      {conns.length > 0 && canManage && (
        <Section title={`DNS records for ${conns[0].zone_name}`}>
          <Form onSubmit={(e) => { e.preventDefault(); sync(true); }}>
            <Field label="Records to create or update" hint="One per line: type, name, value. Records you don't list are left alone.">
              <Textarea rows={4} className="font-mono" value={recordsText} onChange={(e) => { setRecordsText(e.target.value); setPlan(null); }} placeholder="A www 203.0.113.10" />
            </Field>
            <Label htmlFor="proxied" className="gap-3"><Checkbox id="proxied" checked={proxied} onCheckedChange={(on) => { setProxied(on === true); setPlan(null); }} />Send traffic through Cloudflare</Label>
            <div className="flex flex-wrap gap-2">
              <Button variant={plan && planDry ? "outline" : "default"} disabled={busy}>Preview changes</Button>
              {plan && planDry && plan.some((x) => x.action !== "unchanged") && <Button type="button" disabled={busy} onClick={() => sync(false)}>Apply changes</Button>}
            </div>
          </Form>
          {plan && plan.length > 0 && (
            <Table cols={[planDry ? "Will" : "Did", "Type", "Name", "Value", "Through Cloudflare"]} empty="" rows={plan.map((p, i) => ({ key: String(i), cells: [<b>{p.action}</b>, p.type, <Mono>{p.name}</Mono>, <Mono>{p.content}</Mono>, p.proxied ? "Yes" : "No"] }))} />
          )}
        </Section>
      )}

      {audit.length > 0 && (
        <Section title="History">
          <Table cols={["Time", "Action", "Record", "Result", "By"]} empty="" rows={audit.map((a) => ({ key: String(a.id), cells: [
            new Date(a.created_at).toLocaleString(), a.action.replace(/_/g, " ") + (a.dry_run ? " (preview)" : ""),
            <Mono>{a.record_type ? `${a.record_type} ${a.record_name} ${a.record_content}` : "None"}</Mono>, a.result, a.actor,
          ] }))} />
        </Section>
      )}
    </Page>
  );
}
