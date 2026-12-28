import React, { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CheckIcon, CircleAlertIcon, CircleCheckIcon, CopyIcon, EllipsisIcon } from "lucide-react";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table as Grid, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/* Small compositions of the shadcn components in components/ui, shared by the pages. */

export type Note = { text: string; ok: boolean } | null;
export function Msg({ m }: { m: Note }) {
  return (
    <div role="status" aria-live="polite" className="empty:hidden">
      {m && <Alert variant={m.ok ? "default" : "destructive"} role="presentation">{m.ok ? <CircleCheckIcon className="text-success!" /> : <CircleAlertIcon />}<AlertDescription className={m.ok ? "text-foreground" : ""}>{m.text}</AlertDescription></Alert>}
    </div>
  );
}
export function Page({ title, lead, action, note, children }: { title: string; lead?: React.ReactNode; action?: React.ReactNode; note?: Note; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 md:px-8 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1.5"><h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>{lead && <p className="text-muted-foreground max-w-2xl text-sm text-pretty">{lead}</p>}</div>
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </header>
      <Msg m={note || null} />
      {children}
    </div>
  );
}
/** Sections in the side column of <Cols> sit on a soft fill; the main column stays open. */
const Side_ = createContext(false);
export function Section({ title, action, className, children }: { title: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  const soft = useContext(Side_);
  return (
    <section className={cn("grid min-w-0 content-start gap-4", soft && "bg-muted/60 rounded-xl p-5", className)}>
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2"><h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>{action}</header>
      {children}
    </section>
  );
}
/** Main column with a narrower one beside it. `half` makes them equal and keeps both open. */
export function Cols({ half, children }: { half?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("grid items-start gap-x-10 gap-y-10", half ? "lg:grid-cols-2" : "xl:grid-cols-[minmax(0,1fr)_21rem]")}>
      {React.Children.map(children, (c, i) => <Side_.Provider value={!half && i === 1}><div className="grid min-w-0 gap-10">{c}</div></Side_.Provider>)}
    </div>
  );
}
export const Muted = ({ className, ...p }: React.ComponentProps<"p">) => <p className={cn("text-muted-foreground text-sm text-pretty", className)} {...p} />;
export const Mono = ({ children }: { children: React.ReactNode }) => <span className="font-mono text-[13px] break-all">{children}</span>;
export const Form = ({ className, ...p }: React.ComponentProps<"form">) => <form className={cn("grid gap-5", className)} {...p} />;

/** Label + control + hint, always associated. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactElement<any> }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {React.cloneElement(children, { id, "aria-describedby": hint ? `${id}-h` : undefined })}
      {hint && <Muted id={`${id}-h`} className="text-[13px]">{hint}</Muted>}
    </div>
  );
}
/** Select from [value, label] pairs. With a `name` it takes part in the surrounding form. */
export function Pick({ options, onChange, id, ...p }: { options: [string, string][]; onChange?: (v: string) => void; id?: string; name?: string; value?: string; defaultValue?: string; disabled?: boolean; "aria-label"?: string; "aria-describedby"?: string }) {
  const { "aria-label": label, "aria-describedby": hint, ...root } = p;
  return (
    <Select onValueChange={onChange} {...root}>
      <SelectTrigger id={id} aria-label={label} aria-describedby={hint} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map(([v, text]) => <SelectItem key={v} value={v}>{text}</SelectItem>)}</SelectContent>
    </Select>
  );
}
export type Tone = "go" | "stop" | "look" | "";
const TINT: Record<Tone, [string, string]> = {
  go: ["bg-success/10 text-success", "bg-success"], stop: ["bg-destructive/10 text-destructive", "bg-destructive"],
  look: ["bg-warning/12 text-warning", "bg-warning"], "": ["bg-muted text-muted-foreground", "bg-muted-foreground"],
};
export const State = ({ tone = "", children }: { tone?: Tone; children: React.ReactNode }) => <Badge variant="outline" className={cn("gap-1.5 border-transparent", TINT[tone][0])}><span aria-hidden="true" className={cn("size-1.5 rounded-full", TINT[tone][1])} />{children}</Badge>;

