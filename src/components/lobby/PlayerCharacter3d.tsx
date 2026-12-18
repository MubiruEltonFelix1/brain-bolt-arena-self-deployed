// Animated 3D player character for the Brain Bolt lobby.
//
// Rendered entirely from Three.js primitives so there are no external GLB
// dependencies to break or fail to load. Each character has subtle, staggered
// idle animations (breathing, looking around, waving) and a name tag below.

import * as THREE from "three";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { resolveAvatar3d, type Avatar3dPreset } from "@/lib/avatar3d";

type PlayerCharacterProps = {
  /** Participant id — used for deterministic animation offsets. */
  participantId: string;
  /** Approved avatar preset id. */
  avatarId?: string | null;
  /** Display name shown beneath the character. */
  nickname: string;
  /** World position. */
  position: [number, number, number];
  /** Uniform scale. */
  scale?: number;
  /** Whether this seat belongs to the current player (highlighted). */
  isMine?: boolean;
  /** On-click handler (opens avatar picker for own seat). */
  onSelect?: () => void;
};

type CharacterGroup = THREE.Group & {
  userData: { nickname: string; part?: string };
};

const HEAD_PARTS = new Set(["head"]);

export function PlayerCharacter({
  participantId,
  avatarId,
  nickname,
  position,
  scale = 1,
  isMine = false,
  onSelect,
}: PlayerCharacterProps) {
  const groupRef = useRef<CharacterGroup | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const armLRef = useRef<THREE.Group | null>(null);
  const armRRef = useRef<THREE.Group | null>(null);

  const preset = resolveAvatar3d(avatarId, participantId);

  // Deterministic per-participant animation offsets so no two characters
  // animate in lockstep.
  const breathOffset = hashFloat(participantId, 0) * Math.PI * 2;
  const lookOffset = hashFloat(participantId, 1) * Math.PI * 2;
  const swayOffset = hashFloat(participantId, 2) * Math.PI * 2;
  const waveOffset = hashFloat(participantId, 3) * Math.PI * 2;

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.getElapsedTime();

    // Breathing: subtle vertical bob.
    const breath = Math.sin(t * 2.2 + breathOffset) * 0.018;
    groupRef.current.position.y = breath;

    // Head look-around.
    const head = headRef.current;
    if (head) {
      head.rotation.y = Math.sin(t * 1.3 + lookOffset) * 0.12;
      head.rotation.x = Math.cos(t * 1.1 + lookOffset + 1) * 0.06;
    }

    // Body sway.
    groupRef.current.rotation.z = Math.sin(t * 1.7 + swayOffset) * 0.03;

    // Occasional wave: right arm lifts for a short burst every ~7-10s.
    const waveCycle = Math.sin(t * 0.5 + waveOffset);
    const waving = waveCycle > 0.92 && waveCycle < 0.99;
    const armL = armLRef.current;
    const armR = armRRef.current;
    if (armL && armR) {
      const waveAmount = waving ? Math.min(1, (waveCycle - 0.92) / 0.03) * 1.0 : 0;
      const idleSwing = Math.sin(t * 2 + swayOffset) * 0.05;
      armL.rotation.z = idleSwing;
      armR.rotation.z = -idleSwing - waveAmount;
    }
  });

  const skinMat = new THREE.MeshStandardMaterial({ color: preset.skin });
  const hairMat = new THREE.MeshStandardMaterial({ color: preset.hair });
  const clothesMat = new THREE.MeshStandardMaterial({ color: preset.clothes });

  return (
    <group
      ref={groupRef}
      position={position}
      scale={scale}
      userData={{ nickname }}
      onPointerOver={() => {}}
      onPointerOut={() => {}}
      onClick={onSelect ? () => onSelect() : undefined}
    >
      {/* Blob shadow on the floor. */}
      <mesh>
        <circleGeometry args={[0.55, 16]} />
        <meshBasicMaterial color="black" transparent opacity={0.18} depthWrite={false} />
      </mesh>

      {/* --- Head --- */}
      <group
        ref={headRef}
        position={[0, 1.05, 0]}
        userData={{ part: "head" }}
        castShadow
        receiveShadow
      >
        {/* Head skin — larger, more prominent for readability. */}
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[0.5, 24, 24]} />
          <meshStandardMaterial color={preset.skin} />
        </mesh>
        {/* Hair — sits slightly above and behind the head. */}
        <mesh position={[0, 0.1, -0.02]}>
          <sphereGeometry args={[0.54, 24, 24]} />
          <meshStandardMaterial color={preset.hair} />
        </mesh>
        {/* Eyes — bright and distinct. */}
        <group position={[0, 0.12, 0.4]}>
          <mesh position={[-0.16, 0.04, 0.02]} scale={[0.6, 0.6, 0.6]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
          <mesh position={[0.16, 0.04, 0.02]} scale={[0.6, 0.6, 0.6]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
          <mesh position={[-0.17, 0.06, 0.03]} scale={[0.35, 0.35, 0.35]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.15, 0.06, 0.03]} scale={[0.35, 0.35, 0.35]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
        {/* Mouth. */}
        <mesh position={[0, -0.05, 0.42]} scale={[0.18, 0.08, 0.1]}>
          <sphereGeometry args={[0.11, 12, 12]} />
          <meshStandardMaterial color="#7a1f1f" />
        </mesh>
        {accessoryMesh(preset.accessory, preset.clothesSecondary)}
      </group>

      {/* --- Torso --- */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.55, 0.65, 0.35]} />
        <meshStandardMaterial color={preset.clothes} />
      </mesh>
      <mesh position={[0, 0.55, 0.2]} scale={[0.45, 0.55, 0.02]}>
        <boxGeometry args={[0.55, 0.65, 0.35]} />
        <meshStandardMaterial color={preset.accent} />
      </mesh>

      {/* --- Arms --- */}
      <group ref={armLRef} position={[-0.35, 0.72, 0]}>
        <mesh position={[0, -0.32, 0]} scale={[0.2, 0.65, 0.2]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={preset.skin} />
        </mesh>
      </group>
      <group ref={armRRef} position={[0.35, 0.72, 0]}>
        <mesh position={[0, -0.32, 0]} scale={[0.2, 0.65, 0.2]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={preset.skin} />
        </mesh>
      </group>

      {/* --- Legs --- */}
      <mesh position={[-0.15, 0.18, 0]} scale={[0.24, 0.45, 0.24]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={preset.clothesSecondary} />
      </mesh>
      <mesh position={[0.15, 0.18, 0]} scale={[0.24, 0.45, 0.24]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={preset.clothesSecondary} />
      </mesh>

      {/* Highlight ring for the current player. */}
      {isMine && (
        <group position={[0, 1.2, 0]}>
          <mesh>
            <torusGeometry args={[0.65, 0.03, 16, 32]} />
            <meshBasicMaterial
              color={preset.accent}
              transparent
              opacity={0.9}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

function accessoryMesh(type: string, color: string) {
  if (type === "cap") {
    return (
      <group position={[0, 0.16, 0.02]} rotation={[-0.25, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.8, 0.24, 0.6]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  if (type === "headphones") {
    return (
      <group>
        <mesh position={[-0.48, 0.06, 0]}>
          <torusKnotGeometry args={[0.18, 0.06, 12, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0.48, 0.06, 0]}>
          <torusKnotGeometry args={[0.18, 0.06, 12, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0, 0.1, 0]} scale={[1.05, 0.4, 0.02]}>
          <boxGeometry args={[1, 0.14, 0.14]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      </group>
    );
  }
  if (type === "goggles") {
    return (
      <group position={[0, 0.08, 0.42]}>
        <mesh position={[-0.18, 0, 0]}>
          <torusGeometry args={[0.15, 0.025, 8, 16]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0.18, 0, 0]}>
          <torusGeometry args={[0.15, 0.025, 8, 16]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, -0.025, 0]} scale={[1.1, 0.6, 0.2]}>
          <boxGeometry args={[0.4, 0.1, 0.02]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
      </group>
    );
  }
  if (type === "bow") {
    return (
      <group position={[0, 0.04, 0.44]}>
        <mesh position={[-0.2, 0, 0]} scale={[1, 0.6, 0.2]}>
          <boxGeometry args={[0.22, 0.22, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0.2, 0, 0]} scale={[1, 0.6, 0.2]}>
          <boxGeometry args={[0.22, 0.22, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, -0.08, 0]} scale={[0.35, 1.2, 0.2]}>
          <boxGeometry args={[0.22, 0.22, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  if (type === "headband") {
    return (
      <group position={[0, 0.11, 0.41]}>
        <mesh scale={[1.15, 0.2, 0.06]}>
          <torusGeometry args={[0.48, 0.025, 8, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  if (type === "bandana") {
    return (
      <group position={[0, 0.07, 0.43]}>
        <mesh position={[0, -0.04, -0.02]} scale={[1.05, 0.4, 1]}>
          <boxGeometry args={[1, 0.12, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, -0.09, 0.02]}>
          <coneGeometry args={[0.14, 0.1, 12]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  return null;
}

// Deterministic pseudo-random float in [0,1).
function hashFloat(seed: string, n: number): number {
  let h = 2166136261;
  const s = seed + String(n);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0xffffffff;
}
