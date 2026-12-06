"use client";
// The projector. Boots from /api/stage/recent (so it starts at "now", not at event #1), then polls
// /api/stage/feed every 1.5s and /api/stage/network (single-query twin of /api/stage/graph) when something graph-shaped happens.
// Keys: F = fullscreen, 1 = test unblur flourish, 2 = test photo flourish (local only, no writes).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { OFFER_BADGE } from "@viberater/shared";
import Graph, { type GLink, type GNode } from "./Graph";
import { describe, smsSegs, type Ctx, type Flourish, type StageEvent, type TickerItem } from "./describe";
import s from "./stage.module.css";

type GraphData = { nodes: GNode[]; links: GLink[]; stats: { users: number; edges: number; intros: number } };
type Live = { id: string; title: string; place: string | null; here: number } | null;
type Recent = { lastId: number; events: StageEvent[]; lures: Record<string, string>; live: Live };
type Photo = { key: string; names: string; event: string | null; url: string | null; at: string };

const POLL_MS = 1500;
const GRAPH_MS = 8000;
const FLOURISH_MS = 4600;
const MAX_ITEMS = 150;
const GRAPH_KINDS = new Set(["user_joined", "profile", "edge", "unedge", "intro_requested", "unblur", "checkin"]);
const PHOTOS_MS = 4000;

