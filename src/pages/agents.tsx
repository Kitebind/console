import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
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
    <Page title="Agents" note={m} lead={<>Each server runs a kite agent, which signs in with a key from this workspace. Its machine and containers are under <a className="underline underline-offset-4" href="/app/servers">Servers</a>.{viewOnly(canManage)}</>}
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
          <Code label="Add it to a server">{`sudo kite init --agent-key-file /dev/stdin\nsudo systemctl restart kite-manager kite-serve`}</Code>
        </Side>
      )}
    </Page>
  );
}

function Install({ tenant, me, onClose }: { tenant: Tenant; me: Me; onClose: () => void }) {
  const [secret, setSecret] = useState("");
  const [err, setErr] = useState<Note>(null);
  const [busy, setBusy] = useState(true);
  const fresh = useCallback(async () => {
    setBusy(true); setErr(null);
    const r = await api("POST", `/api/v1/tenants/${tenant.id}/agent-enroll`, {});
    setBusy(false);
    if (!r.ok) { setSecret(""); return setErr({ text: errorOf(r), ok: false }); }
    setSecret(r.secret);
  }, [tenant.id]);
  useEffect(() => { fresh(); }, [fresh]);
  return (
    <Side title="Install an agent" lead="The agent runs and manages Docker on the server, and protects its sites." wide onClose={onClose}>
      <Muted>On a Linux server, as root. The installer sets up Docker if needed, installs kite, trades the one-time secret below for a key in this workspace and starts the services. No password is typed on the server.</Muted>
      <Msg m={err} />
      {!err && (secret
        ? <Code label="Install">{`curl -fsSLo kitebind-install https://github.com/Kitebind/installer/releases/latest/download/kitebind-install-$(uname -m)-linux
chmod +x kitebind-install
sudo ./kitebind-install agent --url ${window.location.origin} --secret ${secret}`}</Code>
        : <Muted>{busy ? "Making a one-time install secret…" : "No install secret yet."}</Muted>)}
      {!err && <Muted>The secret is single-use, works only for this workspace and expires in 60 minutes.{secret && <> <Button variant="link" className="h-auto p-0" onClick={fresh} disabled={busy}>Make a new secret</Button></>}</Muted>}
      <Muted>The server shows up under Servers within seconds, with every container on it. Deploy apps to it from Templates.</Muted>
      <Collapsible className="grid gap-3 text-sm">
        <CollapsibleTrigger asChild><Button variant="link" className="text-muted-foreground h-auto justify-self-start p-0 font-normal">Install by hand instead</Button></CollapsibleTrigger>
        <CollapsibleContent className="grid gap-4">
          <Muted>Build <code>kite</code>, pin this console's signing key, and paste an agent key from this page when the last command waits (Enter, then Ctrl+D).</Muted>
          <Code label="1. Build and connect">{`git clone https://github.com/Kitebind/agent && cd agent && cargo build --release
sudo install -m 0755 target/release/kite /usr/local/bin/kite
cat > kitebind.pem <<'PEM'
${(me.bundle_public_key || "").trim()}
PEM
sudo kite init --url ${window.location.origin} --pubkey-file kitebind.pem --tenant ${tenant.slug} --agent-key-file /dev/stdin`}</Code>
          <Code label="2. Start the services">{`sudo kite setup --tenant ${tenant.slug}`}</Code>
          <Muted>To also put the firewall in front of a site served by Caddy, add <code>--site example.com --upstream 127.0.0.1:3000</code>.</Muted>
        </CollapsibleContent>
      </Collapsible>
    </Side>
  );
}

consolePage("agents", Agents);
