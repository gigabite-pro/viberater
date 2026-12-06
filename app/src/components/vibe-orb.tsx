// "Your vibe shape": a toon-shaded blob sculpted from the 48-dim Vibe Vector. Each
// interest owns a direction on the sphere; the stronger it is, the further that side
// bulges. Music bulges glow tomato, content sunshine, IRL paper. Everyone's is
// different. It breathes, you can spin it (with momentum), and tapping pokes it so it
// wobbles like jelly.
//
// three.js is imperative (useFrame mutates refs), so this file opts out of the compiler.
/* eslint-disable react-hooks/immutability, react-hooks/refs, react-hooks/purity, react/no-unknown-property */
"use no memo";
import { Canvas, useFrame } from "@react-three/fiber/native";
import { useMemo, useRef } from "react";
import { PanResponder, View } from "react-native";
import * as THREE from "three";
import { INTERESTS } from "@viberater/shared";
import { GLBoundary } from "@/components/gl-boundary";
import { color } from "@/theme";
import { haptic } from "@/lib/haptics";

const CAT_COLOR = {
  music: new THREE.Color(color.tomato),
  content: new THREE.Color(color.sunshine),
  irl: new THREE.Color(color.paper),
};
const BASE = new THREE.Color(color.paperDeep);

/** 48 evenly spread directions (Fibonacci sphere), one per interest. */
function directions(n: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    out.push(new THREE.Vector3(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r));
  }
  return out;
}

interface Shape {
  geometry: THREE.BufferGeometry;
  normals: Float32Array;
  radii: Float32Array;
}

function buildShape(vibe: number[] | null): Shape {
  const geometry = new THREE.SphereGeometry(1, 72, 48);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const dirs = directions(INTERESTS.length);
  const max = Math.max(0.0001, ...(vibe ?? [0]));
  const weights = INTERESTS.map((_, i) => (vibe ? Math.max(0, vibe[i] ?? 0) / max : 0));
  const normals = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  for (let v = 0; v < count; v++) {
    n.fromBufferAttribute(pos, v).normalize();
    normals.set([n.x, n.y, n.z], v * 3);
    let bulge = 0;
    const mix = { music: 0, content: 0, irl: 0 };
    for (let i = 0; i < dirs.length; i++) {
      if (!weights[i]) continue;
      const d = Math.max(0, n.dot(dirs[i]));
      const k = weights[i] * d ** 7;
      bulge += k;
      mix[INTERESTS[i].category] += k;
    }
    // No vibe yet: a gentle lumpy pebble so the shape still reads as 3D.
    const idle = vibe ? 0 : 0.06 * Math.sin(n.x * 5) * Math.cos(n.y * 4);
    radii[v] = 0.82 + Math.min(0.75, bulge * 0.55) + idle;
    const total = mix.music + mix.content + mix.irl;
    c.copy(BASE);
    if (total > 0.02) {
      const tint = new THREE.Color(0, 0, 0)
        .add(CAT_COLOR.music.clone().multiplyScalar(mix.music / total))
        .add(CAT_COLOR.content.clone().multiplyScalar(mix.content / total))
        .add(CAT_COLOR.irl.clone().multiplyScalar(mix.irl / total));
      c.lerp(tint, Math.min(1, total * 3));
    }
    colors.set([c.r, c.g, c.b], v * 3);
    pos.setXYZ(v, n.x * radii[v], n.y * radii[v], n.z * radii[v]);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return { geometry, normals, radii };
}

interface Spin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dragging: boolean;
  pokeAt: number;
  pokeDir: THREE.Vector3;
}

