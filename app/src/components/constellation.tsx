// 3D "vibe constellation": you in the middle, your friends on a ring around you, and
// their people (blurred 2nd-degree matches) folded into a little pod next to each friend.
// Tap a friend or a pod and that friend's people fan out around them; tap again to fold
// them back. Stays readable with 50+ people because only what you open is drawn.
// Toon shading + inverted-hull ink outlines so it matches the chunky 2D style.
//
// "preview" mode is a small, untouchable, slowly drifting version for the People tab.
// "full" mode (the graph screen): flick to spin (momentum, a haptic tick every 30°),
// drag up/down to tilt, pinch to zoom, tap to pick. The view turns to face whatever you
// focus and zooms itself to fit.
//
// three.js is imperative: useFrame mutates refs every frame and the gesture writes into
// shared refs. That's the intended R3F pattern, but it trips React Compiler's purity
// rules, so this file opts out of the compiler.
/* eslint-disable react-hooks/immutability, react-hooks/refs, react-hooks/purity, react/no-unknown-property */
"use no memo";
import { Canvas, useFrame, useThree } from "@react-three/fiber/native";
import { useMemo, useRef } from "react";
import { PanResponder, View } from "react-native";
import * as THREE from "three";
import type { SecondDegreeMatch } from "@viberater/shared";
import { GLBoundary } from "@/components/gl-boundary";
import { haptic } from "@/lib/haptics";
import { color } from "@/theme";

interface Friend {
  id: string;
  name: string;
}

export const ME_ID = "__me__";
const NONE: ReadonlySet<string> = new Set();
const CLUSTER = "cluster:";
export const clusterId = (friendId: string) => CLUSTER + friendId;
export const clusterFriend = (id: string): string | null => (id.startsWith(CLUSTER) ? id.slice(CLUSTER.length) : null);

const revealed = (m: SecondDegreeMatch) => m.introState === "INTRO_SENT" || m.introState === "APPROVED";

function matchColor(m: SecondDegreeMatch): string {
  if (revealed(m)) return m.score >= 75 ? color.tomato : color.sunshine;
  return color.grey; // still blurred
}

type Kind = "me" | "friend" | "cluster" | "match";

interface GNode {
  id: string;
  kind: Kind;
  pos: THREE.Vector3;
  radius: number;
  fill: string;
  pulse?: boolean;
  /** Cluster size (pods only). */
  count?: number;
}

type Pair = [THREE.Vector3, THREE.Vector3];

interface Layout {
  nodes: GNode[];
  inkEdges: Pair[];
  greyEdges: Pair[];
  hotEdges: Pair[];
  pulses: THREE.Vector3[][];
  /** How far the furthest node sits from "you" (for auto-fit). */
  reach: number;
  /** Angle of each node around you (for turning the view to face it). */
  angleOf: Map<string, number>;
}

/** Matches grouped by their strongest bridge: warm (bump-photo) intros first, then score. */
function byBridge(matches: SecondDegreeMatch[]): Map<string, SecondDegreeMatch[]> {
  const out = new Map<string, SecondDegreeMatch[]>();
  for (const m of matches) out.set(m.bridgeId, [...(out.get(m.bridgeId) ?? []), m]);
  for (const list of out.values()) list.sort((a, b) => Number(Boolean(b.warm)) - Number(Boolean(a.warm)) || b.score - a.score);
  return out;
}

