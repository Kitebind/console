import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorOf, Me, Tenant } from "../api";
import { consolePage, PageProps, viewOnly } from "../shell";
import { Actions, age, ago, ask, Code, Field, Form, Mono, Msg, Muted, Note, Page, Section, Side, State, Table } from "../ui";

type Key = { id: string; name: string; hint: string; created_by: string; created_at: string; last_used_at: string | null };
function Agents({ tenant, canManage, me }: PageProps) {
  const [agents, setAgents] = useState<any[] | null>(null);
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [m, setM] = useState<Note>(null);
  const [install, setInstall] = useState(window.location.hash === "#install");
  const [adding, setAdding] = useState(false);
  const [addErr, setAddErr] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState("");
  const load = useCallback(async () => {
    const [s, k] = await Promise.all([api("GET", `/api/v1/tenants/${tenant.id}/summary`), api("GET", `/api/v1/tenants/${tenant.id}/agent-keys`)]);
    if (!s.ok || !k.ok) return setM({ text: errorOf(s.ok ? k : s), ok: false });
    setAgents(s.agents || []); setKeys(k.items);
  }, [tenant.id]);
  useEffect(() => { load(); }, [load]);
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("POST", `/api/v1/tenants/${tenant.id}/agent-keys`, { name: f.get("name") });
    setBusy(false);
    if (!r.ok) return setAddErr({ text: errorOf(r), ok: false });
    setAdding(false); setSecret(r.key); load();
  }
  async function revoke(k: Key) {
    if (!(await ask(`Revoke “${k.name}”?`, "Agents that use it keep the rules they already have, but get no changes and can't report until you give them a new key.", "Revoke key"))) return;
    const r = await api("DELETE", `/api/v1/agent-keys/${k.id}`);
    setM(r.ok ? { text: `Revoked “${k.name}”.`, ok: true } : { text: errorOf(r), ok: false }); load();
  }
  return (
    <Page title="Agents" note={m} lead={<>The servers that check your traffic. Each one signs in with a key from this workspace.{viewOnly(canManage)}</>}
      action={<><Button variant="outline" onClick={() => setInstall(true)}>Install an agent</Button>{canManage && <Button onClick={() => { setAddErr(null); setAdding(true); }}>Create key</Button>}</>}>
      {agents && keys && (
        <>
          <Section title="Servers">
            <Table cols={["Agent", "Status", "Last seen", "Requests, 7 days", "Blocked", "Attacks"]} empty="No agent has reported in the last 7 days."
              rows={agents.map((a: any) => ({ key: a.agent_id, cells: [<Mono>{a.agent_id}</Mono>, <State tone={age(a.last_seen) <= 600 ? "go" : "look"}>{age(a.last_seen) <= 600 ? "Online" : "Quiet"}</State>, ago(a.last_seen), Math.round(a.requests).toLocaleString(), Math.round(a.blocked).toLocaleString(), Math.round(a.waf_hits).toLocaleString()] }))} />
          </Section>
          <Section title="Agent keys">
            <Table cols={["Name", "Key", "Last used", "Created", ""]} empty="No keys yet. An agent needs one to fetch your rules and report traffic."
              rows={keys.map((k) => ({ key: k.id, cells: [<b className="font-medium">{k.name}</b>, <Mono>{k.hint}</Mono>, ago(k.last_used_at), new Date(k.created_at).toLocaleDateString(), canManage && <Actions of={k.name} items={[["Revoke", () => revoke(k)]]} />] }))} />
            <Muted>Use one key per server, so you can revoke a single server without touching the others.</Muted>
          </Section>
        </>
      )}
      {install && <Install tenant={tenant} me={me} onClose={() => setInstall(false)} />}
      {adding && (
        <Side title="Create key" lead="The key is shown once, right after you create it." onClose={() => setAdding(false)}>
          <Form onSubmit={create}><Field label="Name" hint="Usually the server it is for."><Input name="name" required maxLength={100} placeholder="web-1" /></Field><Msg m={addErr} /><Button disabled={busy}>Create key</Button></Form>
        </Side>
      )}
      {secret && (
        <Side title="Save your agent key" lead="It won't be shown again. Anyone who has it can read this workspace's rules." wide onClose={() => setSecret("")}>
          <Code label="Agent key">{secret}</Code>
          <Muted>On a server that already runs kite, run this, paste the key, press Enter and then Ctrl+D. A new server needs <Button variant="link" className="h-auto p-0" onClick={() => { setSecret(""); setInstall(true); }}>the full install</Button>, so copy the key first.</Muted>
          <Code label="Add it to a server">{`sudo kite init --agent-key-file /dev/stdin\nsudo systemctl restart kite-serve`}</Code>
        </Side>
      )}
    </Page>
  );
}

function Install({ tenant, me, onClose }: { tenant: Tenant; me: Me; onClose: () => void }) {
  return (
    <Side title="Install an agent" lead="You need an agent key from this page. Create one first." wide onClose={onClose}>
      <Muted>Build <code>kite</code> on your server and pin this control plane's signing key. The last command waits for your agent key: paste it, press Enter and then Ctrl+D.</Muted>
      <Code label="1. Build and connect">{`git clone https://github.com/Kitebind/agent && cd agent && cargo build --release
sudo install -m 0755 target/release/kite /usr/local/bin/kite
cat > kitebind.pem <<'PEM'
${(me.bundle_public_key || "").trim()}
PEM
sudo kite init --url ${window.location.origin} --pubkey-file kitebind.pem --tenant ${tenant.slug} --agent-key-file /dev/stdin`}</Code>
      <Muted>Then start it. This sets up the services, puts the check in front of your site and reloads Caddy.</Muted>
      <Code label="2. Start">{`sudo kite setup --tenant ${tenant.slug} --site example.com --upstream 127.0.0.1:3000`}</Code>
      <Muted>It writes a snippet to /etc/kitebind/agent/ and imports it from your Caddyfile. Undo it with <code>kite disable --site example.com</code>. Without Caddy, point nginx <code>auth_request</code> at 127.0.0.1:9320.</Muted>
      <Muted>After that, changes you save here reach the agent in about 5 seconds.</Muted>
    </Side>
  );
}

consolePage("agents", Agents);
