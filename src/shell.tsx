import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BotIcon, BoxesIcon, CheckIcon, LayoutTemplateIcon, RadioTowerIcon, ChevronsUpDownIcon, CloudIcon, GlobeIcon, KeyRoundIcon, LayoutDashboardIcon, ListChecksIcon, LogOutIcon, LucideIcon, ServerIcon, ShieldCheckIcon, UserCogIcon, UsersIcon } from "lucide-react";
import "./index.css";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorOf, go, Me, Tenant } from "./api";
import Sky from "./Sky";
import { Field, Form, Msg, Note, Page } from "./ui";

export type PageProps = { tenant: Tenant; canManage: boolean; me: Me };
const NAV: [string, [string, string, LucideIcon][]][] = [
  ["", [["overview", "Overview", LayoutDashboardIcon]]],
  ["Docker", [["apps", "Apps", BoxesIcon], ["servers", "Servers", ServerIcon], ["templates", "Templates", LayoutTemplateIcon]]],
  ["Protection", [["firewall", "Firewall", ShieldCheckIcon], ["rules", "Rules", ListChecksIcon], ["bots", "Bot check", BotIcon]]],
  ["Traffic", [["sites", "Sites", GlobeIcon], ["agents", "Agents", RadioTowerIcon], ["domains", "Domains", CloudIcon]]],
  ["Workspace", [["team", "Team", UsersIcon], ["admin", "Admin", UserCogIcon]]],
];
const REMEMBER = "kb_workspace";
const render = (node: React.ReactNode) => createRoot(document.getElementById("root")!).render(<React.StrictMode>{node}</React.StrictMode>);

/** Start a console page. The server has already checked the session before sending the document. */
export function consolePage(name: string, View: React.ComponentType<PageProps>) { render(<Frame name={name} View={View} />); }
/** Start a signed-out page (sign in, sign up, links from emails). */
export function plainPage(node: React.ReactNode) { render(<Plain>{node}</Plain>); }

/** The landing page's night sky, with the form on a card that the kite's string is tied to. */
function Plain({ children }: { children: React.ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <div className="night-sky relative isolate flex min-h-svh overflow-hidden">
      <div aria-hidden="true" className="stars absolute inset-x-0 top-0 -z-10 h-[60%]" />
      <Sky card={card} />
      <main className="mx-auto flex w-full max-w-[26rem] flex-col justify-center px-4 py-10 lg:mr-0 lg:ml-[max(4rem,10vw)]">
        <div ref={card} className="bg-background/95 grid gap-8 rounded-2xl border border-white/10 p-6 shadow-[0_40px_90px_-30px_rgba(3,8,32,0.85)] sm:p-8">
          <Brand />
          <div className="grid gap-6">{children}</div>
        </div>
      </main>
    </div>
  );
}

