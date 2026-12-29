import React, { useEffect, useMemo, useState } from "react";
import { BoxIcon, ExternalLinkIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorOf, go } from "../api";
import { CodeArea, Domain, DomainsEditor, hasYouki, Mount, online, Runtime, RuntimeChoice, Server, serverName, Tabs, useServers } from "../docker";
import { consolePage, Loading, PageProps } from "../shell";
import { Empty, Field, Form, Msg, Muted, Note, Page, Pick, Side } from "../ui";

type Template = { id: string; name: string; version: string; description: string; logo: string; links: { github: string; website: string; docs: string }; tags: string[] };
type Source = { template: string } | { import: string } | { compose: string; config: string };
type Prepared = { name: string; compose: string; env: string; mounts: Mount[]; domains: Domain[]; services: string[]; source: { kind: string; id?: string; version?: string } };

const PAGE = 60;

function Templates({ tenant, canManage }: PageProps) {
  const [items, setItems] = useState<Template[] | null>(null);
  const [m, setM] = useState<Note>(null);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [mode, setMode] = useState<"catalog" | "compose" | "import">("catalog");
  const [deploy, setDeploy] = useState<{ title: string; source: Source } | null>(null);
  const { servers } = useServers(tenant.id);
  useEffect(() => { api("GET", "/api/v1/templates").then((r) => (r.ok ? setItems(r.items) : setM({ text: errorOf(r), ok: false }))); }, []);
  const tags = useMemo(() => {
    const n = new Map<string, number>();
    for (const t of items || []) for (const x of t.tags) n.set(x, (n.get(x) || 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k]) => k);
  }, [items]);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (items || []).filter((t) => (!tag || t.tags.includes(tag)) && words.every((w) => `${t.name} ${t.id} ${t.description} ${t.tags.join(" ")}`.toLowerCase().includes(w)));
  }, [items, q, tag]);
  useEffect(() => setShown(PAGE), [q, tag]);

  return (
    <Page title="Templates" note={m}
      lead="Ready-made apps in the Dokploy template format: pick one, choose a server, and kite deploys it with generated passwords and a domain. Your own compose files and Dokploy import strings work too.">
      <Tabs label="Source" value={mode} onChange={setMode} items={[["catalog", "Catalog"], ["compose", "Compose file"], ["import", "Import string"]]} />
      {!canManage && <Msg m={{ text: "You can browse. Only owners and admins can deploy.", ok: false }} />}
      {mode === "catalog" && (!items ? (m ? null : <Loading />) : (
        <>
          <div className="grid gap-3">
            <div className="relative max-w-md"><SearchIcon className="text-muted-foreground pointer-events-none absolute top-2.5 left-3 size-4" /><Input className="pl-9" type="search" placeholder={`Search ${items.length} templates`} aria-label="Search templates" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Category">
              {["", ...tags].map((t) => <Button key={t || "all"} size="sm" variant={tag === t ? "default" : "outline"} className="h-7 rounded-full px-3 text-xs" aria-pressed={tag === t} onClick={() => setTag(t)}>{t || "All"}</Button>)}
            </div>
          </div>
          {list.length === 0 ? <Empty>No template matches “{q}”. Paste its compose file under Compose file instead.</Empty> : (
            <>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.slice(0, shown).map((t) => (
                  <li key={t.id} className="bg-card hover:border-foreground/20 grid content-between gap-4 rounded-xl border p-4 transition-colors">
                    <div className="grid gap-3">
                      <div className="flex items-center gap-3">
                        <Logo t={t} />
                        <div className="grid min-w-0"><h2 className="truncate font-semibold">{t.name}</h2><span className="text-muted-foreground truncate text-xs">{t.version && (/^v?\d/.test(t.version) ? `v${t.version.replace(/^v/, "")}` : t.version)}{t.tags.length > 0 && ` · ${t.tags.slice(0, 2).join(", ")}`}</span></div>
                      </div>
                      <p className="text-muted-foreground line-clamp-3 text-[13px] text-pretty">{t.description}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {t.links.website || t.links.github ? <a className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs" href={t.links.website || t.links.github} target="_blank" rel="noreferrer">Website<ExternalLinkIcon className="size-3" /></a> : <span />}
                      <Button size="sm" disabled={!canManage} onClick={() => setDeploy({ title: t.name, source: { template: t.id } })}>Deploy</Button>
                    </div>
                  </li>
                ))}
              </ul>
              {shown < list.length && <Button variant="outline" className="justify-self-center" onClick={() => setShown(shown + PAGE)}>Show more ({list.length - shown} left)</Button>}
              <Muted>Templates come from Kitebind's open-source catalog at github.com/Kitebind/templates. Set KITEBIND_TEMPLATES_URL to use your own copy.</Muted>
            </>
          )}
        </>
      ))}
      {mode === "compose" && canManage && <OwnCompose onNext={(compose, config) => setDeploy({ title: "Your compose file", source: { compose, config } })} />}
      {mode === "import" && canManage && <Import onNext={(s) => setDeploy({ title: "Imported template", source: { import: s } })} />}
      {deploy && <Deploy tenantId={tenant.id} title={deploy.title} source={deploy.source} servers={servers} onClose={() => setDeploy(null)} />}
    </Page>
  );
}