/** fetch + JSON with a hard timeout, so a hung DB connection can't stall the projector. */
async function getJson<T>(url: string, timeoutMs = 20_000): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { cache: "no-store", signal: ac.signal });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Stage() {
  const [graph, setGraph] = useState<GraphData>({ nodes: [], links: [], stats: { users: 0, edges: 0, intros: 0 } });
  const [items, setItems] = useState<TickerItem[]>([]);
  const [queue, setQueue] = useState<Flourish[]>([]);
  const [pulse, setPulse] = useState<{ ids: string[]; at: number } | null>(null);
  const [live, setLive] = useState<Live>(null);
  const [offline, setOffline] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const seenPhotos = useRef<Set<string> | null>(null);
  const photosRef = useRef<Photo[]>([]);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  const [, setTick] = useState(0);
  const [selectReq, setSelectReq] = useState<{ id: string; at: number } | null>(null);
  const [unseen, setUnseen] = useState(0);
  const tickerRef = useRef<HTMLDivElement>(null);

  const lastId = useRef<number | null>(null);
  const lures = useRef<Record<string, string>>({});
  const graphRef = useRef(graph);
  const graphSig = useRef("");
  const graphTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graphBusy = useRef(false);
  const graphDirty = useRef(false);
  // First signed URL seen per photo, reused (R2 links are valid 6h) so polls don't re-download.
  const photoUrls = useRef(new Map<string, { url: string; at: number }>());
  const stableUrl = useCallback((id: string, url: string | null | undefined): string | null => {
    if (!url) return null;
    const hit = photoUrls.current.get(id);
    if (hit && Date.now() - hit.at < 4 * 3600_000) return hit.url;
    photoUrls.current.set(id, { url, at: Date.now() });
    return url;
  }, []);

  const ctx = useCallback((): Ctx => {
    const byId = new Map(graphRef.current.nodes.map((n) => [n.id, n.name]));
    const creators = graphRef.current.nodes.filter((n) => n.isCreator);
    return {
      nameOf: (id) => (typeof id === "string" ? (byId.get(id) ?? null) : null),
      lureTitle: (id) => (typeof id === "string" ? (lures.current[id] ?? null) : null),
      creatorName: creators.length === 1 ? creators[0].name : null,
    };
  }, []);

  // One graph request at a time; anything asked for meanwhile triggers one follow-up fetch.
  const loadGraph = useCallback(async (): Promise<void> => {
    if (graphBusy.current) {
      graphDirty.current = true;
      return;
    }
    graphBusy.current = true;
    try {
      const raw = await getJson<GraphData>("/api/stage/network");
      const g = { ...raw, links: raw.links.map((l) => (l.photo ? { ...l, photo: stableUrl(l.photoId ?? l.photo, l.photo) } : l)) };
      const sig = JSON.stringify(g);
      if (sig !== graphSig.current) {
        graphSig.current = sig;
        graphRef.current = g;
        setGraph(g);
      }
    } catch {
      /* keep the last good graph on screen */
    } finally {
      graphBusy.current = false;
    }
    if (graphDirty.current) {
      graphDirty.current = false;
      return loadGraph();
    }
  }, [stableUrl]);

  const scheduleGraph = useCallback(() => {
    if (graphTimer.current) clearTimeout(graphTimer.current);
    graphTimer.current = setTimeout(() => void loadGraph(), 300);
  }, [loadGraph]);

  /** Folds events into ticker items; bursts of texts collapse into one counting line. */
  const ingest = useCallback(
    (events: StageEvent[], replay: boolean) => {
      const c = ctx();
      const newItems: TickerItem[] = [];
      const flourishes: Flourish[] = [];
      const touched: string[] = [];
      for (const e of events) {
        if (e.kind === "lure" && typeof e.payload.lureId === "string" && typeof e.payload.title === "string") {
          lures.current[e.payload.lureId] = e.payload.title;
          if (!replay) setLive({ id: e.payload.lureId, title: e.payload.title, place: null, here: 0 });
        }
        if (!replay && e.kind === "checkin" && typeof e.payload.here === "number") {
          const here = e.payload.here;
          setLive((l) => (l && l.id === e.payload.lureId ? { ...l, here: Math.max(l.here, here) } : l));
        }
        const d = describe(e, c);
        if (!d.item) continue;
        touched.push(...d.touches);
        if (d.flourish && !replay) flourishes.push(d.flourish);
        newItems.push(d.touches.length ? { ...d.item, ids: d.touches } : d.item);
      }
      if (newItems.length) {
        // Scrolled down reading older lines? Keep the place and offer a "new" pill instead.
        if (!replay && (tickerRef.current?.scrollTop ?? 0) > 40) setUnseen((u) => u + newItems.filter((i) => !i.smsCount).length);
        setItems((prev) => {
          const out = [...prev];
          for (const it of newItems) {
            const top = out[0];
            if (it.smsCount && top?.smsCount && it.at - top.at < 60_000) {
              const count = top.smsCount + 1;
              out[0] = { ...top, smsCount: count, segs: smsSegs(count), at: it.at };
            } else if (it.smsCount && top && it.at - top.at < 10_000) {
              // A text right after an action (lure blast, check-in nudge) rides on that line.
              out[0] = { ...top, texts: (top.texts ?? 0) + 1 };
            } else out.unshift(it);
          }
          return out.slice(0, MAX_ITEMS);
        });
      }
      if (flourishes.length) setQueue((q) => [...q, ...flourishes].slice(0, 6));
      if (touched.length && !replay) setPulse({ ids: [...new Set(touched)], at: Date.now() });
      if (!replay && events.some((e) => GRAPH_KINDS.has(e.kind))) scheduleGraph();
    },
    [ctx, scheduleGraph],
  );

  // Boot + feed polling.
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        if (lastId.current === null) {
          // Names in the replayed lines read better with the graph loaded, but don't wait long for it.
          const graphP = loadGraph();
          const recent = await getJson<Recent>("/api/stage/recent");
          await Promise.race([graphP, sleep(2500)]);
          lures.current = { ...recent.lures, ...lures.current };
          setLive(recent.live);
          lastId.current = recent.lastId;
          ingest(recent.events, true);
        } else {
          for (let page = 0; page < 5 && !stop; page++) {
            const res: { events: StageEvent[] } = await getJson(`/api/stage/feed?after=${lastId.current}`);
            const events = res.events;
            if (!events.length) break;
            lastId.current = events[events.length - 1].id;
            ingest(events, false);
            if (events.length < 100) break;
          }
        }
        setOffline(false);
      } catch {
        setOffline(true);
      }
      if (!stop) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    const g = setInterval(() => void loadGraph(), GRAPH_MS);
    const t = setInterval(() => setTick((x) => x + 1), 10_000);
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(g);
      clearInterval(t);
    };
  }, [ingest, loadGraph]);

  // Polaroid wall: newest bump photos. A photo that appears after boot also gets its own
  // full-screen moment with the actual picture in it.
  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const got = await getJson<{ photos: Photo[] }>("/api/stage/photos");
        const r = { photos: got.photos.map((p) => ({ ...p, url: stableUrl(p.key, p.url) })) };
        if (stop) return;
        if (seenPhotos.current) {
          const fresh = r.photos.filter((p) => !seenPhotos.current!.has(p.key) && p.url);
          if (fresh.length) {
            setQueue((q) =>
              [
                ...q,
                ...fresh.reverse().map((p) => ({
                  key: `ph${p.key}`,
                  tone: "sunshine" as const,
                  kicker: "📸 Photo bump",
                  headline: p.names,
                  sub: p.event ? `just met IRL at ${p.event}.` : "just met IRL.",
                  emoji: "📸",
                  image: p.url ?? undefined,
                })),
              ].slice(0, 6),
            );
          }
        }
        seenPhotos.current = new Set(r.photos.map((p) => p.key));
        setPhotos(r.photos);
      } catch {
        /* keep the wall */
      }
    };
    void load();
    const iv = setInterval(load, PHOTOS_MS);
    return () => {
      stop = true;
      clearInterval(iv);
    };
  }, [stableUrl]);

  // Flourish queue: show the head for a few seconds, then the next.
  const current = queue[0] ?? null;
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), FLOURISH_MS);
    return () => clearTimeout(t);
  }, [current]);

  // Rehearsal keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen().catch(() => {});
        return;
      }
      const ns = graphRef.current.nodes.filter((n) => !n.isCreator);
      const pick = () => ns[Math.floor(Math.random() * ns.length)]?.name ?? "Ana";
      if (e.key === "1") {
        setQueue((q) => [
          ...q,
          { key: `t${Date.now()}`, tone: "tomato", emoji: "🔓", kicker: `🔓 ${pick()} vouched`, headline: `${pick()} ↔ ${pick()}`, sub: "Unblurred! 87% vibe match." },
        ]);
      } else if (e.key === "2") {
        setQueue((q) => [
          ...q,
          { key: `t${Date.now()}`, tone: "sunshine", emoji: "📸", kicker: "📸 Photo bump", headline: `${pick()} + ${pick()}`, sub: "just met IRL. The pic is on the graph.", image: photosRef.current[0]?.url ?? undefined },
        ]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const creator = useMemo(() => graph.nodes.find((n) => n.isCreator)?.name ?? null, [graph.nodes]);


  return (
    <div className={s.root}>
      <header className={s.header}>
        <div className={s.logo}>
          Vibe<span>-</span>Rater
        </div>
        <div className={s.liveChip}>
          <i className={offline ? s.dotOff : s.dot} /> {offline ? "Reconnecting" : "Live"}
        </div>
        {live ? (
          <div className={s.eventChip} title={live.title}>
            <TicketIcon />
            <span className={s.chipText}>{live.title}</span>
            {live.here > 0 ? <b className={s.chipCount}>· {live.here} here</b> : null}
          </div>
        ) : creator ? (
          <div className={s.eventChip}>
            <span className={s.chipText}>★ {creator}&apos;s crew</span>
          </div>
        ) : null}
        <div className={s.offerChip}>
          <TicketIcon />
          <span className={s.chipText}>{OFFER_BADGE.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "")}</span>
        </div>
        <div className={s.counters}>
          <Counter label="People" value={graph.stats.users} />
          <Counter label="Connections" value={graph.stats.edges} />
          <Counter label="Intros" value={graph.stats.intros} hot />
        </div>
      </header>

      <main className={s.main}>
        <section className={s.graphCard}>
          <Graph nodes={graph.nodes} links={graph.links} pulse={pulse} selectRequest={selectReq} />
          <div className={s.legend}>
            <span>
              <i className={s.lgCreator} /> creator
            </span>
            <span>
              <i className={s.lgVibe} /> has a vibe
            </span>
            <span>
              <i className={s.lgBump} /> bumped
            </span>
            <span>
              <i className={s.lgPhoto} /> 📸 photo
            </span>
            <span>
              <i className={s.lgIntro} /> vouched intro
            </span>
          </div>
          {graph.nodes.length === 0 ? <div className={s.empty}>Waiting for the first vibe…</div> : null}
        </section>

        <section className={s.tickerWrap}>
          {unseen > 0 ? (
            <button className={s.newPill} onClick={() => tickerRef.current?.scrollTo({ top: 0, behavior: "smooth" })}>
              ↑ {unseen} new
            </button>
          ) : null}
          <div
            ref={tickerRef}
            className={s.ticker}
            onScroll={(e) => {
              if (e.currentTarget.scrollTop < 20) setUnseen(0);
            }}
          >
            {items.length === 0 ? <div className={s.tickerEmpty}>Nothing yet. Text the keyword and watch this light up.</div> : null}
            {items.map((it) => (
              <article
                key={it.key}
                className={`${s.item} ${s[it.tone]} ${it.ids?.length ? s.clickable : ""}`}
                onClick={it.ids?.length ? () => setSelectReq({ id: it.ids![0], at: Date.now() }) : undefined}
              >
                <div className={s.emoji}>{it.emoji}</div>
                <div className={s.text}>
                  {it.segs.map((seg, i) => (typeof seg === "string" ? <span key={i}>{seg}</span> : <b key={i}>{seg.name}</b>))}
                  <small className={s.ago}>
                    {ago(it.at)}
                    {it.texts ? <span className={s.texts}>💬 {it.texts === 1 ? "a text went out" : `${it.texts} texts went out`}</span> : null}
                  </small>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {photos.length > 0 ? (
        <section className={s.wall}>
          <div className={s.wallLabel}>📸 Met IRL</div>
          {photos.map((p, i) => (
            <figure key={p.key} className={s.polaroid} style={{ ["--tilt" as string]: `${((i * 37) % 9) - 4}deg` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.url ? <img src={p.url} alt={p.names} /> : <div className={s.noPhoto} />}
              <figcaption>{p.names}</figcaption>
            </figure>
          ))}
        </section>
      ) : null}

      {current ? <FlourishView key={current.key} f={current} /> : null}
    </div>
  );
}

function Counter({ label, value, hot }: { label: string; value: number; hot?: boolean }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const v = Math.round(from + (value - from) * (1 - Math.pow(1 - t, 3)));
      shownRef.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <div className={`${s.counter} ${hot ? s.counterHot : ""}`}>
      <div key={value} className={s.counterNum}>
        {shown}
      </div>
      <div className={s.counterLabel}>{label}</div>
    </div>
  );
}

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 47) % 100,
  top: i % 2 ? (i * 31 + 7) % 28 : 72 + ((i * 17) % 26), // keep the middle band clear for the text
  size: 18 + ((i * 13) % 34),
  round: i % 3 !== 0,
  color: ["#FF4F1F", "#FFC93C", "#FAF7F0", "#111111"][i % 4],
  delay: (i % 7) * 0.08,
  spin: i % 2 ? 1 : -1,
}));