function Frame({ name, View }: { name: string; View: React.ComponentType<PageProps> }) {
  const [me, setMe] = useState<Me | null>(null);
  const [m, setM] = useState<Note>(null);
  const [tenantId, setTenantId] = useState(() => localStorage.getItem(REMEMBER) || "");
  useEffect(() => {
    api("GET", "/api/v1/me").then((r) => {
      if (r.ok) setMe(r as unknown as Me);
      else if (r.status === 401) go("/login");
      else setM({ text: errorOf(r), ok: false });
    });
  }, []);
  const tenants = me?.tenants || [];
  const tenant = tenants.find((t) => t.id === tenantId) || tenants[0];
  const choose = (t: Tenant) => { localStorage.setItem(REMEMBER, t.id); setTenantId(t.id); };
  return (
    <SidebarProvider defaultOpen={!/(^|; )sidebar_state=false/.test(document.cookie)}>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader><Workspaces tenants={tenants} tenant={tenant} choose={choose} /></SidebarHeader>
        <SidebarContent>
          <nav aria-label="Console">
            {NAV.map(([group, links]) => (
              <SidebarGroup key={group}>
                {group && <SidebarGroupLabel>{group}</SidebarGroupLabel>}
                <SidebarGroupContent>
                  <SidebarMenu>
                    {links.filter(([k]) => k !== "admin" || name === "admin" || me?.user.is_admin).map(([k, label, Icon]) => (
                      <SidebarMenuItem key={k}><SidebarMenuButton asChild isActive={k === name} tooltip={label} className="data-[active=true]:bg-white/[0.07] data-[active=true]:ring-1 data-[active=true]:ring-white/[0.06]"><a href={`/app/${k}`} aria-current={k === name ? "page" : undefined}><Icon />{<span>{label}</span>}</a></SidebarMenuButton></SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </nav>
        </SidebarContent>
        <SidebarFooter>{me && <Account me={me} />}</SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0 bg-[radial-gradient(64rem_16rem_at_72%_-5rem,rgb(36_80_216/0.16),transparent_72%)]">
        <div className="bg-background/70 sticky top-0 z-10 flex h-13 shrink-0 items-center gap-2 border-b px-4 backdrop-blur md:rounded-t-xl md:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <Breadcrumb><BreadcrumbList>
            {tenant && <><BreadcrumbItem>{tenant.name}</BreadcrumbItem><BreadcrumbSeparator /></>}
            <BreadcrumbItem><BreadcrumbPage>{NAV.flatMap(([, l]) => l).find(([k]) => k === name)?.[1]}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList></Breadcrumb>
        </div>
        {!me ? <div className="p-4 md:p-6">{m ? <Msg m={m} /> : <Loading />}</div>
          : tenant || name === "admin" ? <View key={tenant?.id} tenant={tenant} me={me} canManage={!!tenant && (me.user.is_admin || ["owner", "admin"].includes(tenant.role))} />
          : <WorkspaceCreator />}
      </SidebarInset>
    </SidebarProvider>
  );
}
export const Loading = () => <div className="grid gap-6" role="status" aria-label="Loading"><Skeleton className="h-8 w-56" /><Skeleton className="h-28 w-full" /><Skeleton className="h-64 w-full" /></div>;

function Workspaces({ tenants, tenant, choose }: { tenants: Tenant[]; tenant?: Tenant; choose: (t: Tenant) => void }) {
  const face = (
    <>
      <span className="bg-sidebar-primary flex size-8 shrink-0 items-center justify-center rounded-lg"><Kite className="h-5" /></span>
      <span className="grid flex-1 text-left leading-tight"><span className="truncate font-semibold">Kitebind</span><span className="text-muted-foreground truncate text-xs">{tenant?.name || "No workspace"}</span></span>
    </>
  );
  return (
    <SidebarMenu><SidebarMenuItem>
      {tenants.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><SidebarMenuButton size="lg" aria-label={`Workspace: ${tenant?.name}. Switch`}>{face}<ChevronsUpDownIcon className="ml-auto" /></SidebarMenuButton></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 w-(--radix-dropdown-menu-trigger-width) min-w-56">
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {tenants.map((t) => <DropdownMenuItem key={t.id} onSelect={() => choose(t)}><span className="truncate">{t.name}</span>{t.id === tenant?.id && <CheckIcon className="ml-auto" />}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : <SidebarMenuButton size="lg" asChild><a href="/app/overview">{face}</a></SidebarMenuButton>}
    </SidebarMenuItem></SidebarMenu>
  );
}
function Account({ me }: { me: Me }) {
  const { name, email } = me.user;
  const signOut = async () => { await api("POST", "/api/v1/auth/logout"); go("/login"); };
  return (
    <SidebarMenu><SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton size="lg" aria-label="Your account">
            <Avatar className="rounded-lg"><AvatarFallback className="rounded-lg">{(name || email).charAt(0).toUpperCase()}</AvatarFallback></Avatar>
            <span className="grid flex-1 text-left leading-tight"><span className="truncate font-medium">{name || email}</span>{name && <span className="text-muted-foreground truncate text-xs">{email}</span>}</span>
            <ChevronsUpDownIcon className="ml-auto" />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
          <DropdownMenuLabel className="truncate font-normal">{email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => go("/app/team#password")}><KeyRoundIcon />Change password</DropdownMenuItem>
          <DropdownMenuItem onSelect={signOut}><LogOutIcon />Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem></SidebarMenu>
  );
}

const Kite = ({ className }: { className?: string }) => <svg aria-hidden="true" viewBox="0 0 22 30" className={className}><path d="M11 0 22 11H0Z" fill="#ffc933" /><path d="M0 11H11V30Z" fill="#fff" /><path d="M22 11H11V30Z" fill="#fff" opacity=".7" /></svg>;
export const Brand = () => <div className="flex items-center gap-2 text-lg font-semibold tracking-tight"><span className="bg-primary flex size-8 items-center justify-center rounded-lg"><Kite className="h-5" /></span>Kitebind</div>;
function WorkspaceCreator() {
  const [m, setM] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api("POST", "/api/v1/workspaces", { name: f.get("name") });
    setBusy(false);
    if (r.ok) go("/app/overview"); else setM({ text: errorOf(r), ok: false });
  }
  return (
    <Page title="Create a workspace" lead="A workspace holds your rules, domains and team. To join an existing one, ask its owner for an invite." note={m}>
      <Card className="max-w-lg"><CardContent><Form onSubmit={create}><Field label="Workspace name"><Input name="name" required maxLength={80} /></Field><Button className="justify-self-start" disabled={busy}>Create workspace</Button></Form></CardContent></Card>
    </Page>
  );
}

/** Lead text, with a line for people who can only look. */
export const viewOnly = (canManage: boolean) => (canManage ? null : <> You can view this. Only owners and admins can change it.</>);
