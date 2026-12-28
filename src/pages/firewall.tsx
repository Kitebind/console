import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { api, errorOf, Tenant } from "../api";
import { consolePage, PageProps, viewOnly } from "../shell";
import { Cols, Field, Form, Msg, Muted, Note, Page, Pick, Section } from "../ui";

type Waf = { mode: string; sensitivity: string; disabled_groups: string[] };
const MODES = [["off", "Off", "Requests are not inspected."], ["monitor", "Watch", "Attacks are logged, nothing is blocked."], ["block", "Block", "Attacks get a 403 at your server."]];
function Firewall({ tenant, canManage }: PageProps) {
  const [w, setW] = useState<Waf | null>(null);
  const [groups, setGroups] = useState<{ id: string; name: string; desc: string }[]>([]);
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/v1/tenants/${tenant.id}/waf`;
  useEffect(() => { api("GET", url).then((r) => { if (r.ok) { setW(r.settings); setGroups(r.groups); } else setM({ text: errorOf(r), ok: false }); }); }, [url]);
  async function save(patch: Partial<Waf>) {
    setBusy(true);
    const r = await api("PUT", url, patch);
    setBusy(false);
    if (r.ok) { setW(r.settings); setM({ text: "Saved. Agents pick it up within about 5 seconds.", ok: true }); }
    else setM({ text: errorOf(r), ok: false });
  }
  const off = !canManage || busy;
  return (
    <Page title="Firewall" note={m} lead={<>Looks for known attacks in the address, query, browser name and referrer of every request. Request bodies are not inspected.{viewOnly(canManage)}</>}>
      {w && (
        <Cols>
          <>
            <Section title="When it finds an attack">
              <RadioGroup value={w.mode} onValueChange={(mode) => save({ mode })} disabled={off} aria-label="Firewall mode" className="grid gap-3 sm:grid-cols-3">
                {MODES.map(([k, name, text]) => (
                  <Label key={k} htmlFor={`mode-${k}`} className="has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5 items-start gap-3 rounded-lg border p-4 leading-normal">
                    <RadioGroupItem id={`mode-${k}`} value={k} className="mt-0.5" /><span className="grid gap-1">{name}<span className="text-muted-foreground font-normal">{text}</span></span>
                  </Label>
                ))}
              </RadioGroup>
            </Section>
            <Section title="What it looks for">
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {groups.map((g) => {
                  const on = !w.disabled_groups.includes(g.id);
                  return (
                    <Label key={g.id} htmlFor={`group-${g.id}`} className="items-start gap-3 leading-normal">
                      <Checkbox id={`group-${g.id}`} className="mt-0.5" checked={on} disabled={off} onCheckedChange={() => save({ disabled_groups: on ? [...w.disabled_groups, g.id] : w.disabled_groups.filter((x) => x !== g.id) })} />
                      <span className="grid gap-0.5">{g.name}<span className="text-muted-foreground font-normal">{g.desc}</span></span>
                    </Label>
                  );
                })}
              </div>
            </Section>
          </>
          <>
            <TryRequest tenant={tenant} />
            <Section title="Strictness">
              <Field label="Level">
                <Pick value={w.sensitivity} disabled={off} onChange={(sensitivity) => save({ sensitivity })}
                  options={[["low", "Relaxed: only clear attacks"], ["medium", "Balanced (recommended)"], ["high", "Strict: may flag real visitors"]]} />
              </Field>
            </Section>
          </>
        </Cols>
      )}
    </Page>
  );
}

const TARGET: Record<string, string> = { path: "address", query: "query", user_agent: "browser name", referer: "referrer" };
function TryRequest({ tenant }: { tenant: Tenant }) {
  const [out, setOut] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  async function run(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("POST", `/api/v1/tenants/${tenant.id}/waf/test`, { url: f.get("url"), method: f.get("method") });
    setBusy(false);
    if (!r.ok) return setOut({ text: errorOf(r), ok: false });
    if (r.source === "rule") return setOut({ text: `${({ block: "Blocked", allow: "Allowed", challenge: "Challenged" } as any)[r.decision]} by your rule “${r.rule}”.`, ok: r.decision === "allow" });
    if (r.source === "firewall") return setOut({ text: `${r.group} found in the ${TARGET[r.target]}. ${r.mode === "block" ? "It would be blocked." : r.mode === "monitor" ? "It would be logged and let through." : "The firewall is off, so it would pass unnoticed."}`, ok: false });
    setOut({ text: "Nothing suspicious. It would be let through.", ok: true });
  }
  return (
    <Section title="Try a request">
      <Muted>See what your rules and the firewall would do. Nothing is sent to your site.</Muted>
      <Form onSubmit={run}>
        <Field label="Address"><Input name="url" className="font-mono" required defaultValue="https://example.com/search?q=1 union select password" /></Field>
        <Field label="Method"><Pick name="method" defaultValue="GET" options={["GET", "POST", "PUT", "DELETE"].map((x) => [x, x])} /></Field>
        <Button disabled={busy}>Check it</Button>
        <Msg m={out} />
      </Form>
    </Section>
  );
}

consolePage("firewall", Firewall);
