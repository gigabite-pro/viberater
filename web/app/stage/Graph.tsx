"use client";
// Hand-rolled force layout on a <canvas> (no deps). Decluttered for a projector: background links
// (seed friends, creator fans) are faint, only real-world links (bump, photo, intro, met before)
// are bold, and labels are placed by priority so they never overlap.
// Interactive: scroll / pinch to zoom, drag the background to pan, drag a person to move them,
// hover or tap a person to light up their connections and open a details card. After ~25s with
// no input the view drops the selection and goes back to auto-fitting everyone.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import css from "./stage.module.css";

export type GNode = { id: string; name: string; isCreator: boolean; hasVibe: boolean; tags: string[] };
/** `photo`: signed URL of the bump photo on this connection (kind "photo"), newest wins on a node. */
export type GLink = {
  source: string;
  target: string;
  kind: string;
  score?: number;
  photo?: string | null;
  /** Stable id of the photo (`a_b_v`); the URL itself may be re-signed. */
  photoId?: string;
  photoAt?: string | null;
};

type SimNode = GNode & { x: number; y: number; vx: number; vy: number; born: number; deg: number; pinned: boolean; photo: string | null };
type SimLink = GLink & { key: string; born: number };

const PAPER = "#FAF7F0";
const INK = "#111111";
const TOMATO = "#FF4F1F";
const SUN = "#FFC93C";

const IDLE_MS = 25_000;
const ACTIVE_MS = 60_000;
/** Real-world connections: drawn bold. Everything else is background. */
const STRONG = new Set(["bump", "photo", "intro", "calendar", "qr"]);
const KIND_RANK: Record<string, number> = { photo: 6, intro: 5, bump: 4, calendar: 3, qr: 2, stan: 1, seed: 0 };
const KIND_ICON: Record<string, string> = { photo: "📸", intro: "🔓", bump: "🤝", calendar: "📅", qr: "🔗", stan: "★", seed: "👥" };
const KIND_LABEL: Record<string, string> = {
  photo: "photo bump",
  intro: "vouched intro",
  bump: "bumped",
  calendar: "met before",
  qr: "connected",
  stan: "fan",
  seed: "friends",
};

const linkKey = (l: GLink) => `${l.kind}:${[l.source, l.target].sort().join(":")}`;
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
// People with a bump photo get a bigger circle with their photo in it.
const radius = (n: { isCreator: boolean; deg: number; photo?: string | null }) =>
  n.isCreator ? 26 : n.photo ? 24 : 9 + Math.min(6, n.deg * 0.6);