function Logo({ t }: { t: Template }) {
  const [broken, setBroken] = useState(!t.logo);
  return (
    <span className="bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border">
      {broken ? <BoxIcon className="text-muted-foreground size-5" /> : <img src={`/api/v1/templates/${encodeURIComponent(t.id)}/logo`} alt="" loading="lazy" className="size-7 object-contain" onError={() => setBroken(true)} />}
    </span>
  );
}

function OwnCompose({ onNext }: { onNext: (compose: string, config: string) => void }) {
  const [compose, setCompose] = useState("services:\n  web:\n    image: nginx:alpine\n    restart: unless-stopped\n");
  const [config, setConfig] = useState("");
  return (
    <Form className="max-w-3xl" onSubmit={(e) => { e.preventDefault(); onNext(compose, config); }}>
      <Field label="docker-compose.yml" hint="Leave ports out: kite publishes the services you give a domain, on 127.0.0.1 only, and routes the domain to them."><CodeArea rows={16} value={compose} onChange={(e) => setCompose(e.target.value)} /></Field>
      <Field label="template.toml (optional)" hint="Dokploy's format: [variables], [[config.domains]], [config.env] and [[config.mounts]], with helpers such as ${password:32} and ${domain}."><CodeArea rows={8} value={config} placeholder={'[variables]\nmain_domain = "${domain}"\n\n[[config.domains]]\nserviceName = "web"\nport = 80\nhost = "${main_domain}"'} onChange={(e) => setConfig(e.target.value)} /></Field>
      <Button className="justify-self-start">Continue</Button>
    </Form>
  );
}

function Import({ onNext }: { onNext: (s: string) => void }) {
  const [s, setS] = useState("");
  return (
    <Form className="max-w-3xl" onSubmit={(e) => { e.preventDefault(); onNext(s.trim()); }}>
      <Field label="Base64 configuration" hint="The string Dokploy's template catalog and its pull-request previews give you under Base64 Configuration."><CodeArea rows={8} required value={s} onChange={(e) => setS(e.target.value)} /></Field>
      <Button className="justify-self-start">Continue</Button>
    </Form>
  );
}

