import { useEffect, useRef } from "react";

/* The scene behind the signed-out pages. Requests climb the kite string; at the kite each one gets its answer:
   allowed requests fly on, blocked ones drop away. It illustrates the kinds of rules Kitebind applies, not live data. */
type Verdict = "pass" | "block" | "check";
const TRAFFIC: [string, Verdict][] = [
  ["GET /", "pass"], ["GET /.env", "block"], ["POST /login", "pass"], ["GET /wp-login.php", "block"], ["POST /signup", "check"],
  ["GET /?id=1 union select", "block"], ["GET /pricing", "pass"], ["GET /.git/config", "block"], ["GET /docs", "pass"],
];
const ANSWER: Record<Verdict, [string, string]> = { pass: ["200", "fill-success"], block: ["403", "fill-destructive"], check: ["bot check", "fill-warning"] };
const STRING = "M988 610C1010 690 940 730 870 716S740 752 690 800S600 850 540 846";
const KNOT = { x: 988, y: 632 }, KITE = { x: 1080, y: 380 };
/** Seconds: one request starts every GAP, climbs for CLIMB, waits at the kite for HOLD, then takes OUT to pass or drop. About three are in view. */
const GAP = 2.8, CLIMB = 5.6, HOLD = 0.9, OUT = 1.8, LIFE = CLIMB + HOLD + OUT, STILL = [1.2, 4.2, CLIMB + 0.4];
const H = 28;

export default function Sky() {
  const string = useRef<SVGPathElement>(null);
  const tags = useRef<SVGGElement[]>([]);
  useEffect(() => {
    let raf = 0, live = true;
    document.fonts.ready.then(() => {
      if (!live || !string.current) return;
      const path = string.current, len = path.getTotalLength();
      const els = tags.current;
      for (const g of els) {
        const rect = g.querySelector("rect")!, [req, ans] = g.querySelectorAll("text");
        const w1 = req.getComputedTextLength();
        ans.setAttribute("x", String(26 + w1 + 8));
        const w = 26 + w1 + 8 + ans.getComputedTextLength() + 12;
        rect.setAttribute("width", String(w));
        g.dataset.w = String(w);
        ans.textContent = "···";
      }
      /** `at`: seconds since this request set off. */
      const place = (g: SVGGElement, i: number, at: number) => {
        const v = TRAFFIC[i][1], w = Number(g.dataset.w);
        let x = KNOT.x, y = KNOT.y, o = 1, rot = 0, sc = 1;
        const decided = at >= CLIMB;
        if (!decided) {
          const t = at / CLIMB, p = path.getPointAtLength(len * (1 - t));
          x = p.x; y = p.y + 22; o = Math.min(1, t / 0.15);
        } else {
          const u = Math.min(1, Math.max(0, (at - CLIMB - HOLD) / OUT));
          if (v === "block") { x -= 40 * u; y += 30 * u + 520 * u * u; rot = -28 * u; }
          else { const e = 1 - (1 - u) ** 2; x += (KITE.x - x) * e; y += (KITE.y - y) * e; sc = 1 - 0.55 * e; }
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
        if (path.getBoundingClientRect().width) els.forEach((g, i) => { const at = (s - i * GAP + els.length * GAP * 9) % (els.length * GAP); if (at < LIFE) place(g, i, at); else g.style.opacity = "0"; });
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => { live = false; cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_60%)] lg:bg-[radial-gradient(circle_at_76%_42%,color-mix(in_oklab,var(--primary)_22%,transparent),transparent_58%)]">
      <svg aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 hidden size-full lg:block lg:translate-x-[8%] xl:translate-x-0">
        <defs><linearGradient id="string" gradientUnits="userSpaceOnUse" x1="560" x2="900" y1="0" y2="0"><stop stopColor="var(--primary)" stopOpacity="0" /><stop offset="1" stopColor="var(--primary)" stopOpacity=".55" /></linearGradient></defs>
        <path ref={string} d={STRING} fill="none" stroke="url(#string)" strokeWidth="2.5" />
        <path d="m968 706 34-20 0 40ZM968 706l-34 16 4-38ZM790 737l32-22 4 38ZM790 737l-33 20 0-38Z" fill="#ffc933" />
        {/* drawn before the kite, so requests that pass disappear into it */}
        <g className="font-mono text-[13px]">
          {TRAFFIC.map(([req, v], i) => (
            <g key={req} ref={(el) => { if (el) tags.current[i] = el; }} style={{ opacity: 0 }}>
              <rect height={H} rx={7} width={160} className="fill-card stroke-border" />
              <circle cx={14} cy={H / 2} r={3.5} className="fill-muted-foreground" />
              <text x={26} y={H / 2 + 4.5} className="fill-foreground">{req}</text>
              <text x={150} y={H / 2 + 4.5} className="fill-muted-foreground">{ANSWER[v][0]}</text>
            </g>
          ))}
        </g>
        <g className="origin-[988px_610px] animate-[kite-sway_7s_ease-in-out_infinite] [transform-box:view-box] motion-reduce:animate-none">
          <path d="M1078 190 924 316 1026 390Z" fill="#ffd866" /><path d="M1078 190 1246 428 1026 390Z" fill="#ffc933" />
          <path d="M924 316 1026 390 988 610Z" fill="#5b7ff2" /><path d="M1246 428 1026 390 988 610Z" fill="#2f56d3" />
        </g>
      </svg>
      <p className="text-muted-foreground absolute right-10 bottom-8 hidden max-w-xs text-right text-sm text-balance lg:block">Every request is checked on your own server. Only the ones that pass reach your site.</p>
    </div>
  );
}
