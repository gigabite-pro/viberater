// Puck in 3D: a chunky radar puck with eyes and a springy antenna. Seen from a
// three-quarter angle so the thick rim reads, with stepped cel shading, a back rim
// light, ink outline and a ground shadow that shrinks when he hops. Blinks and turns
// when idle, coin-spins while thinking, hops with squash-and-stretch and 3D confetti
// on a cheer, droops when sad. On a real phone he leans with the phone's tilt.
//
// three.js is imperative (useFrame mutates refs every frame), which trips React
// Compiler's purity rules, so this file opts out of the compiler.
/* eslint-disable react/no-unknown-property, react-hooks/refs, react-hooks/purity, react-hooks/immutability */
"use no memo";
import { Canvas, useFrame } from "@react-three/fiber/native";
import { Accelerometer } from "expo-sensors";
import { useEffect, useMemo, useRef } from "react";
import { PanResponder, View } from "react-native";
import * as THREE from "three";
import { GLBoundary } from "@/components/gl-boundary";
import { Puck, type PuckMood } from "@/components/puck";
import { color } from "@/theme";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sounds";

const H = 0.5; // half thickness: a chunky puck, not a coin
const FACE_Z = H + 0.005;
const GROUND_Y = -1.38;
const INK = color.ink;

/** Rounded-edge disc profile, bottom -> top, lathed around Y (then turned to face +Z). */
function makePuckGeometry(): THREE.LatheGeometry {
  const r = 0.24; // edge roundness
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, -H)];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); // bottom rim
    pts.push(new THREE.Vector2(1 - r + Math.cos(a) * r, -(H - r) + Math.sin(a) * r));
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2); // top rim
    pts.push(new THREE.Vector2(1 - r + Math.cos(a) * r, H - r + Math.sin(a) * r));
  }
  pts.push(new THREE.Vector2(0, H));
  return new THREE.LatheGeometry(pts, 64);
}

function bodyColors(mood: PuckMood): { body: string; ridge: string } {
  if (mood === "cheer") return { body: color.tomato, ridge: color.tomatoDeep };
  if (mood === "sad") return { body: color.grey, ridge: color.greyDeep };
  return { body: color.sunshine, ridge: color.sunshineDeep };
}

function Confetti({ burstAt }: { burstAt: React.RefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
        const speed = 1.8 + (i % 5) * 0.35;
        return {
          v: new THREE.Vector3(Math.cos(a) * speed, 3 + (i % 4) * 0.55, Math.sin(a) * speed * 0.8 + 0.6),
          spin: 5 + (i % 7),
          fill: [color.tomato, color.sunshine, color.white, color.tomatoDeep][i % 4],
        };
      }),
    [],
  );
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime() - burstAt.current;
    const live = t >= 0 && t < 1.8;
    group.current.visible = live;
    if (!live) return;
    group.current.children.forEach((child, i) => {
      const p = pieces[i];
      child.position.set(p.v.x * t, 0.6 + p.v.y * t - 4.8 * t * t, p.v.z * t);
      child.rotation.set(t * p.spin, t * p.spin * 0.7, t * p.spin * 0.4);
      child.scale.setScalar(Math.max(0, 1 - t / 1.8));
    });
  });
  return (
    <group ref={group} visible={false}>
      {pieces.map((p, i) => (
        <mesh key={i}>
          <boxGeometry args={[0.16, 0.09, 0.06]} />
          <meshToonMaterial color={p.fill} />
        </mesh>
      ))}
    </group>
  );
}