function layout(friends: Friend[], matches: SecondDegreeMatch[], expanded: ReadonlySet<string>): Layout {
  const origin = new THREE.Vector3(0, 0, 0);
  const n = friends.length;
  const inner = Math.min(4.2, Math.max(1.7, 1.4 + n * 0.16));
  const groups = byBridge(matches);
  const nodes: GNode[] = [{ id: ME_ID, kind: "me", pos: origin, radius: 0.52, fill: color.tomato }];
  const inkEdges: Pair[] = [];
  const greyEdges: Pair[] = [];
  const hotEdges: Pair[] = [];
  const pulses: THREE.Vector3[][] = [];
  const angleOf = new Map<string, number>([[ME_ID, Math.PI / 2]]);
  let reach = inner;

  friends.forEach((f, i) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2;
    const y = Math.sin(i * 2.3) * 0.3;
    const fpos = new THREE.Vector3(Math.cos(a) * inner, y, Math.sin(a) * inner);
    nodes.push({ id: f.id, kind: "friend", pos: fpos, radius: 0.3, fill: color.sunshine });
    angleOf.set(f.id, a);
    inkEdges.push([origin, fpos]);

    const people = groups.get(f.id) ?? [];
    if (people.length === 0) return;

    if (!expanded.has(f.id)) {
      // Folded: one pod, sized by how many people are inside.
      const r = inner + 1.0;
      const cpos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const anyRevealed = people.some(revealed);
      nodes.push({
        id: clusterId(f.id),
        kind: "cluster",
        pos: cpos,
        radius: 0.17 + Math.min(people.length, 25) * 0.011,
        fill: anyRevealed ? color.sunshine : color.paperDeep,
        pulse: people.some((m) => m.introState === "PENDING_BRIDGE"),
        count: people.length,
      });
      angleOf.set(clusterId(f.id), a);
      greyEdges.push([fpos, cpos]);
      if (people.some((m) => m.introState === "PENDING_BRIDGE")) pulses.push([origin, fpos, cpos]);
      reach = Math.max(reach, r + 0.4);
      return;
    }

    // Open: fan this friend's people out in arcs around the friend's angle.
    const shown = people.slice(0, 40);
    let placed = 0;
    for (let ring = 0; placed < shown.length; ring++) {
      const cap = 7 + ring * 3;
      const r = inner + 1.35 + ring * 0.62;
      const step = 0.42 / (1 + ring * 0.25) / Math.max(1, inner / 2.2);
      const inRing = shown.slice(placed, placed + cap);
      inRing.forEach((m, k) => {
        const off = (k - (inRing.length - 1) / 2) * step;
        const ma = a + off;
        const pos = new THREE.Vector3(Math.cos(ma) * r, y + ((k % 3) - 1) * 0.28, Math.sin(ma) * r);
        nodes.push({
          id: m.targetId,
          kind: "match",
          pos,
          radius: 0.13 + (m.score / 100) * 0.15,
          fill: matchColor(m),
          pulse: m.introState === "PENDING_BRIDGE",
        });
        angleOf.set(m.targetId, ma);
        (revealed(m) ? hotEdges : greyEdges).push([fpos, pos]);
        if (m.introState === "PENDING_BRIDGE") pulses.push([origin, fpos, pos]);
        reach = Math.max(reach, r + 0.3);
      });
      placed += inRing.length;
    }
  });

  return { nodes, inkEdges, greyEdges, hotEdges, pulses, reach, angleOf };
}

interface Ctl {
  yaw: number;
  vel: number;
  pitch: number;
  zoom: number;
  fit: number;
  dragging: boolean;
  lastTick: number;
  tap: { x: number; y: number } | null;
}

type Registry = Map<string, THREE.Object3D>;

// Shared GPU resources: one sphere geometry for every node, one material per colour. Building
// fresh geometry + materials per node (x2 for the outline, + pod dots) made opening slow.
const SPHERE = new THREE.SphereGeometry(1, 20, 14);
const DOT = new THREE.SphereGeometry(1, 8, 6);
const toonMats = new Map<string, THREE.MeshToonMaterial>();
const basicMats = new Map<string, THREE.MeshBasicMaterial>();
function toonMat(c: string) {
  let m = toonMats.get(c);
  if (!m) toonMats.set(c, (m = new THREE.MeshToonMaterial({ color: c })));
  return m;
}
function basicMat(c: string, back = false) {
  const key = `${c}|${back ? 1 : 0}`;
  let m = basicMats.get(key);
  if (!m) basicMats.set(key, (m = new THREE.MeshBasicMaterial({ color: c, side: back ? THREE.BackSide : THREE.FrontSide })));
  return m;
}

/** Toon sphere with an inverted-hull ink outline (tomato when selected). */
function Blob({ node, selected, registry }: { node: GNode; selected: boolean; registry: Registry }) {
  const ref = useRef<THREE.Group>(null);
  const sel = useRef(0);
  const { pos, radius, fill, pulse } = node;
  const seed = pos.x * 1.7 + pos.z * 2.3; // stable per node, no randomness in render
  useFrame(({ clock }, dt) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    sel.current += ((selected ? 1 : 0) - sel.current) * Math.min(1, dt * 10);
    const beat = pulse ? 1 + Math.sin(t * 5 + seed) * 0.12 : node.kind === "me" ? 1 + Math.max(0, Math.sin(t * 2)) * 0.06 : 1;
    ref.current.scale.setScalar(beat * (1 + sel.current * 0.45));
    ref.current.position.y = pos.y + Math.sin(t * 1.2 + seed) * 0.06;
  });
  return (
    <group
      ref={(g) => {
        ref.current = g;
        if (g) registry.set(node.id, g);
        else registry.delete(node.id);
      }}
      position={[pos.x, pos.y, pos.z]}
    >
      <mesh geometry={SPHERE} material={toonMat(fill)} scale={radius} />
      <mesh geometry={SPHERE} material={basicMat(selected ? color.tomato : color.ink, true)} scale={radius * (selected ? 1.3 : 1.12)} />
      {node.kind === "cluster" ? <PodDots count={node.count ?? 0} radius={radius} /> : null}
    </group>
  );
}