export default function Graph({
  nodes,
  links,
  pulse,
  selectRequest,
}: {
  nodes: GNode[];
  links: GLink[];
  pulse: { ids: string[]; at: number } | null;
  /** Ask the graph to select (and fly to) a person, e.g. from a ticker tap. */
  selectRequest?: { id: string; at: number } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const sim = useRef({
    nodes: new Map<string, SimNode>(),
    links: new Map<string, SimLink>(),
    pulses: [] as { id: string; at: number }[],
    active: new Map<string, number>(),
    cam: { x: 0, y: 0, s: 1 },
    heat: 1,
    first: true,
    hover: null as string | null,
    selected: null as string | null,
    follow: false,
    lastUser: -Infinity,
    zoomBy: null as ((f: number) => void) | null,
    images: new Map<string, HTMLImageElement>(),
    /** Simulation steps still to run fast-forward (first load: show a settled layout at once). */
    prewarm: 0,
  });

  const select = useCallback((id: string | null, follow = false) => {
    const s = sim.current;
    s.selected = id;
    s.follow = follow && !!id;
    s.lastUser = performance.now();
    setSelected(id);
  }, []);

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
      const r = anchor ? 40 : s.first ? 80 + Math.random() * 320 : 220;
      s.nodes.set(n.id, {
        ...n,
        x: (anchor?.x ?? s.cam.x) + Math.cos(a) * r,
        y: (anchor?.y ?? s.cam.y) + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        born: s.first ? now - 10_000 : now,
        deg: 0,
        pinned: false,
        photo: null,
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
    // Each person's newest bump photo becomes their circle (creators keep their star).
    const newest = new Map<string, { url: string; at: string }>();
    for (const l of s.links.values()) {
      if (!l.photo) continue;
      for (const id of [l.source, l.target]) {
        const cur = newest.get(id);
        if (!cur || (l.photoAt ?? "") > cur.at) newest.set(id, { url: l.photo, at: l.photoAt ?? "" });
      }
    }
    for (const n of s.nodes.values()) {
      n.photo = n.isCreator ? null : (newest.get(n.id)?.url ?? null);
      if (n.photo && !s.images.has(n.photo)) {
        const img = new Image();
        img.decoding = "async";
        img.src = n.photo;
        s.images.set(n.photo, img);
      }
    }
    if (added) s.heat = Math.max(s.heat, s.first ? 1 : 0.6);
    if (s.first && nodes.length) s.prewarm = 300;
    if (nodes.length) s.first = false;
    if (s.selected && !s.nodes.has(s.selected)) select(null);
  }, [nodes, links, select]);

  useEffect(() => {
    if (!pulse) return;
    const s = sim.current;
    const now = performance.now();
    for (const id of pulse.ids) {
      s.pulses.push({ id, at: now });
      s.active.set(id, now);
    }
  }, [pulse]);

  useEffect(() => {
    if (selectRequest && sim.current.nodes.has(selectRequest.id)) select(selectRequest.id, true);
  }, [selectRequest, select]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const s = sim.current;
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

    const nodeScale = () => Math.max(0.6, Math.min(1.5, s.cam.s));
    const toWorld = (px: number, py: number) => ({ x: (px - w / 2) / s.cam.s + s.cam.x, y: (py - h / 2) / s.cam.s + s.cam.y });
    const hitTest = (px: number, py: number): SimNode | null => {
      const ns = nodeScale();
      let best: SimNode | null = null;
      let bestD = Infinity;
      for (const n of s.nodes.values()) {
        const sx = (n.x - s.cam.x) * s.cam.s + w / 2;
        const sy = (n.y - s.cam.y) * s.cam.s + h / 2;
        const d = Math.hypot(sx - px, sy - py);
        if (d < radius(n) * ns + 6 && d < bestD) {
          best = n;
          bestD = d;
        }
      }
      return best;
    };
    const zoomAt = (px: number, py: number, f: number) => {
      const before = toWorld(px, py);
      s.cam.s = Math.max(0.1, Math.min(6, s.cam.s * f));
      const after = toWorld(px, py);
      s.cam.x += before.x - after.x;
      s.cam.y += before.y - after.y;
      s.follow = false;
      s.lastUser = performance.now();
    };
    s.zoomBy = (f) => zoomAt(w / 2, h / 2, f);

    // ------------------------------------------------------------------ input
    const local = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { id: string | null; sx: number; sy: number; lx: number; ly: number; moved: boolean } | null = null;
    let pinch: { d: number; mx: number; my: number } | null = null;
    const pinchState = () => {
      const [a, b] = [...pointers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };

    const onDown = (e: PointerEvent) => {
      const p = local(e);
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        if (drag?.id) s.nodes.get(drag.id)!.pinned = false;
        drag = null;
        pinch = pinchState();
        return;
      }
      const hit = hitTest(p.x, p.y);
      drag = { id: hit?.id ?? null, sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false };
      s.lastUser = performance.now();
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
      if (pinch && pointers.size === 2) {
        const next = pinchState();
        zoomAt(next.mx, next.my, next.d / pinch.d);
        s.cam.x -= (next.mx - pinch.mx) / s.cam.s;
        s.cam.y -= (next.my - pinch.my) / s.cam.s;
        pinch = next;
        return;
      }
      if (drag) {
        if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 5) drag.moved = true;
        if (drag.moved) {
          if (drag.id) {
            const n = s.nodes.get(drag.id);
            if (n) {
              const wp = toWorld(p.x, p.y);
              n.x = wp.x;
              n.y = wp.y;
              n.vx = n.vy = 0;
              n.pinned = true;
              s.heat = Math.max(s.heat, 0.35);
            }
          } else {
            s.cam.x -= (p.x - drag.lx) / s.cam.s;
            s.cam.y -= (p.y - drag.ly) / s.cam.s;
            s.follow = false;
          }
          s.lastUser = performance.now();
        }
        drag.lx = p.x;
        drag.ly = p.y;
        canvas.style.cursor = "grabbing";
        return;
      }
      const hit = hitTest(p.x, p.y);
      s.hover = hit?.id ?? null;
      canvas.style.cursor = hit ? "pointer" : "grab";
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!drag) return;
      if (!drag.moved) {
        if (drag.id) select(drag.id === s.selected ? null : drag.id, true);
        else select(null);
      }
      if (drag.id) {
        const n = s.nodes.get(drag.id);
        if (n) n.pinned = false;
      }
      drag = null;
      canvas.style.cursor = s.hover ? "pointer" : "grab";
    };
    const onLeave = () => {
      if (!drag) s.hover = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.style.cursor = "grab";
    canvas.style.touchAction = "none";

    // ------------------------------------------------------------------ physics
    const repel = (a: SimNode, b: SimNode, heat: number) => {
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let d2 = dx * dx + dy * dy;
      if (d2 < 1) {
        dx = Math.random() - 0.5;
        dy = Math.random() - 0.5;
        d2 = 1;
      }
      if (d2 > 640_000) return;
      const d = Math.sqrt(d2);
      let f = (6500 * heat) / d2;
      // Hard-ish collision so circles (and the label under them) don't overlap.
      const minD = radius(a) + radius(b) + 22;
      if (d < minD) f += (minD - d) * 0.25;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    };

    const step = (now: number) => {
      const ns = [...s.nodes.values()];
      const heat = Math.max(0.1, s.heat); // never fully frozen: keeps a gentle "alive" drift
      s.heat *= 0.995;
      const aspect = h > 0 ? Math.max(1, Math.min(2.2, w / h)) : 1;
      if (ns.length <= 400) {
        for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) repel(ns[i], ns[j], heat);
      } else {
        // Big networks: only nearby pairs (grid buckets), so it stays smooth at a few thousand.
        const CELL = 220;
        const grid = new Map<string, SimNode[]>();
        for (const n of ns) {
          const k = `${Math.floor(n.x / CELL)},${Math.floor(n.y / CELL)}`;
          (grid.get(k) ?? grid.set(k, []).get(k)!).push(n);
        }
        for (const [k, bucket] of grid) {
          const [gx, gy] = k.split(",").map(Number);
          for (let ox = 0; ox <= 1; ox++)
            for (let oy = -1; oy <= 1; oy++) {
              if (ox === 0 && oy < 0) continue;
              const other = ox === 0 && oy === 0 ? bucket : grid.get(`${gx + ox},${gy + oy}`);
              if (!other) continue;
              for (let i = 0; i < bucket.length; i++)
                for (let j = other === bucket ? i + 1 : 0; j < other.length; j++) repel(bucket[i], other[j], heat);
            }
        }
      }
      for (const l of s.links.values()) {
        const a = s.nodes.get(l.source)!;
        const b = s.nodes.get(l.target)!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const strong = STRONG.has(l.kind);
        const rest = strong ? 110 : l.kind === "stan" ? 260 : 150;
        const k = strong ? 0.04 : l.kind === "stan" ? 0.006 : 0.015;
        const f = (d - rest) * k * heat;
        a.vx += (dx / d) * f;
        a.vy += (dy / d) * f;
        b.vx -= (dx / d) * f;
        b.vy -= (dy / d) * f;
      }
      for (const n of ns) {
        if (n.pinned) continue;
        const g = (n.isCreator ? 0.015 : n.deg ? 0.003 : 0.006) * heat;
        n.vx -= n.x * g;
        n.vy -= n.y * g * aspect; // squash vertically so the cloud fills a wide card
        n.vx *= 0.8;
        n.vy *= 0.8;
        const v = Math.hypot(n.vx, n.vy);
        if (v > 12) {
          n.vx *= 12 / v;
          n.vy *= 12 / v;
        }
        n.x += n.vx;
        n.y += n.vy;
      }

      // Camera: follow a selection from the ticker; otherwise auto-fit once nobody's touched it.
      const idle = now - s.lastUser > IDLE_MS;
      if (idle && s.selected) {
        s.selected = null;
        s.follow = false;
        setSelected(null);
      }
      const target = s.selected && s.follow ? s.nodes.get(s.selected) : null;
      if (target) {
        // Sit the person left of centre so the details card (top-right) doesn't cover them.
        const cardW = detailRef.current?.offsetWidth ?? 0;
        const tx = target.x + Math.min(cardW / 2 + 12, w * 0.3) / s.cam.s;
        s.cam.x += (tx - s.cam.x) * 0.08;
        s.cam.y += (target.y - s.cam.y) * 0.08;
        s.cam.s += (Math.max(s.cam.s, 1.1) - s.cam.s) * 0.08;
      } else if (idle && ns.length) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const n of ns) {
          x0 = Math.min(x0, n.x);
          y0 = Math.min(y0, n.y);
          x1 = Math.max(x1, n.x);
          y1 = Math.max(y1, n.y);
        }
        const padX = 70;
        const padTop = 70;
        const padBottom = 90; // legend
        const sc = Math.min(1.6, Math.min(w / (x1 - x0 + padX * 2), (h - padTop - padBottom) / (y1 - y0 + 40)));
        s.cam.s += (sc - s.cam.s) * 0.04;
        s.cam.x += ((x0 + x1) / 2 - s.cam.x) * 0.04;
        const cyTarget = (y0 + y1) / 2 + (padBottom - padTop) / 2 / Math.max(sc, 0.01);
        s.cam.y += (cyTarget - s.cam.y) * 0.04;
      }
    };

    // ------------------------------------------------------------------ drawing
    const widths = new Map<string, number>();
    const textWidth = (font: string, text: string) => {
      const k = `${font}|${text}`;
      let v = widths.get(k);
      if (v === undefined) {
        ctx.font = font;
        v = ctx.measureText(text).width;
        if (widths.size > 5000) widths.clear();
        widths.set(k, v);
      }
      return v;
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const { x: cx, y: cy, s: sc } = s.cam;
      const X = (x: number) => (x - cx) * sc + w / 2;
      const Y = (y: number) => (y - cy) * sc + h / 2;
      const nsc = nodeScale();
      for (const [id, at] of s.active) if (now - at > ACTIVE_MS) s.active.delete(id);

      const focus = s.selected ?? s.hover;
      const near = new Set<string>();
      const strongIds = new Set<string>();
      for (const l of s.links.values()) {
        if (STRONG.has(l.kind)) {
          strongIds.add(l.source);
          strongIds.add(l.target);
        }
        if (focus && (l.source === focus || l.target === focus)) {
          near.add(l.source);
          near.add(l.target);
        }
      }
      if (focus) near.add(focus);

      // Links: background first, real-world ones on top, fresh ones last.
      const ls = [...s.links.values()].sort(
        (a, b) => Number(STRONG.has(a.kind)) - Number(STRONG.has(b.kind)) || a.born - b.born,
      );
      for (const l of ls) {
        const a = s.nodes.get(l.source)!;
        const b = s.nodes.get(l.target)!;
        const t = clamp01((now - l.born) / 900);
        const ax = X(a.x), ay = Y(a.y);
        const bx = ax + (X(b.x) - ax) * t;
        const by = ay + (Y(b.y) - ay) * t;
        const touching = !!focus && (l.source === focus || l.target === focus);
        const dim = !!focus && !touching;
        const fresh = 1 - clamp01((now - l.born - 900) / 4000);
        ctx.save();
        ctx.lineCap = "round";
        const line = (color: string, width: number, alpha: number, dash: number[] = []) => {
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha * (dim ? 0.15 : 1);
          ctx.lineWidth = width * nsc;
          ctx.setLineDash(dash);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        };
        if (fresh > 0 && !dim) line(l.kind === "intro" ? SUN : TOMATO, 16, 0.35 * fresh);
        if (l.kind === "intro") {
          line(INK, 7, 1);
          line(SUN, 4, 1);
        } else if (l.kind === "photo") line(TOMATO, 5, 1);
        else if (l.kind === "bump") line(INK, 3.5, 1);
        else if (l.kind === "calendar" || l.kind === "qr") line(INK, 2.5, 0.55, l.kind === "calendar" ? [6, 6] : []);
        else if (touching) line(l.kind === "stan" ? TOMATO : INK, 2, 0.7);
        else line(l.kind === "stan" ? TOMATO : INK, 1, l.kind === "stan" ? 0.1 : 0.08);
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
        ctx.arc(X(n.x), Y(n.y), (radius(n) + 8 + t * 70) * nsc, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Nodes.
      const ns = [...s.nodes.values()].sort(
        (a, b) => Number(a.isCreator) - Number(b.isCreator) || Number(near.has(a.id)) - Number(near.has(b.id)) || a.born - b.born,
      );
      type Label = { n: SimNode; x: number; y: number; alt: number; prio: number; alpha: number };
      const labels: Label[] = [];
      for (const n of ns) {
        const t = clamp01((now - n.born) / 650);
        const pop = t === 1 ? 1 : Math.max(0, easeOutBack(t));
        const r = radius(n) * nsc * pop;
        if (r <= 0.5) continue;
        const x = X(n.x), y = Y(n.y);
        if (x < -60 || y < -60 || x > w + 60 || y > h + 60) continue;
        const dim = !!focus && !near.has(n.id);
        ctx.globalAlpha = dim ? 0.22 : 1;
        const off = 3 * nsc * pop;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + off, y + off, r, 0, Math.PI * 2);
        ctx.fill();
        const img = n.photo ? s.images.get(n.photo) : undefined;
        if (img && img.complete && img.naturalWidth) {
          // Square crop from the upper-middle of the photo (selfies: faces sit high).
          const iw = img.naturalWidth;
          const ih = img.naturalHeight;
          const side = Math.min(iw, ih);
          ctx.save();
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, (iw - side) / 2, (ih - side) * 0.3, side, side, x - r, y - r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = n.isCreator ? TOMATO : n.hasVibe || n.photo ? SUN : PAPER;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.lineWidth = n.photo ? 3 : 2.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        if (n.id === s.selected || n.id === s.hover) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = TOMATO;
          ctx.beginPath();
          ctx.arc(x, y, r + 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (n.isCreator) {
          ctx.fillStyle = PAPER;
          ctx.font = `900 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("★", x, y + 1);
        }
        ctx.globalAlpha = 1;
        const prio =
          n.id === focus ? 1e6 : near.has(n.id) ? 1e5 : n.isCreator ? 1e4 : s.active.has(n.id) ? 5e3 : strongIds.has(n.id) ? 2e3 : n.deg;
        if (!focus || near.has(n.id) || n.isCreator) labels.push({ n, x, y: y + r + 5, alt: y - r - 5, prio, alpha: t });
      }

      // Labels: highest priority first, skip any that would overlap one already placed.
      labels.sort((a, b) => b.prio - a.prio);
      const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      for (const lb of labels) {
        const big = lb.n.isCreator || lb.n.id === focus;
        const fs = Math.round((big ? 24 : 16) * nsc);
        const font = `${big ? 900 : 800} ${fs}px system-ui, -apple-system, sans-serif`;
        const tw = textWidth(font, lb.n.name);
        const boxAt = (top: number) => ({ x0: lb.x - tw / 2 - 3, y0: top - 1, x1: lb.x + tw / 2 + 3, y1: top + fs + 2 });
        const free = (b: { x0: number; y0: number; x1: number; y1: number }) =>
          !placed.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0);
        // Below the circle first; important people may fall back to above it.
        let top = lb.y;
        if (!free(boxAt(top))) {
          top = lb.alt - fs;
          if (lb.prio < 1e4 || !free(boxAt(top))) continue;
        }
        placed.push(boxAt(top));
        ctx.font = font;
        ctx.globalAlpha = lb.alpha;
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAPER;
        ctx.strokeText(lb.n.name, lb.x, top);
        ctx.fillStyle = INK;
        ctx.fillText(lb.n.name, lb.x, top);
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      // Fast-forward the first layout (a few frames of many steps each) instead of animating chaos.
      const iters = s.prewarm > 0 ? (s.nodes.size > 500 ? 4 : 50) : 1;
      for (let i = 0; i < iters; i++) step(now);
      s.prewarm = Math.max(0, s.prewarm - iters);
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      s.zoomBy = null;
    };
  }, [select]);

  // Details card for the selected person.
  const detail = useMemo(() => {
    if (!selected) return null;
    const node = nodes.find((n) => n.id === selected);
    if (!node) return null;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const best = new Map<string, string>();
    for (const l of links) {
      const other = l.source === selected ? l.target : l.target === selected ? l.source : null;
      if (!other || !byId.has(other)) continue;
      const prev = best.get(other);
      if (!prev || (KIND_RANK[l.kind] ?? 0) > (KIND_RANK[prev] ?? 0)) best.set(other, l.kind);
    }
    const people = [...best.entries()]
      .map(([id, kind]) => ({ id, kind, name: byId.get(id)!.name, isCreator: byId.get(id)!.isCreator }))
      .sort((a, b) => (KIND_RANK[b.kind] ?? 0) - (KIND_RANK[a.kind] ?? 0) || a.name.localeCompare(b.name));
    const irl = people.filter((p) => STRONG.has(p.kind)).length;
    const photos = links
      .filter((l) => l.photo && (l.source === selected || l.target === selected))
      .map((l) => ({ url: l.photo!, at: l.photoAt ?? "", with: byId.get(l.source === selected ? l.target : l.source)?.name ?? "someone" }))
      .sort((a, b) => b.at.localeCompare(a.at));
    return { node, people, irl, photos };
  }, [selected, nodes, links]);

  return (
    <>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
      {detail ? (
        <aside ref={detailRef} className={css.detail}>
          <button className={css.detailClose} onClick={() => select(null)} aria-label="Close">
            ×
          </button>
          <div className={css.detailName}>
            {detail.node.isCreator ? <span className={css.detailBadge}>★ creator</span> : null}
            {detail.node.name}
          </div>
          {detail.node.tags.length ? (
            <div className={css.detailTags}>
              {detail.node.tags.map((t) => (
                <span key={t}>{t.replace(/-/g, " ")}</span>
              ))}
            </div>
          ) : null}
          {detail.photos.length ? (
            <div className={`${css.detailPhotos} ${detail.photos.length === 1 ? css.detailPhotosOne : ""}`}>
              {detail.photos.slice(0, 8).map((p) => (
                <figure key={p.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`${detail.node.name} with ${p.with}`} />
                  <figcaption>with {p.with}</figcaption>
                </figure>
              ))}
            </div>
          ) : null}
          <div className={css.detailStats}>
            <b>{detail.people.length}</b> connections · <b>{detail.irl}</b> met IRL
          </div>
          <ul className={css.detailList}>
            {detail.people.slice(0, 14).map((p) => (
              <li key={p.id}>
                <button onClick={() => select(p.id, true)}>
                  <span className={css.detailIcon}>{KIND_ICON[p.kind] ?? "·"}</span>
                  <b>{p.name}</b>
                  <small>{KIND_LABEL[p.kind] ?? p.kind}</small>
                </button>
              </li>
            ))}
          </ul>
          {detail.people.length > 14 ? <div className={css.detailMore}>+{detail.people.length - 14} more</div> : null}
        </aside>
      ) : null}
      <div className={css.zoomCtl}>
        <button onClick={() => sim.current.zoomBy?.(1.3)} aria-label="Zoom in">
          +
        </button>
        <button onClick={() => sim.current.zoomBy?.(1 / 1.3)} aria-label="Zoom out">
          −
        </button>
        <button
          onClick={() => {
            select(null);
            sim.current.lastUser = -Infinity;
          }}
        >
          Fit
        </button>
      </div>
    </>
  );
}