/** Sonar rings rippling out across the floor around Puck (faster + tomato while pairing). */
function Sonar({ mode }: { mode: "idle" | "busy" }) {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }) => {
    const period = mode === "busy" ? 0.9 : 2.4;
    const t = clock.getElapsedTime();
    rings.current.forEach((m, i) => {
      if (!m) return;
      const p = ((t / period + i / 3) % 1 + 1) % 1;
      const r = 0.7 + p * 1.7;
      m.scale.setScalar(r);
      // Where does this ring reach on screen? Sample its rim and find how close it gets to
      // the canvas edge (NDC ±1). Fade it out just before it would be clipped there, so the
      // edge never shows as a hard line; elsewhere it looks exactly as before.
      let edge = 0;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        tmp.set(Math.cos(a) * r, GROUND_Y + 0.01, Math.sin(a) * r).project(camera);
        edge = Math.max(edge, Math.abs(tmp.x), -tmp.y);
      }
      const edgeFade = THREE.MathUtils.clamp((0.97 - edge) / 0.22, 0, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (mode === "busy" ? 0.7 : 0.5) * edgeFade;
    });
  });
  return (
    <group position={[0, GROUND_Y + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => void (rings.current[i] = m)}>
          <ringGeometry args={[0.93, 1, 64]} />
          <meshBasicMaterial color={mode === "busy" ? color.tomato : color.sunshineDeep} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Finger input from the screen: drag spins him, a tap boops him. */
export interface PuckPoke {
  spin: number;
  vel: number;
  dragging: boolean;
  /** GL time of the last boop; -1 = "boop now" (stamped on the next frame). */
  boopAt: number;
  /** 0..1, builds up from fast spinning and wears off: past DIZZY he sees stars. */
  dizzy: number;
  /** Already told the screen about this dizzy spell. */
  dizzyFired: boolean;
}

const DIZZY = 0.3;

/** Counter-rotating ink spirals, one per eye. */
function SpiralEye({ x, dir }: { x: number; dir: 1 | -1 }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = clock.getElapsedTime() * 9 * dir;
  });
  return (
    <group ref={ref} position={[x, 0, 0.05]}>
      <mesh>
        <torusGeometry args={[0.13, 0.03, 8, 32, Math.PI * 1.6]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.065, 0.028, 8, 24, Math.PI * 1.5]} />
        <meshBasicMaterial color={INK} />
      </mesh>
    </group>
  );
}