/** Choose a server, review what the template generates (domains, passwords, files), deploy. */
function Deploy({ tenantId, title, source, servers, onClose }: { tenantId: string; title: string; source: Source; servers: Server[] | null; onClose: () => void }) {
  const usable = (servers || []).filter((s) => s.machine);
  // Remember the last server picked here, but prefer one that is online now.
  const pickBest = (list: Server[]) => {
    const saved = localStorage.getItem(`kb-deploy-server:${tenantId}`);
    return (saved && list.find((s) => s.id === saved && online(s))?.id) || list.find(online)?.id || list[0]?.id || "";
  };
  const [server, setServer] = useState(() => pickBest(usable));
  const [p, setP] = useState<Prepared | null>(null);
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [runtime, setRuntime] = useState<Runtime>("default");
  useEffect(() => { if (!server && usable.length) setServer(pickBest(usable)); }, [servers]);
  function choose(id: string) {
    setServer(id);
    try { localStorage.setItem(`kb-deploy-server:${tenantId}`, id); } catch {}
  }
  useEffect(() => {
    if (!server) return;
    setP(null); setM(null);
    api("POST", `/api/v1/tenants/${tenantId}/apps/prepare`, { ...source, server }).then((r) => (r.ok ? setP(r as unknown as Prepared) : setM({ text: errorOf(r), ok: false })));
  }, [server]);
  async function deploy(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api("POST", `/api/v1/tenants/${tenantId}/apps`, { server, name: p!.name, compose: p!.compose, env: p!.env, mounts: p!.mounts, domains: p!.domains, source: p!.source, runtime: hasYouki(usable.find((s) => s.id === server)) ? runtime : "default" });
    setBusy(false);
    if (!r.ok) return setM({ text: errorOf(r), ok: false });
    go(`/app/apps?app=${r.app.id}`);
  }
  if (!servers) {
    return <Side title={`Deploy ${title}`} onClose={onClose}><Loading /></Side>;
  }
  if (!usable.length) {
    return (
      <Side title={`Deploy ${title}`} onClose={onClose}>
        <Muted>No server is ready yet. A server appears here once the kite agent on it has reported, which takes a few seconds after installing.</Muted>
        <Button asChild className="justify-self-start"><a href="/app/agents#install">Add a server</a></Button>
      </Side>
    );
  }
  const selected = usable.find((s) => s.id === server);
  const many = usable.length > 1;
  const label = (s: Server) => [serverName(s), s.machine?.ip, online(s) ? "online" : "offline", s.apps ? `${s.apps} ${s.apps === 1 ? "app" : "apps"}` : null].filter(Boolean).join(" · ");
  return (
    <Side title={`Deploy ${title}`} lead="Passwords and keys below were generated for this app. Change anything before you deploy." wide onClose={onClose}>
      <Field label={many ? "Deploy to" : "Server"} hint={many ? "Pick which server runs this app — its agent starts it within seconds." : undefined}>
        <Pick value={server} onChange={choose} options={usable.map((s) => [s.id, label(s)])} />
      </Field>
      {selected && !online(selected) && <Muted>{serverName(selected)} hasn't reported recently. The app is deployed once its agent comes back online.</Muted>}
      <Msg m={m} />
      {!p ? (!m && <Loading />) : (
        <Form onSubmit={deploy}>
          <Field label="Name"><Input required maxLength={80} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
          <div className="grid gap-2">
            <h3 className="text-sm font-medium">Domains</h3>
            <DomainsEditor value={p.domains} onChange={(domains) => setP({ ...p, domains })} services={p.services} />
            <Muted className="text-[13px]">The generated sslip.io name points at the server's IP and works right away over HTTP. Use your own domain for HTTPS: point its DNS at the server first.</Muted>
          </div>
          <Field label="Environment" hint="KEY=value per line, written to the .env file next to the compose file."><CodeArea rows={Math.min(14, Math.max(4, p.env.split("\n").length + 1))} value={p.env} onChange={(e) => setP({ ...p, env: e.target.value })} /></Field>
          {hasYouki(selected) && (
            <div className="grid gap-2">
              <h3 className="text-sm font-medium">Container runtime</h3>
              <RuntimeChoice value={runtime} onChange={setRuntime} server={selected} id="deploy-runtime" />
            </div>
          )}
          <Button type="button" variant="link" className="text-muted-foreground hover:text-foreground h-auto justify-self-start p-0 font-normal" onClick={() => setMore(!more)} aria-expanded={more}>{more ? "Hide" : "Show"} the compose file{p.mounts.length ? ` and ${p.mounts.length} ${p.mounts.length === 1 ? "file" : "files"}` : ""}</Button>
          {more && (
            <>
              <Field label="docker-compose.yml"><CodeArea rows={16} value={p.compose} onChange={(e) => setP({ ...p, compose: e.target.value })} /></Field>
              {p.mounts.map((f, i) => <Field key={i} label={`files/${f.filePath.replace(/^\/+/, "")}`}><CodeArea rows={6} value={f.content} onChange={(e) => setP({ ...p, mounts: p.mounts.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)) })} /></Field>)}
            </>
          )}
          <Button className="justify-self-start" disabled={busy}>{busy ? "Deploying" : "Deploy"}</Button>
        </Form>
      )}
    </Side>
  );
}

consolePage("templates", Templates);