/** Folded people orbiting their pod: one dot per person, up to 8. */
function PodDots({ count, radius }: { count: number; radius: number }) {
  const ring = useRef<THREE.Group>(null);
  const dots = Math.min(8, count);
  useFrame((_, dt) => {
    if (ring.current) ring.current.rotation.y += dt * 0.9;
  });
  return (
    <group ref={ring} rotation={[0.5, 0, 0]}>
      {Array.from({ length: dots }, (_, i) => {
        const a = (i / dots) * Math.PI * 2;
        return (
          <mesh
            key={i}
            geometry={DOT}
            material={basicMat(color.greyDeep)}
            scale={0.055}
            position={[Math.cos(a) * radius * 1.75, 0, Math.sin(a) * radius * 1.75]}
          />
        );
      })}
    </group>
  );
}

/** All edges of one style in a single draw call. */
function Edges({ pairs, edgeColor, opacity = 1 }: { pairs: Pair[]; edgeColor: string; opacity?: number }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setFromPoints(pairs.flat());
    return g;
  }, [pairs]);
  if (pairs.length === 0) return null;
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={edgeColor} transparent opacity={opacity} />
    </lineSegments>
  );
}

/** A sunshine bead running you -> bridge -> them while a vouch is pending. */
function VouchPulse({ path, offset }: { path: THREE.Vector3[]; offset: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const p = ((clock.getElapsedTime() * 0.55 + offset) % 1) * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(p));
    tmp.lerpVectors(path[i], path[i + 1], p - i);
    ref.current.position.copy(tmp);
    ref.current.scale.setScalar(0.09 * (0.8 + Math.sin(p * Math.PI) * 0.4));
  });
  return (
    <mesh ref={ref} geometry={DOT} material={basicMat(color.sunshine)} scale={0.09} />
  );
}

function Scene({ data, ctl, selectedId, focusId, drift, onTapNode }: {
  data: Layout;
  ctl: React.RefObject<Ctl>;
  selectedId: string | null;
  focusId: string | null;
  drift: boolean;
  onTapNode: (id: string | null) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const zoomGroup = useRef<THREE.Group>(null);
  const registry = useMemo<Registry>(() => new Map(), []);
  const { camera, size } = useThree();
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const focusAngle = focusId ? data.angleOf.get(focusId) ?? null : null;
  const targetFit = Math.min(1.15, 3.9 / Math.max(1, data.reach));

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const c = ctl.current;
    if (!group.current || !c) return;
    c.fit += (targetFit - c.fit) * Math.min(1, dt * 3);
    if (!c.dragging) {
      if (focusAngle !== null && Math.abs(c.vel) < 0.8) {
        // Turn so the focused node faces you (shortest way round).
        const want = focusAngle - Math.PI / 2;
        let diff = (want - c.yaw) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        c.yaw += diff * Math.min(1, dt * 3.5);
        c.vel *= Math.pow(0.05, dt);
      } else {
        c.vel += ((drift ? 0.18 : 0) - c.vel) * Math.min(1, dt * 0.9);
        c.yaw += c.vel * dt;
      }
    }
    // A haptic tick every 30° of spin while you're driving it.
    const step = Math.floor(c.yaw / (Math.PI / 6));
    if (step !== c.lastTick) {
      if (c.dragging || Math.abs(c.vel) > 0.6) haptic.tick();
      c.lastTick = step;
    }
    group.current.rotation.set(c.pitch, c.yaw, 0);
    zoomGroup.current?.scale.setScalar(c.fit * c.zoom);

    // Tap picking: project every node to screen space, take the nearest within reach.
    if (c.tap) {
      const { x, y } = c.tap;
      c.tap = null;
      let best: { id: string; score: number } | null = null;
      registry.forEach((obj, id) => {
        obj.getWorldPosition(tmp).project(camera);
        const sx = ((tmp.x + 1) / 2) * size.width;
        const sy = ((1 - tmp.y) / 2) * size.height;
        const d = Math.hypot(sx - x, sy - y);
        const score = d - (1 - tmp.z) * 40; // prefer nodes nearer the camera
        if (d < 36 && (!best || score < best.score)) best = { id, score };
      });
      onTapNode((best as { id: string } | null)?.id ?? null);
    }
  });

  return (
    <group ref={zoomGroup}>
      <group ref={group} rotation={[0.38, 0, 0]}>
        <Edges pairs={data.inkEdges} edgeColor={color.ink} />
        <Edges pairs={data.greyEdges} edgeColor={color.greyDeep} opacity={0.55} />
        <Edges pairs={data.hotEdges} edgeColor={color.tomato} />
        {data.pulses.map((path, i) => (
          <VouchPulse key={i} path={path} offset={i * 0.37} />
        ))}
        {data.nodes.map((node) => (
          <Blob key={node.id} node={node} selected={selectedId === node.id} registry={registry} />
        ))}
      </group>
    </group>
  );
}