/** Little stars circling his head while he's dizzy. */
function DizzyStars({ poke }: { poke: React.RefObject<PuckPoke> }) {
  const ring = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const d = poke.current?.dizzy ?? 0;
    ring.current.visible = d > DIZZY;
    ring.current.rotation.y = clock.getElapsedTime() * 4;
    ring.current.scale.setScalar(Math.min(1, (d - DIZZY) * 4 + 0.4));
  });
  return (
    <group ref={ring} position={[0, 1.2, 0]} rotation={[0.35, 0, 0]} visible={false}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62]} rotation={[0, a, Math.PI / 4]}>
            <mesh>
              <octahedronGeometry args={[0.1, 0]} />
              <meshToonMaterial color={color.sunshine} />
            </mesh>
            <mesh scale={1.3}>
              <octahedronGeometry args={[0.1, 0]} />
              <meshBasicMaterial color={INK} side={THREE.BackSide} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function PuckModel({ mood, tilt, poke, onDizzy }: {
  mood: PuckMood;
  tilt: React.RefObject<{ x: number; y: number }>;
  poke: React.RefObject<PuckPoke>;
  onDizzy: () => void;
}) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const dizzyEyes = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Group>(null);
  const dizzyMouth = useRef<THREE.Group>(null);
  const antenna = useRef<THREE.Group>(null);
  const sweep = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const moodStart = useRef(0);
  const burstAt = useRef(-10);
  const lastMood = useRef<PuckMood | null>(null);
  const lastY = useRef(0);
  const antennaVel = useRef(0);
  const antennaAngle = useRef(0);
  const squeeze = useRef(0);
  const geometry = useMemo(() => makePuckGeometry(), []);
  const { body: fill, ridge } = bodyColors(mood);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const t = clock.getElapsedTime();
    if (lastMood.current !== mood) {
      lastMood.current = mood;
      moodStart.current = t;
      if (mood === "cheer") burstAt.current = t;
    }
    const since = t - moodStart.current;
    if (!root.current || !body.current) return;
    const p = poke.current;
    if (p.boopAt === -1) {
      p.boopAt = t;
      antennaVel.current += 9;
    }
    if (!p.dragging) {
      p.spin += p.vel * dt;
      p.vel *= Math.pow(0.12, dt);
      // ease back to facing you once the fling dies down
      if (Math.abs(p.vel) < 0.6) p.spin += (Math.round(p.spin / (Math.PI * 2)) * Math.PI * 2 - p.spin) * Math.min(1, dt * 3);
    }
    const sinceBoop = t - p.boopAt;
    const booped = sinceBoop >= 0 && sinceBoop < 0.7;

    // Dizziness: fast spinning fills it (one hard flick or a few spins), it drains in ~3s.
    const spinSpeed = Math.abs(p.vel);
    p.dizzy = THREE.MathUtils.clamp(p.dizzy + Math.max(0, spinSpeed - 3) * dt * 0.12 - dt * 0.25, 0, 1);
    const dizzy = p.dizzy > DIZZY;
    if (dizzy && !p.dizzyFired) {
      p.dizzyFired = true;
      onDizzy();
    } else if (p.dizzy < 0.08) {
      p.dizzyFired = false;
    }
    const woozy = dizzy ? Math.min(1, (p.dizzy - DIZZY) * 3 + 0.4) : 0;

    // Slow idle turn (shows off the thickness) + lean toward the phone's tilt.
    const tx = tilt.current?.x ?? 0;
    const ty = tilt.current?.y ?? 0;
    const idleTurn = mood === "thinking" ? 0 : Math.sin(t * 0.7) * 0.38;
    const targetRotY = idleTurn + tx * 0.5 + p.spin;
    const targetRotX = -ty * 0.3 + (mood === "sad" ? 0.4 : 0);
    root.current.rotation.y += (targetRotY - root.current.rotation.y) * Math.min(1, dt * (p.dragging || Math.abs(p.vel) > 0.6 ? 14 : 4));
    root.current.rotation.x += (targetRotX - root.current.rotation.x) * Math.min(1, dt * 4);
    // Woozy sway while dizzy, settling back to upright.
    root.current.rotation.z += (Math.sin(t * 6.5) * 0.16 * woozy - root.current.rotation.z) * Math.min(1, dt * 8);

    let y = Math.sin(t * (mood === "sad" ? 1.1 : 2)) * (mood === "sad" ? 0.03 : 0.08);
    let sx = 1;
    let sy = 1;
    if (mood === "cheer") {
      const hop = since < 1.5 ? Math.abs(Math.sin(since * Math.PI * 1.4)) : 0;
      y += hop * 0.75;
      const squash = since < 1.5 && hop < 0.18 ? 0.16 * (1 - hop / 0.18) : 0;
      sx = 1 + squash;
      sy = 1 - squash + hop * 0.1;
    }
    if (booped) {
      // squash-and-stretch jiggle, like poking a gummy
      const k = Math.exp(-sinceBoop * 6) * Math.sin(sinceBoop * 28);
      sx += k * 0.18;
      sy -= k * 0.2;
      y += Math.max(0, Math.sin(sinceBoop * Math.PI / 0.7)) * 0.25;
    }
    // Spin squeeze: the faster he spins, the wider and flatter he gets; eases back as he slows.
    const squeezeTarget = Math.min(0.24, Math.max(0, spinSpeed - 1.5) * 0.014);
    squeeze.current += (squeezeTarget - squeeze.current) * Math.min(1, dt * (squeezeTarget > squeeze.current ? 10 : 5));
    sx += squeeze.current;
    sy -= squeeze.current * 0.85;
    if (mood === "sad") y -= 0.14;
    root.current.position.y = y;
    body.current.scale.set(sx, sy, 1 + (sx - 1) * 0.6);
    body.current.rotation.y = mood === "thinking" ? since * 2.6 : 0;

    // Ground shadow stays on the floor and shrinks/fades as he rises.
    if (shadow.current) {
      shadow.current.position.y = GROUND_Y - y;
      const lift = Math.max(0, y + 0.1);
      shadow.current.scale.setScalar(Math.max(0.45, 1 - lift * 0.55));
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.26 - lift * 0.18);
    }

    // Springy antenna: driven by vertical velocity, damped spring back to upright.
    const vy = (y - lastY.current) / Math.max(dt, 1e-3);
    lastY.current = y;
    antennaVel.current += (-antennaAngle.current * 90 - antennaVel.current * 9 + vy * 4.5) * dt;
    antennaAngle.current += antennaVel.current * dt;
    if (antenna.current) {
      antenna.current.rotation.x = THREE.MathUtils.clamp(antennaAngle.current, -0.7, 0.7);
      antenna.current.rotation.z = Math.sin(t * 2.3) * 0.06;
    }

    if (eyes.current) eyes.current.visible = !dizzy;
    if (dizzyEyes.current) dizzyEyes.current.visible = dizzy;
    if (mouth.current) mouth.current.visible = !dizzy;
    if (dizzyMouth.current) {
      dizzyMouth.current.visible = dizzy;
      dizzyMouth.current.rotation.z = Math.PI + Math.sin(t * 7) * 0.45; // wobbly squiggle
    }
    if (eyes.current) {
      const phase = t % 3.4;
      eyes.current.scale.y = booped && sinceBoop < 0.35 ? 0.15 : mood !== "cheer" && phase < 0.12 ? 0.12 : 1;
    }
    if (sweep.current) {
      sweep.current.visible = mood === "thinking" || mood === "listening";
      sweep.current.rotation.z = -t * (mood === "thinking" ? 4 : 2);
    }
  });

  const happy = mood === "cheer";
  const eyeY = mood === "sad" ? 0.1 : 0.2;

  return (
    <group>
      {/* ground shadow: solid-ish ink ellipse on the floor */}
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y, 0]}>
        <circleGeometry args={[0.95, 40]} />
        <meshBasicMaterial color={INK} transparent opacity={0.26} depthWrite={false} />
      </mesh>

      <group ref={root}>
        <Confetti burstAt={burstAt} />
        <DizzyStars poke={poke} />
        <group ref={body}>
          {/* body (lathe faces +Y; rotate so the face looks toward the camera) */}
          <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]}>
            <meshToonMaterial color={fill} side={THREE.DoubleSide} />
          </mesh>
          {/* ink outline: wider but thinner than the body, so it shows around the rim only */}
          <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 0.9, 1.05]}>
            <meshBasicMaterial color={INK} side={THREE.DoubleSide} />
          </mesh>

          {/* raised radar ridges on the face */}
          {[0.66, 0.38].map((r) => (
            <mesh key={r} position={[0, 0, FACE_Z - 0.01]}>
              <torusGeometry args={[r, 0.028, 10, 64]} />
              <meshToonMaterial color={ridge} />
            </mesh>
          ))}
          <mesh ref={sweep} position={[0, 0, FACE_Z + 0.03]}>
            <circleGeometry args={[0.8, 24, 0, 0.9]} />
            <meshBasicMaterial color={color.tomato} transparent opacity={0.4} />
          </mesh>

          {/* bulging eyes with glossy highlights */}
          <group ref={eyes} position={[0, eyeY, FACE_Z]}>
            {[-0.3, 0.3].map((x) =>
              happy ? (
                <mesh key={x} position={[x, -0.02, 0.04]}>
                  <torusGeometry args={[0.12, 0.05, 12, 24, Math.PI]} />
                  <meshBasicMaterial color={INK} />
                </mesh>
              ) : (
                <group key={x} position={[x, 0, 0.02]}>
                  <mesh scale={[0.85, mood === "thinking" ? 0.6 : 1.12, 0.8]}>
                    <sphereGeometry args={[0.13, 24, 18]} />
                    <meshToonMaterial color={INK} />
                  </mesh>
                  <mesh position={[0.04, 0.06, 0.1]}>
                    <sphereGeometry args={[0.04, 12, 10]} />
                    <meshBasicMaterial color={color.white} />
                  </mesh>
                </group>
              ),
            )}
          </group>

          {/* dizzy face: spiral eyes + a wobbly squiggle mouth (shown instead of the normal one) */}
          <group ref={dizzyEyes} position={[0, 0.2, FACE_Z]} visible={false}>
            <SpiralEye x={-0.3} dir={1} />
            <SpiralEye x={0.3} dir={-1} />
          </group>
          <group ref={dizzyMouth} position={[0, -0.2, FACE_Z + 0.02]} visible={false}>
            <mesh>
              <torusGeometry args={[0.12, 0.035, 8, 24, Math.PI * 1.2]} />
              <meshBasicMaterial color={INK} />
            </mesh>
          </group>

          {/* mouth */}
          <group ref={mouth} position={[0, -0.22, FACE_Z + 0.02]}>
            {mood === "cheer" ? (
              <mesh rotation={[0, 0, Math.PI]} scale={[1, 1, 0.5]}>
                <sphereGeometry args={[0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshBasicMaterial color={INK} side={THREE.DoubleSide} />
              </mesh>
            ) : mood === "sad" ? (
              <mesh position={[0, -0.12, 0]}>
                <torusGeometry args={[0.15, 0.04, 10, 24, Math.PI]} />
                <meshBasicMaterial color={INK} />
              </mesh>
            ) : mood === "thinking" ? (
              <mesh>
                <sphereGeometry args={[0.06, 14, 10]} />
                <meshBasicMaterial color={INK} />
              </mesh>
            ) : (
              <mesh rotation={[0, 0, Math.PI]} position={[0, 0.1, 0]}>
                <torusGeometry args={[0.17, 0.04, 10, 24, Math.PI]} />
                <meshBasicMaterial color={INK} />
              </mesh>
            )}
          </group>

          {/* springy antenna on top of the rim */}
          <group ref={antenna} position={[0, 0.98, 0]}>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.035, 0.045, 0.4, 10]} />
              <meshBasicMaterial color={INK} />
            </mesh>
            <mesh position={[0, 0.44, 0]}>
              <sphereGeometry args={[0.11, 18, 14]} />
              <meshToonMaterial color={color.tomato} />
            </mesh>
            <mesh position={[0, 0.44, 0]} scale={1.22}>
              <sphereGeometry args={[0.11, 18, 14]} />
              <meshBasicMaterial color={INK} side={THREE.BackSide} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/** 3D Puck. Same props as the 2D <Puck/>, which is also its fallback. */
