"use client";
// Hand-rolled force layout on a <canvas>: no deps, smooth at projector size for a few hundred
// nodes. New nodes pop in next to a neighbour, new links draw themselves in, and nodes touched
// by the latest event get a ring pulse.
import { useEffect, useRef } from "react";

export type GNode = { id: string; name: string; isCreator: boolean; hasVibe: boolean; tags: string[] };
export type GLink = { source: string; target: string; kind: string; score?: number };

type SimNode = GNode & { x: number; y: number; vx: number; vy: number; born: number; deg: number };
type SimLink = GLink & { key: string; born: number };

const PAPER = "#FAF7F0";
const INK = "#111111";
const TOMATO = "#FF4F1F";
const SUN = "#FFC93C";

const linkKey = (l: GLink) => `${l.kind}:${[l.source, l.target].sort().join(":")}`;
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

export default function Graph({ nodes, links, pulse }: { nodes: GNode[]; links: GLink[]; pulse: { ids: string[]; at: number } | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sim = useRef({
    nodes: new Map<string, SimNode>(),
    links: new Map<string, SimLink>(),
    pulses: [] as { id: string; at: number }[],
    cam: { x: 0, y: 0, s: 1 },
    heat: 1,
    first: true,
  });

  // Merge incoming data into the simulation without disturbing existing positions.
  useEffect(() => {
    const s = sim.current;
    const now = performance.now();
    const seen = new Set<string>();
    const neighbours = new Map<string, string[]>();
    for (const l of links) {
      (neighbours.get(l.source) ?? neighbours.set(l.source, []).get(l.source)!).push(l.target);
      (neighbours.get(l.target) ?? neighbours.set(l.target, []).get(l.target)!).push(l.source);
    }
    let added = 0;
    for (const n of nodes) {
      seen.add(n.id);
      const cur = s.nodes.get(n.id);
      if (cur) {
        Object.assign(cur, n);
        continue;
      }
      const anchor = (neighbours.get(n.id) ?? []).map((id) => s.nodes.get(id)).find(Boolean);
      const a = Math.random() * Math.PI * 2;
      const r = anchor ? 40 : s.first ? 80 + Math.random() * 260 : 200;
      s.nodes.set(n.id, {
        ...n,
        x: (anchor?.x ?? s.cam.x) + Math.cos(a) * r,
        y: (anchor?.y ?? s.cam.y) + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        born: s.first ? now - 10_000 : now,
        deg: 0,
      });
      added++;
    }
    for (const id of [...s.nodes.keys()]) if (!seen.has(id)) s.nodes.delete(id);

    const seenL = new Set<string>();
    for (const l of links) {
      if (!s.nodes.has(l.source) || !s.nodes.has(l.target) || l.source === l.target) continue;
      const key = linkKey(l);
      seenL.add(key);
      if (!s.links.has(key)) {
        s.links.set(key, { ...l, key, born: s.first ? now - 10_000 : now });
        added++;
      }
    }
    for (const k of [...s.links.keys()]) if (!seenL.has(k)) s.links.delete(k);
    for (const n of s.nodes.values()) n.deg = 0;
    for (const l of s.links.values()) {
      s.nodes.get(l.source)!.deg++;
      s.nodes.get(l.target)!.deg++;
    }
    if (added) s.heat = Math.max(s.heat, s.first ? 1 : 0.6);
    if (nodes.length) s.first = false;
  }, [nodes, links]);

  useEffect(() => {
    if (!pulse) return;
    const s = sim.current;
    for (const id of pulse.ids) s.pulses.push({ id, at: performance.now() });
  }, [pulse]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const radius = (n: SimNode) => (n.isCreator ? 30 : 11 + Math.min(9, n.deg * 1.5));

    const step = () => {
      const s = sim.current;
      const ns = [...s.nodes.values()];
      const heat = Math.max(0.12, s.heat); // never fully frozen: keeps a gentle "alive" drift
      s.heat *= 0.995;
      const aspect = h > 0 ? Math.max(1, Math.min(2.2, w / h)) : 1;
      // Repulsion (O(n²), fine for a demo-sized room).
      for (let i = 0; i < ns.length; i++) {
        const a = ns[i];
        for (let j = i + 1; j < ns.length; j++) {
          const b = ns[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            dx = Math.random() - 0.5;
            dy = Math.random() - 0.5;
            d2 = 1;
          }
          if (d2 > 700 * 700) continue;
          const f = (5200 * heat) / d2;
          const d = Math.sqrt(d2);
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
      }
      // Springs.
      for (const l of s.links.values()) {
        const a = s.nodes.get(l.source)!;
        const b = s.nodes.get(l.target)!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const rest = l.kind === "intro" ? 170 : a.isCreator || b.isCreator ? 200 : 120;
        const k = l.kind === "stan" ? 0.012 : 0.03;
        const f = (d - rest) * k * heat;
        a.vx += (dx / d) * f;
        a.vy += (dy / d) * f;
        b.vx -= (dx / d) * f;
        b.vy -= (dy / d) * f;
      }
      // Gravity to the centre (creators pulled harder so they anchor the picture), damping.
      for (const n of ns) {
        const g = (n.isCreator ? 0.02 : n.deg ? 0.004 : 0.008) * heat;
        n.vx -= n.x * g;
        n.vy -= n.y * g * aspect; // squash vertically so the cloud fills a wide projector card
        n.vx *= 0.82;
        n.vy *= 0.82;
        const v = Math.hypot(n.vx, n.vy);
        if (v > 12) {
          n.vx *= 12 / v;
          n.vy *= 12 / v;
        }
        n.x += n.vx;
        n.y += n.vy;
      }
      // Camera: ease towards fitting everything.
      if (ns.length) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const n of ns) {
          x0 = Math.min(x0, n.x);
          y0 = Math.min(y0, n.y);
          x1 = Math.max(x1, n.x);
          y1 = Math.max(y1, n.y);
        }
        const pad = 90;
        const sc = Math.min(1.7, Math.min(w / (x1 - x0 + pad * 2), h / (y1 - y0 + pad * 2)));
        s.cam.s += (sc - s.cam.s) * 0.04;
        s.cam.x += ((x0 + x1) / 2 - s.cam.x) * 0.04;
        s.cam.y += ((y0 + y1) / 2 - s.cam.y) * 0.04;
      }
    };

    const draw = (now: number) => {
      const s = sim.current;
      ctx.clearRect(0, 0, w, h);
      const { x: cx, y: cy, s: sc } = s.cam;
      const X = (x: number) => (x - cx) * sc + w / 2;
      const Y = (y: number) => (y - cy) * sc + h / 2;
      const nodeScale = Math.max(0.75, Math.min(1.3, sc));

      // Links (older first so fresh ones sit on top).
      const ls = [...s.links.values()].sort((a, b) => a.born - b.born);
      for (const l of ls) {
        const a = s.nodes.get(l.source)!;
        const b = s.nodes.get(l.target)!;
        const t = clamp01((now - l.born) / 900);
        const ax = X(a.x), ay = Y(a.y);
        const bx = ax + (X(b.x) - ax) * t;
        const by = ay + (Y(b.y) - ay) * t;
        const fresh = 1 - clamp01((now - l.born - 900) / 4000);
        ctx.save();
        ctx.lineCap = "round";
        if (fresh > 0) {
          ctx.strokeStyle = l.kind === "intro" ? SUN : TOMATO;
          ctx.globalAlpha = 0.35 * fresh;
          ctx.lineWidth = 16 * nodeScale;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (l.kind === "intro") {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 7 * nodeScale;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.strokeStyle = SUN;
          ctx.lineWidth = 4 * nodeScale;
          ctx.stroke();
        } else if (l.kind === "photo") {
          ctx.strokeStyle = TOMATO;
          ctx.lineWidth = 5 * nodeScale;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        } else if (l.kind === "bump") {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3.5 * nodeScale;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        } else {
          ctx.strokeStyle = INK;
          ctx.globalAlpha = l.kind === "stan" ? 0.18 : 0.4;
          ctx.lineWidth = (l.kind === "stan" ? 1.5 : 2.5) * nodeScale;
          ctx.setLineDash(l.kind === "calendar" ? [6, 6] : []);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        if (l.kind === "photo" && t === 1) {
          ctx.globalAlpha = 1;
          ctx.font = `${Math.round(20 * nodeScale)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("📸", (ax + bx) / 2, (ay + by) / 2);
        }
        ctx.restore();
      }

      // Pulses.
      s.pulses = s.pulses.filter((p) => now - p.at < 1800);
      for (const p of s.pulses) {
        const n = s.nodes.get(p.id);
        if (!n) continue;
        const t = (now - p.at) / 1800;
        ctx.save();
        ctx.strokeStyle = TOMATO;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = 6 * (1 - t) + 1;
        ctx.beginPath();
        ctx.arc(X(n.x), Y(n.y), (radius(n) + 8 + t * 70) * nodeScale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Nodes.
      const ns = [...s.nodes.values()].sort((a, b) => Number(a.isCreator) - Number(b.isCreator) || a.born - b.born);
      for (const n of ns) {
        const t = clamp01((now - n.born) / 650);
        const pop = t === 1 ? 1 : Math.max(0, easeOutBack(t));
        const r = radius(n) * nodeScale * pop;
        if (r <= 0.5) continue;
        const x = X(n.x), y = Y(n.y);
        const off = 3.5 * nodeScale * pop;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + off, y + off, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = n.isCreator ? TOMATO : n.hasVibe ? SUN : PAPER;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        if (n.isCreator) {
          ctx.fillStyle = PAPER;
          ctx.font = `900 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("★", x, y + 1);
        }
        // Label with a paper halo so it reads over lines.
        const fs = Math.round((n.isCreator ? 26 : 17) * nodeScale);
        ctx.font = `${n.isCreator ? 900 : 800} ${fs}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.globalAlpha = t;
        ctx.lineJoin = "round";
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAPER;
        ctx.strokeText(n.name, x, y + r + 6);
        ctx.fillStyle = INK;
        ctx.fillText(n.name, x, y + r + 6);
        ctx.globalAlpha = 1;
      }
    };

    const loop = (now: number) => {
      step();
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />;
}