export function Code({ label, children }: { label: string; children: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(children); setDone(true); setTimeout(() => setDone(false), 1500); } catch {}
  }
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border">
      <div className="bg-muted/50 flex items-center justify-between border-b py-1 pr-1 pl-3 text-sm font-medium">{label}<Button type="button" variant="ghost" size="sm" onClick={copy} aria-label={`Copy ${label}`}>{done ? <CheckIcon /> : <CopyIcon />}{done ? "Copied" : "Copy"}</Button></div>
      <pre tabIndex={0} className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed">{children}</pre>
    </div>
  );
}
/** Row actions: the first is a button, the rest sit in a menu. The last of several is destructive. */
export function Actions({ of, items }: { of: string; items: [string, () => void][] }) {
  const [[first, run], ...rest] = items;
  const more = rest.slice(0, -1), last = rest[rest.length - 1];
  const later = (go: () => void) => () => { setTimeout(go); }; // let the menu close first, so focus and scrolling are free again
  return (
    <div className="flex justify-end gap-1">
      <Button type="button" variant="outline" size="sm" onClick={run} aria-label={`${first} ${of}`}>{first}</Button>
      {last && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`More for ${of}`}><EllipsisIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {more.map(([name, go]) => <DropdownMenuItem key={name} onSelect={later(go)}>{name}</DropdownMenuItem>)}
            {more.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem variant="destructive" onSelect={later(last[1])}>{last[0]}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
/** Every cell carries its column name, so rows can stack on phones. */
export function Table({ cols, rows, empty }: { cols: string[]; rows: { key: string; cells: React.ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <Grid>
      <TableHeader className="max-sm:sr-only"><TableRow>{cols.map((c, i) => <TableHead key={i} scope="col" className="text-muted-foreground first:pl-0 last:pr-0">{c || <span className="sr-only">Actions</span>}</TableHead>)}</TableRow></TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key} className="hover:bg-transparent max-sm:grid max-sm:gap-1 max-sm:py-3">
            {r.cells.map((c, i) => c === false || c === null ? null : (
              <TableCell key={i} data-label={cols[i] || undefined} className="py-3 whitespace-normal first:pl-0 last:pr-0 max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-4 max-sm:p-0 max-sm:text-right max-sm:not-first:before:text-muted-foreground max-sm:not-first:before:shrink-0 max-sm:not-first:before:content-[attr(data-label)] max-sm:first:text-left">
                {typeof c === "string" || typeof c === "number" ? <span>{c}</span> : c}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Grid>
  );
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-8 text-center text-sm wrap-anywhere text-pretty">{children}</p>;

/** Forms open in a sheet on the right. */
export function Side({ title, lead, wide, onClose, children }: { title: string; lead?: string; wide?: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className={cn("w-full gap-0 overflow-y-auto", wide ? "sm:max-w-2xl" : "sm:max-w-md")} {...(lead ? {} : { "aria-describedby": undefined })}>
        <SheetHeader className="border-b p-5 pr-12"><SheetTitle>{title}</SheetTitle>{lead && <SheetDescription>{lead}</SheetDescription>}</SheetHeader>
        <div className="grid gap-5 p-5">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
/** Ask before something that cannot be undone. Resolves to true only when the named action is chosen. */
export function ask(title: string, text: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    root.render(<Ask title={title} text={text} action={action} done={(yes) => { resolve(yes); setTimeout(() => { root.unmount(); host.remove(); }, 250); }} />);
  });
}
function Ask({ title, text, action, done }: { title: string; text: string; action: string; done: (yes: boolean) => void }) {
  const [open, setOpen] = useState(true);
  const yes = useRef(false);
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o && open) { setOpen(false); done(yes.current); } }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{text}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { yes.current = true; }}>{action}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

declare global { interface Window { kitebind?: { render: (el: Element, o: any) => number; reset: (id: number) => void } } }
let script: Promise<void> | null = null;
function loadWidget() {
  if (!script) {
    script = new Promise<void>((ok, no) => {
      const s = document.createElement("script");
      s.src = "/challenge/v1/api.js"; s.onload = () => ok(); s.onerror = () => { script = null; s.remove(); no(); };
      document.head.appendChild(s);
    });
  }
  return script;
}
/** The same bot check customers embed. Change `round` after a submit: tokens work once. */
export function HumanCheck({ onToken, round }: { onToken: (t: string) => void; round: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true, id = -1;
    const holder = document.createElement("div");
    loadWidget().then(() => {
      if (!live || !box.current) return;
      box.current.appendChild(holder);
      id = window.kitebind!.render(holder, { sitekey: "kbs_console", action: "auth", callback: (t: string) => { if (live) onToken(t); } });
    }).catch(() => live && setFailed(true));
    return () => { live = false; if (id >= 0) window.kitebind!.reset(id); holder.remove(); };
  }, [round]);
  return <div className="min-h-[66px] scheme-light" ref={box}>{failed && <Msg m={{ text: "The bot check did not load. Reload the page.", ok: false }} />}</div>;
}

export const age = (iso: string | null) => (iso ? Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000) : Infinity);
export function ago(iso: string | null) {
  const s = age(iso);
  if (s === Infinity) return "never";
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}
/** Headline numbers in one strip. A trend, when given, is drawn from reported numbers only. */
export function Facts({ items }: { items: [string, number, string?, number[]?][] }) {
  return (
    <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border lg:grid-cols-4">
      {items.map(([k, v, x, trend]) => (
        <div key={k} className="bg-card grid content-start gap-1 p-5">
          <dt className="text-muted-foreground text-[13px]">{k}</dt>
          <dd className="flex items-end justify-between gap-3">
            <span className="grid"><span className="text-[26px] leading-tight font-semibold tracking-tight tabular-nums">{v.toLocaleString()}</span>{x && <span className="text-muted-foreground text-xs">{x}</span>}</span>
            {trend && trend.some(Boolean) && <Spark values={trend} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function Spark({ values }: { values: number[] }) {
  const top = Math.max(...values, 1), step = 72 / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(26 - (v / top) * 24).toFixed(1)}`).join(" ");
  return <svg aria-hidden="true" viewBox="0 0 72 28" className="mb-1 h-7 w-[72px] shrink-0 overflow-visible max-sm:hidden"><polyline points={`0,28 ${pts} 72,28`} className="fill-chart-1/12" /><polyline points={pts} fill="none" className="stroke-chart-1" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