export function Puck3D({
  mood = "idle",
  size = 160,
  interactive = false,
  onBoop,
  onDizzy,
  sonar,
}: {
  mood?: PuckMood;
  size?: number;
  /** Drag to spin him, tap to boop him. */
  interactive?: boolean;
  onBoop?: () => void;
  /** Spun until he's seeing stars (fires once per dizzy spell). */
  onDizzy?: () => void;
  /** Ripple sonar rings across the floor. */
  sonar?: "idle" | "busy";
}) {
  const tilt = useRef({ x: 0, y: 0 });
  const firstMood = useRef(true);
  useEffect(() => {
    if (firstMood.current) {
      firstMood.current = false;
      return;
    }
    if (mood === "cheer") haptic.success();
    else if (mood === "sad") haptic.warning();
  }, [mood]);
  const poke = useRef<PuckPoke>({ spin: 0, vel: 0, dragging: false, boopAt: -10, dizzy: 0, dizzyFired: false });
  const last = useRef({ dx: 0, t: 0 });
  const boopCb = useRef(onBoop);
  boopCb.current = onBoop;
  const dizzyCb = useRef(onDizzy);
  dizzyCb.current = onDizzy;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          poke.current.dragging = true;
          last.current = { dx: 0, t: Date.now() };
        },
        onPanResponderMove: (_, g) => {
          const now = Date.now();
          const d = (g.dx - last.current.dx) * 0.025;
          poke.current.spin += d;
          poke.current.vel = d / Math.max(0.008, (now - last.current.t) / 1000);
          last.current = { dx: g.dx, t: now };
        },
        onPanResponderRelease: (_, g) => {
          poke.current.dragging = false;
          if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) {
            poke.current.boopAt = -1;
            haptic.tap();
            sound.boop();
            boopCb.current?.();
          } else if (Math.abs(poke.current.vel) > 4) {
            haptic.tick();
          }
        },
        onPanResponderTerminate: () => {
          poke.current.dragging = false;
        },
      }),
    [],
  );

  useEffect(() => {
    const sub = Accelerometer.addListener(({ x, y }) => {
      tilt.current.x += (x - tilt.current.x) * 0.2;
      tilt.current.y += (y + 0.6 - tilt.current.y) * 0.2; // +0.6: phones are held tilted back
    });
    return () => sub.remove();
  }, []);

  // The canvas is larger than the puck so the antenna, hops, shadow and confetti fit.
  const pad = size * 0.4;
  // Reserve headroom above the body for the antenna and the cheer hop, so Puck never
  // pokes past the top of a screen or into the status bar.
  const headroom = Math.round(size * 0.35);
  return (
    <View
      style={{ width: size, height: size, marginTop: headroom }}
      pointerEvents={interactive ? "box-only" : "none"}
      {...(interactive ? pan.panHandlers : {})}
    >
      <View pointerEvents="none" style={{ position: "absolute", top: -pad, left: -pad, right: -pad, bottom: -pad }}>
        <GLBoundary fallback={<View style={{ position: "absolute", top: pad, left: pad }}><Puck mood={mood} size={size} /></View>}>
          <Canvas
            camera={{ position: [1.9, 1.5, 6.6], fov: 32 }}
            gl={{ antialias: false }}
            onCreated={({ camera }) => camera.lookAt(0, -0.15, 0)}
          >
            <ambientLight intensity={0.7} />
            {/* key light from top-left-front */}
            <directionalLight position={[-3, 5, 6]} intensity={1.9} />
            {/* rim light from behind so the silhouette pops off the paper */}
            <directionalLight position={[2, 3, -5]} intensity={1.1} />
            {sonar ? <Sonar mode={sonar} /> : null}
            <PuckModel
              mood={mood}
              tilt={tilt}
              poke={poke}
              onDizzy={() => {
                haptic.warning(); // a wobbly little buzz
                dizzyCb.current?.();
              }}
            />
          </Canvas>
        </GLBoundary>
      </View>
    </View>
  );
}
