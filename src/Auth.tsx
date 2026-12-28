import React, { useEffect, useRef, useState } from "react";
import { api, errorOf, go, useInstance } from "./api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Form, HumanCheck, Msg, Note } from "./ui";

export const Head = ({ title, children }: { title: string; children?: React.ReactNode }) => <div className="grid gap-1.5"><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{children && <p className="text-muted-foreground text-sm text-pretty">{children}</p>}</div>;
const Links = ({ children }: { children: React.ReactNode }) => <p className="[&_a]:text-muted-foreground [&_a:hover]:text-foreground flex flex-wrap gap-x-4 gap-y-2 text-sm [&_a]:underline [&_a]:underline-offset-4">{children}</p>;

function useForm(send: (f: FormData, challenge: string) => Promise<Note>, checked: boolean) {
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [round, setRound] = useState(0);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (checked && !token) { setM({ text: "Tick the “I am human” box first.", ok: false }); return; }
    setBusy(true);
    const note = await send(f, token);
    setBusy(false);
    setM(note);
    if (checked) { setToken(""); setRound((n) => n + 1); }
  }
  return { m, busy, onSubmit, check: checked ? <HumanCheck onToken={setToken} round={round} /> : null };
}
const search = (k: string) => new URLSearchParams(window.location.search).get(k) || "";
const Email = () => <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>;
const NewPassword = ({ label = "Password" }: { label?: string }) => (
  <Field label={label} hint="At least 10 characters"><Input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
);
const Name = () => <Field label="Name"><Input name="name" autoComplete="name" /></Field>;

export function LoginPage() {
  const inst = useInstance();
  const [needCheck, setNeedCheck] = useState(false);
  const { m, busy, onSubmit, check } = useForm(async (f, challenge) => {
    const r = await api("POST", "/api/v1/auth/login", { email: f.get("email"), password: f.get("password"), challenge });
    if (r.ok) { go(r.redirect || "/app"); return null; }
    if (r.code === "challenge_required") setNeedCheck(true);
    return { text: errorOf(r), ok: false };
  }, needCheck);
  return (
    <>
      <Head title="Sign in">Welcome back.</Head>
      <Msg m={m} />
      <Form onSubmit={onSubmit}>
        <Email />
        <Field label="Password"><Input name="password" type="password" autoComplete="current-password" required /></Field>
        {check}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </Form>
      <Links>{inst?.email && <a href="/magic">Email me a sign-in link</a>}<a href="/forgot">Forgot password</a>{inst?.signups === "open" && <a href="/signup">Create an account</a>}</Links>
    </>
  );
}

export function SignupPage() {
  const inst = useInstance();
  const invite = search("invite");
  const { m, busy, onSubmit, check } = useForm(async (f, challenge) => {
    const r = await api("POST", "/api/v1/auth/signup", {
      name: f.get("name"), email: f.get("email"), password: f.get("password"), challenge, ...(invite ? { invite_token: invite } : {}),
    });
    if (r.ok && r.redirect) { go(r.redirect); return null; }
    return r.ok ? { text: r.message || "Check your inbox for the verification link.", ok: true } : { text: errorOf(r), ok: false };
  }, !invite);
  if (inst && inst.signups === "invite" && !invite) return (
    <>
      <Head title="Sign-ups are closed">New accounts on this server need an invite. Ask someone who runs it to invite you, then open the link they send.</Head>
      <Links><a href="/login">I already have an account</a></Links>
    </>
  );
  return (
    <>
      <Head title="Create your account">{inst && !inst.email ? "Your account works as soon as you create it." : "We'll email you a link to confirm your address."}</Head>
      <Msg m={m} />
      <Form onSubmit={onSubmit}>
        <Name /><Email /><NewPassword />
        {check}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating…" : "Create account"}</Button>
      </Form>
      <Links><a href="/login">I already have an account</a></Links>
    </>
  );
}

