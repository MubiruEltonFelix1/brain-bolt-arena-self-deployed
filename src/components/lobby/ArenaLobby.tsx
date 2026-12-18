// Brain Bolt 3D lobby arena.
//
// A shared Three.js environment (via React Three Fiber) in which participants'
// avatars stand together. Lighting, floor, background and restrained particle
// effects live here — one rendering context for every player, never one per
// participant.

import * as THREE from "three";
import { useRef, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import { PlayerCharacter } from "./PlayerCharacter3d";
import { formationPositions } from "@/lib/arena-formation";
import type { LobbyPlayer } from "./PlayerWall";

type ArenaLobbyProps = {
  /** All participants currently in the session. */
  players: readonly LobbyPlayer[];
  /** Id of the participant belonging to the current browser (highlighted). */
  myParticipantId?: string | null;
  /** Viewport width (for responsive character scale / formation). */
  viewportWidth: number;
  /** Clicking your own character opens the avatar picker. */
  onSelectMyAvatar?: () => void;
};

const PARTICLE_COUNT = 60;

export function ArenaLobby({
  players,
  myParticipantId,
  viewportWidth,
  onSelectMyAvatar,
}: ArenaLobbyProps) {
  const positions = formationPositions({ count: players.length, viewportWidth });
  const camRef = useRef<THREE.Camera | null>(null);

  // Gentle environmental movement: slow camera drift.
  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const cam = camRef.current;
    if (cam) {
      cam.position.x = Math.sin(t * 0.15) * 0.12;
      cam.position.y = 3.6 + Math.cos(t * 0.11) * 0.1;
      cam.lookAt(0, 0.6, 0);
    }
  });

  return (
    <div className="relative w-full h-full bg-[#0A0A0C]">
      <Canvas
        shadows
        camera={{ position: [0, 4, 7], fov: 45, near: 0.1, far: 100 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[5, 8, 5]} intensity={1.1} castShadow color="#ffffff" />
        <directionalLight position={[-5, 4, -5]} intensity={0.45} color="#CCFF00" />
        <spotLight
          position={[0, 6, -4]}
          intensity={0.7}
          color="#FF2D55"
          penumbra={0.8}
          angle={Math.PI / 4}
          decay={1.5}
        />

        {/* Arena floor — a subtle grid-like surface with a glowing center ring. */}
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[12, 64]} />
          <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[10.6, 12, 64]} />
          <meshBasicMaterial color="#CCFF00" transparent opacity={0.1} depthWrite={false} />
        </mesh>

        <Stars radius={40} depth={60} count={120} factor={4} saturation={0} />
        <ParticleMotes />

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate={false}
          enableDamping={true}
          dampingFactor={0.05}
          minPolarAngle={Math.PI / 3}
          maxPolarAngle={Math.PI / 2}
        />

        {players.map((p, i) => {
          const pos = positions[i] ?? { x: 0, y: 0, z: 0, scale: 1 };
          const isMine = p.id === myParticipantId;
          return (
            <CharacterWrapper
              key={p.id}
              p={p}
              pos={[pos.x, pos.y, pos.z]}
              scale={pos.scale}
              isMine={isMine}
              onSelect={isMine ? onSelectMyAvatar : undefined}
            />
          );
        })}

        <group position={[0, 0.9, -0.5]}>
          <mesh>
            <torusGeometry args={[0.55, 0.03, 16, 64]} />
            <meshBasicMaterial color="#CCFF00" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        </group>
      </Canvas>

      <NameTagLayer players={players} positions={positions} myParticipantId={myParticipantId} />
    </div>
  );
}

function CharacterWrapper({
  p,
  pos,
  scale,
  isMine,
  onSelect,
}: {
  p: LobbyPlayer;
  pos: [number, number, number];
  scale: number;
  isMine: boolean;
  onSelect?: () => void;
}) {
  const namePos = [pos[0], pos[1] + 1.25, pos[2]] as [number, number, number];
  return (
    <>
      <PlayerCharacter
        participantId={p.id}
        avatarId={p.avatarId ?? null}
        nickname={p.nickname}
        position={pos}
        scale={scale}
        isMine={isMine}
        onSelect={onSelect}
      />
      <HtmlNameTag name={p.nickname} position={namePos} isMine={isMine} />
    </>
  );
}

function HtmlNameTag({
  name,
  position,
  isMine,
}: {
  name: string;
  position: [number, number, number];
  isMine?: boolean;
}) {
  return (
    <Html
      position={position}
      className={["flex flex-col items-center", isMine ? "text-volt" : "text-foreground"].join(" ")}
    >
      <div className="text-[10px] uppercase tracking-widest font-mono leading-none">{name}</div>
      {isMine && (
        <div className="text-[9px] uppercase tracking-wider text-volt/80 font-mono leading-none mt-0.5">
          YOU
        </div>
      )}
    </Html>
  );
}

function NameTagLayer({
  players,
  positions,
  myParticipantId,
}: {
  players: readonly LobbyPlayer[];
  positions: ReturnType<typeof formationPositions>;
  myParticipantId?: string | null;
}) {
  return null;
}

function ParticleMotes() {
  const ref = useRef<THREE.Points | null>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime();
    ref.current.rotation.y = t * 0.05;
    ref.current.rotation.x = t * 0.03;
    (ref.current.material as THREE.PointsMaterial).opacity = 0.4 + Math.sin(t * 1.5) * 0.1;
  });

  useEffect(() => {
    const points = ref.current;
    if (!points) return;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 14;
      arr[i * 3 + 1] = Math.random() * 6;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    points.geometry = geo;
  }, []);

  return (
    <points ref={ref} position={[0, 1.5, -2]}>
      <pointsMaterial
        color="#22D3EE"
        transparent
        opacity={0.5}
        size={0.06}
        sizeAttenuation={true}
        depthWrite={false}
      />
    </points>
  );
}