function FlourishView({ f }: { f: Flourish }) {
  return (
    <div className={`${s.flourish} ${s[`fl_${f.tone}`]}`}>
      {CONFETTI.map((c, i) => (
        <i
          key={i}
          className={s.confetti}
          style={{
            left: `${c.left}%`,
            top: `${c.top}%`,
            width: c.size,
            height: c.size,
            borderRadius: c.round ? "50%" : 6,
            background: c.color,
            animationDelay: `${c.delay}s`,
            ["--spin" as string]: `${c.spin * 200}deg`,
          }}
        />
      ))}
      <div className={s.flCard}>
        {f.image ? (
          <div className={s.flPhoto}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.image} alt={f.headline} />
          </div>
        ) : null}
        <div className={s.flKicker}>{f.kicker}</div>
        <div className={s.flHeadline}>{f.headline}</div>
        <div className={s.flSub}>{f.sub}</div>
      </div>
    </div>
  );
}

function ago(at: number): string {
  const sec = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (sec < 15) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.round(min / 60)}h ago`;
}

/** A ticket in the chip's text colour (the 🎟️ emoji renders as a tiny washed-out sticker). */
function TicketIcon() {
  return (
    <svg className={s.ticket} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M14.5 6.5v2M14.5 11v2M14.5 15.5v2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