export function Constellation({
  friends,
  matches,
  mode = "full",
  height,
  expanded = NONE,
  selectedId = null,
  focusId = null,
  onTapNode,
  onInteract,
}: {
  friends: Friend[];
  matches: SecondDegreeMatch[];
  /** "preview": small, drifting, ignores touches (wrap it in a Pressable). */
  mode?: "preview" | "full";
  /** Fixed height; omit to fill the parent (flex: 1). */
  height?: number;
  /** Friend ids whose people are fanned out (the rest stay folded in pods). */
  expanded?: ReadonlySet<string>;
  selectedId?: string | null;
  /** Node to turn the view toward. */
  focusId?: string | null;
  /** A tap landed on a node (me / friend / clusterId(friend) / match) or on nothing (null). */
  onTapNode?: (id: string | null) => void;
  /** True while a drag/pinch owns the touch (parent should stop scrolling). */
  onInteract?: (active: boolean) => void;
}) {
  const full = mode === "full";
  const data = useMemo(() => layout(friends, matches, full ? expanded : NONE), [friends, matches, expanded, full]);
  const ctl = useRef<Ctl>({ yaw: 0, vel: 0.18, pitch: full ? 0.42 : 0.38, zoom: 1, fit: 1, dragging: false, lastTick: 0, tap: null });
  const g0 = useRef({ yaw: 0, pitch: 0, zoom: 1, pinch: 0, lastDx: 0, lastT: 0, owned: false });
  const interact = useRef(onInteract);
  interact.current = onInteract;
  const tapCb = useRef(onTapNode);
  tapCb.current = onTapNode;

  const pan = useMemo(() => {
    const dist = (e: { nativeEvent: { touches: readonly { pageX: number; pageY: number }[] } }) => {
      const [a, b] = e.nativeEvent.touches;
      return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
    };
    const release = () => {
      ctl.current.dragging = false;
      if (g0.current.owned) interact.current?.(false);
      g0.current.owned = false;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // Let a vertical swipe scroll the page unless we've claimed the gesture.
      onPanResponderTerminationRequest: () => !g0.current.owned,
      onPanResponderGrant: (e) => {
        const c = ctl.current;
        g0.current = { yaw: c.yaw, pitch: c.pitch, zoom: c.zoom, pinch: dist(e), lastDx: 0, lastT: Date.now(), owned: false };
      },
      onPanResponderMove: (e, g) => {
        const c = ctl.current;
        const touches = e.nativeEvent.touches.length;
        const claim = touches > 1 || (Math.abs(g.dx) > 8 && Math.abs(g.dx) >= Math.abs(g.dy) * 0.8) || Math.abs(g.dy) > 14;
        if (!g0.current.owned) {
          if (!claim) return;
          g0.current.owned = true;
          c.dragging = true;
          interact.current?.(true);
        }
        if (touches > 1) {
          const d = dist(e);
          if (!g0.current.pinch) g0.current.pinch = d;
          c.zoom = Math.max(0.5, Math.min(2.6, g0.current.zoom * (d / Math.max(1, g0.current.pinch))));
          return;
        }
        const now = Date.now();
        c.yaw = g0.current.yaw + g.dx * 0.012;
        c.pitch = Math.max(0.05, Math.min(1.2, g0.current.pitch + g.dy * 0.006));
        c.vel = ((g.dx - g0.current.lastDx) * 0.012) / Math.max(0.008, (now - g0.current.lastT) / 1000);
        g0.current.lastDx = g.dx;
        g0.current.lastT = now;
      },
      onPanResponderRelease: (e, g) => {
        if (!g0.current.owned && Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) {
          ctl.current.tap = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
        }
        release();
      },
      onPanResponderTerminate: release,
    });
  }, []);

  return (
    <View style={height ? { height } : { flex: 1 }} {...(full ? pan.panHandlers : {})} pointerEvents={full ? "auto" : "none"}>
      {/* R3F's Canvas installs its own touch responder on its inner view, which would win
          every touch (React Native asks the deepest view first). Our gestures live on this
          wrapper, so the canvas itself ignores touches. */}
      <View pointerEvents="none" style={{ flex: 1 }}>
        <GLBoundary>
          <Canvas camera={{ position: [0, 2.4, 7.6], fov: 42 }} gl={{ antialias: false }}>
            <ambientLight intensity={0.9} />
            <directionalLight position={[4, 6, 5]} intensity={1.6} />
            <Scene
              data={data}
              ctl={ctl}
              selectedId={selectedId}
              focusId={full ? focusId : null}
              drift={!full || !selectedId}
              onTapNode={(id) => tapCb.current?.(id)}
            />
          </Canvas>
        </GLBoundary>
      </View>
    </View>
  );
}