export function EmailPage({ title, lead, endpoint, done, cta, noEmail }: { title: string; lead: string; endpoint: string; done: string; cta: string; noEmail: string }) {
  const inst = useInstance();
  const { m, busy, onSubmit, check } = useForm(async (f, challenge) => {
    const r = await api("POST", endpoint, { email: f.get("email"), challenge });
    return { text: r.ok ? done : errorOf(r), ok: !!r.ok };
  }, true);
  if (inst && !inst.email) return (
    <>
      <Head title={title}>{noEmail}</Head>
      <Links><a href="/login">Back to sign in</a></Links>
    </>
  );
  return (
    <>
      <Head title={title}>{lead}</Head>
      <Msg m={m} />
      <Form onSubmit={onSubmit}><Email />{check}<Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : cta}</Button></Form>
      <Links><a href="/login">Back to sign in</a></Links>
    </>
  );
}

export function SetupPage() {
  const { m, busy, onSubmit } = useForm(async (f) => {
    const r = await api("POST", "/api/v1/setup", { code: f.get("code"), name: f.get("name"), email: f.get("email"), password: f.get("password"), workspace: f.get("workspace") });
    if (r.ok) { go(r.redirect || "/app/overview"); return null; }
    return { text: errorOf(r), ok: false };
  }, false);
  return (
    <>
      <Head title="Set up Kitebind">Create the first account. It becomes the admin of this server.</Head>
      <Msg m={m} />
      <Form onSubmit={onSubmit}>
        <Field label="Setup code" hint="Printed in the server log when it started. Also saved in data/setup-code."><Input name="code" autoComplete="off" spellCheck={false} className="font-mono uppercase" placeholder="ABCD-EFGH" required /></Field>
        <Name /><Email /><NewPassword />
        <Field label="Workspace name" hint="Rules, sites and agents belong to a workspace. You can add more later."><Input name="workspace" defaultValue="Default" required /></Field>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Setting up…" : "Create admin account"}</Button>
      </Form>
    </>
  );
}

export function ResetPage() {
  const token = search("token");
  const { m, busy, onSubmit } = useForm(async (f) => {
    const r = await api("POST", "/api/v1/auth/reset", { token, password: f.get("password") });
    if (r.ok) { go("/login"); return null; }
    return { text: errorOf(r), ok: false };
  }, false);
  return (
    <>
      <Head title="Choose a new password" />
      <Msg m={token ? m : { text: "This link is incomplete. Open it again from where you got it.", ok: false }} />
      {token && <Form onSubmit={onSubmit}><NewPassword label="New password" /><Button type="submit" className="w-full" disabled={busy}>Update password</Button></Form>}
    </>
  );
}

export function InvitePage() {
  const token = search("token");
  const { m, busy, onSubmit } = useForm(async (f) => {
    const r = await api("POST", "/api/v1/auth/accept-invite", { token, name: f.get("name"), password: f.get("password") });
    if (r.ok) { go("/app/overview"); return null; }
    return { text: errorOf(r), ok: false };
  }, false);
  return (
    <>
      <Head title="Accept your invite">New here? Choose a password to finish joining. If you already have an account, leave it empty. Your password stays as it is.</Head>
      <Msg m={token ? m : { text: "This link is incomplete. Open it again from where you got it.", ok: false }} />
      {token && (
        <Form onSubmit={onSubmit}>
          <Name />
          <Field label="Password" hint="At least 10 characters"><Input name="password" type="password" autoComplete="new-password" minLength={10} /></Field>
          <Button type="submit" className="w-full" disabled={busy}>Accept invite</Button>
        </Form>
      )}
    </>
  );
}

export function TokenConsumePage({ kind }: { kind: "verify" | "magic" }) {
  const [err, setErr] = useState<Note>(null);
  const sent = useRef(false); // links are single-use: never send twice
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    (async () => {
      const r = await api("POST", kind === "verify" ? "/api/v1/auth/verify" : "/api/v1/auth/magic/consume", { token: search("token") });
      if (r.ok) { go(r.redirect || "/app"); return; }
      setErr({ text: r.error || "This link is invalid or has expired.", ok: false });
    })();
  }, []);
  return (
    <>
      <Head title={err ? "That link didn't work" : kind === "verify" ? "Confirming your email…" : "Signing you in…"} />
      <Msg m={err} />
      {err && <Links><a href="/login">Back to sign in</a></Links>}
    </>
  );
}