function Blob({ shape, spin }: { shape: Shape; spin: React.RefObject<Spin> }) {
  const group = useRef<THREE.Group>(null);
  const clockRef = useRef(0);
  const lastStep = useRef(0);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const t = clock.getElapsedTime();
    clockRef.current = t;
    const s = spin.current;
    if (!group.current || !s) return;
    if (s.pokeAt < 0) s.pokeAt = t; // a poke from the gesture, stamped with GL time
    if (!s.dragging) {
      s.vy += (0.35 - s.vy) * Math.min(1, dt * 0.8); // settle back to a lazy idle spin
      s.vx *= Math.pow(0.04, dt);
      s.y += s.vy * dt;
      s.x += s.vx * dt;
      s.x += (0.25 - s.x) * Math.min(1, dt * 1.5);
    }
    group.current.rotation.set(s.x, s.y, 0);
    const step = Math.floor(s.y / (Math.PI / 6)); // a haptic tick every 30° you spin it
    if (step !== lastStep.current) {
      if (s.dragging || Math.abs(s.vy) > 1) haptic.tick();
      lastStep.current = step;
    }

    // Breathe + jelly wobble after a poke (radial, so it is cheap: no normal recompute).
    const since = t - s.pokeAt;
    const jelly = since >= 0 && since < 1.6 ? Math.exp(-since * 3) * 0.16 : 0;
    const pos = shape.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const { normals, radii } = shape;
    const pd = s.pokeDir;
    for (let v = 0; v < radii.length; v++) {
      const nx = normals[v * 3];
      const ny = normals[v * 3 + 1];
      const nz = normals[v * 3 + 2];
      const breathe = 1 + 0.025 * Math.sin(t * 1.8 + nx * 3 + ny * 2);
      const toward = nx * pd.x + ny * pd.y + nz * pd.z;
      const r = radii[v] * breathe + jelly * Math.sin(since * 22 - toward * 4) * (0.5 + toward * 0.5);
      arr[v * 3] = nx * r;
      arr[v * 3 + 1] = ny * r;
      arr[v * 3 + 2] = nz * r;
    }
    pos.needsUpdate = true;
  });

  return (
    <group ref={group} scale={0.92}>
      <mesh geometry={shape.geometry}>
        <meshToonMaterial vertexColors />
      </mesh>
      <mesh geometry={shape.geometry} scale={1.045}>
        <meshBasicMaterial color={color.ink} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

export function VibeOrb({ vibe, height = 260, onInteract }: { vibe: number[] | null; height?: number; onInteract?: (active: boolean) => void }) {
  const shape = useMemo(() => buildShape(vibe), [vibe]);
  const spin = useRef<Spin>({ x: 0.25, y: 0, vx: 0, vy: 0.35, dragging: false, pokeAt: -10, pokeDir: new THREE.Vector3(0, 0, 1) });
  const last = useRef({ dx: 0, dy: 0, t: 0 });
  const interact = useRef(onInteract);
  interact.current = onInteract;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => !spin.current.dragging,
        onPanResponderGrant: () => {
          last.current = { dx: 0, dy: 0, t: Date.now() };
        },
        onPanResponderMove: (_, g) => {
          const s = spin.current;
          if (!s.dragging) {
            if (Math.abs(g.dx) < 8 || Math.abs(g.dx) < Math.abs(g.dy)) return;
            s.dragging = true; // a sideways drag: it's ours now, stop the page scrolling
            interact.current?.(true);
          }
          const now = Date.now();
          const ddx = g.dx - last.current.dx;
          const ddy = g.dy - last.current.dy;
          const dts = Math.max(0.008, (now - last.current.t) / 1000);
          s.y += ddx * 0.012;
          s.x = Math.max(-1.2, Math.min(1.2, s.x + ddy * 0.01));
          s.vy = (ddx * 0.012) / dts;
          s.vx = (ddy * 0.01) / dts;
          last.current = { dx: g.dx, dy: g.dy, t: now };
        },
        onPanResponderRelease: (e, g) => {
          const s = spin.current;
          s.dragging = false;
          interact.current?.(false);
          if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) {
            // Poke where you tapped (roughly: screen offset from centre -> a direction).
            const { locationX, locationY } = e.nativeEvent;
            s.pokeDir = new THREE.Vector3((locationX - 180) / 180, -(locationY - height / 2) / (height / 2), 0.8).normalize();
            s.pokeAt = -1;
            haptic.tap();
          }
        },
        onPanResponderTerminate: () => {
          spin.current.dragging = false;
          interact.current?.(false);
        },
      }),
    [height],
  );

  return (
    <View style={{ height }} {...pan.panHandlers}>
      {/* Canvas ignores touches so they reach our gesture (R3F's own responder would win). */}
      <View pointerEvents="none" style={{ flex: 1 }}>
      <GLBoundary>
        <Canvas camera={{ position: [0, 0, 5.2], fov: 40 }} gl={{ antialias: false }}>
          <ambientLight intensity={0.75} />
          <directionalLight position={[-3, 4, 5]} intensity={1.8} />
          <directionalLight position={[3, -2, -4]} intensity={0.6} />
          <Blob shape={shape} spin={spin} />
        </Canvas>
      </GLBoundary>
      </View>
    </View>
  );
}
