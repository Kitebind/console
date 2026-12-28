import { useEffect, useRef, useState } from "react";

/* The kite over the signed-out pages, as on the landing page: its string is tied to the card that holds the form.
   Requests climb the string; at the kite each one gets its answer: allowed requests fly on into the kite, blocked
   ones drop away. It illustrates the kinds of rules Kitebind applies, not live data. Shown from 1024 px up. */
type Verdict = "pass" | "block" | "check";
const TRAFFIC: [string, Verdict][] = [
  ["GET /", "pass"], ["GET /.env", "block"], ["POST /login", "pass"], ["GET /wp-login.php", "block"], ["POST /signup", "check"],
  ["GET /?id=1 union select", "block"], ["GET /pricing", "pass"], ["GET /.git/config", "block"], ["GET /docs", "pass"],
];
const ANSWER: Record<Verdict, [string, string]> = { pass: ["200", "fill-success"], block: ["403", "fill-destructive"], check: ["bot check", "fill-warning"] };
/** Seconds: one request starts every GAP, climbs for CLIMB, waits at the kite for HOLD, then takes OUT to pass or drop. About three are in view. */
const GAP = 2.8, CLIMB = 5.6, HOLD = 0.9, OUT = 1.8, LIFE = CLIMB + HOLD + OUT, STILL = [1.6, 4.2, CLIMB + 0.4];
const H = 28;
/** The kite is drawn in the units of its original drawing, tip at (988, 610), and scaled by S. */
const S = 0.68;
type Geo = { w: number; h: number; kx: number; ky: number; tx: number; ty: number };

/** Where the knot (on the card's right edge) and the kite's tip go, or null when there is no room for the kite. */
function geometry(box: DOMRect, card: DOMRect): Geo | null {
  const w = Math.round(box.width), h = Math.round(box.height);
  const kx = Math.round(card.right - box.left), ky = Math.round(card.top - box.top + card.height * 0.6);
  const tx = Math.round(Math.min(kx + Math.max(220, Math.min(520, (w - kx) * 0.55)), w - 258 * S - 48));
  const ty = Math.round(Math.max(420 * S + 40, Math.min(ky - 120, h * 0.42)));
  return tx - kx < 200 || ky - ty < 60 ? null : { w, h, kx, ky, tx, ty };
}
const same = (a: Geo | null, b: Geo | null) => JSON.stringify(a) === JSON.stringify(b);

export default function Sky({ card }: { card: React.RefObject<HTMLElement | null> }) {
  const box = useRef<SVGSVGElement>(null);
  const string = useRef<SVGPathElement>(null);
  const tags = useRef<SVGGElement[]>([]);
  const [geo, setGeo] = useState<Geo | null>(null);

  // A passive effect: the card's ref is attached by the time it runs.
  useEffect(() => {
    const svg = box.current, el = card.current;
    if (!svg || !el) return;
    const wide = matchMedia("(min-width: 1024px)");
    const measure = () => {
      const next = wide.matches ? geometry(svg.getBoundingClientRect(), el.getBoundingClientRect()) : null;
      setGeo((g) => (same(g, next) ? g : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg); ro.observe(el);
    wide.addEventListener("change", measure);
    return () => { ro.disconnect(); wide.removeEventListener("change", measure); };
  }, [card]);

  useEffect(() => {
    if (!geo) return;
    let raf = 0, live = true;
    document.fonts.ready.then(() => {
      if (!live || !string.current) return;
      const path = string.current, len = path.getTotalLength();
      const kite = { x: geo.tx + 92 * S, y: geo.ty - 230 * S };
      const els = tags.current.slice(0, TRAFFIC.length);
      els.forEach((g, i) => {
        const rect = g.querySelector("rect")!, [req, ans] = g.querySelectorAll("text");
        ans.textContent = ANSWER[TRAFFIC[i][1]][0];
        const w1 = req.getComputedTextLength();
        ans.setAttribute("x", String(26 + w1 + 8));
        const w = 26 + w1 + 8 + ans.getComputedTextLength() + 12;
        rect.setAttribute("width", String(w));
        g.dataset.w = String(w);
        g.dataset.d = "";
      });
      /** `at`: seconds since this request set off from the knot. */
      const place = (g: SVGGElement, i: number, at: number) => {
        const v = TRAFFIC[i][1], w = Number(g.dataset.w);
        let x = geo.tx, y = geo.ty, o = 1, rot = 0, sc = 1;
        const decided = at >= CLIMB;
        if (!decided) {
          const t = at / CLIMB, p = path.getPointAtLength(len * (1 - t));
          x = p.x; y = p.y + 22; o = Math.min(1, Math.max(0, (t - 0.12) / 0.14));
        } else {
          const u = Math.min(1, Math.max(0, (at - CLIMB - HOLD) / OUT));
          if (v === "block") { x -= 40 * u; y += 30 * u + 520 * u * u; rot = -28 * u; }
          else { const e = 1 - (1 - u) ** 2; x += (kite.x - x) * e; y += (kite.y - y) * e; sc = 1 - 0.55 * e; }
          o = 1 - u;
        }
        g.setAttribute("transform", `translate(${x} ${y}) rotate(${rot}) scale(${sc}) translate(${-w / 2} ${-H / 2})`);
        g.style.opacity = String(o);
        if (g.dataset.d !== String(decided)) {
          g.dataset.d = String(decided);
          const [label, tone] = ANSWER[v];
          g.querySelector("circle")!.setAttribute("class", decided ? tone : "fill-muted-foreground");
          g.querySelectorAll("text")[1].textContent = decided ? label : "···";
        }
      };
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        els.forEach((g, i) => (i < STILL.length ? place(g, i, STILL[i]) : (g.style.opacity = "0")));
        return;
      }
      const t0 = performance.now();
      const frame = (now: number) => {
        const s = (now - t0) / 1000;
        els.forEach((g, i) => { const at = (s - i * GAP + els.length * GAP * 9) % (els.length * GAP); if (at < LIFE) place(g, i, at); else g.style.opacity = "0"; });
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => { live = false; cancelAnimationFrame(raf); };
  }, [geo]);

  const dx = geo ? geo.tx - geo.kx : 0, dy = geo ? geo.ky - geo.ty : 0;
  return (
    <>
      <svg ref={box} aria-hidden="true" viewBox={geo ? `0 0 ${geo.w} ${geo.h}` : undefined} className="pointer-events-none absolute inset-0 z-20 hidden size-full lg:block">
        {geo && (
          <>
            {/* From the kite's tip down to the knot, sagging a little before it reaches the card. */}
            <path ref={string} d={`M${geo.tx} ${geo.ty}C${geo.tx - 0.06 * dx} ${geo.ty + 0.42 * dy} ${geo.kx + 0.46 * dx} ${geo.ky + 18} ${geo.kx} ${geo.ky}`} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" />
            {/* drawn before the kite, so requests that pass disappear into it */}
            <g className="font-mono text-[13px]">
              {TRAFFIC.map(([req, v], i) => (
                <g key={req} ref={(el) => { if (el) tags.current[i] = el; }} style={{ opacity: 0 }}>
                  <rect height={H} rx={7} width={160} className="fill-card stroke-white/12" />
                  <circle cx={14} cy={H / 2} r={3.5} className="fill-muted-foreground" />
                  <text x={26} y={H / 2 + 4.5} className="fill-foreground">{req}</text>
                  <text x={150} y={H / 2 + 4.5} className="fill-muted-foreground">{ANSWER[v][0]}</text>
                </g>
              ))}
            </g>
            <g transform={`translate(${geo.tx} ${geo.ty}) scale(${S}) translate(-988 -610)`}>
              <g className="kite-fly">
                <path d="M1078 190 924 316 1026 390Z" fill="#ffd866" /><path d="M1078 190 1246 428 1026 390Z" fill="#ffc933" />
                <path d="M924 316 1026 390 988 610Z" fill="#9db3ff" /><path d="M1246 428 1026 390 988 610Z" fill="#5b7ff2" />
              </g>
            </g>
            <circle cx={geo.kx} cy={geo.ky} r={10} fill="#ffc933" fillOpacity=".25" />
            <circle cx={geo.kx} cy={geo.ky} r={6} fill="#ffc933" />
          </>
        )}
      </svg>
      <p className="absolute right-10 bottom-8 hidden max-w-xs text-right text-sm text-balance text-white/80 lg:block">Every request is checked on your own server. Only the ones that pass reach your site.</p>
    </>
  );
}
