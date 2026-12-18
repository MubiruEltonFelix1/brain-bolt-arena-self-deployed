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
  const accentMat = new THREE.MeshStandardMaterial({
    color: preset.accent,
    emissive: preset.accent,
    emissiveIntensity: 0.5,
    roughness: 0.4,
    metalness: 0.3,
  });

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
      <group ref={headRef} position={[0, 1.05, 0]} userData={{ part: "head" }}>
        <mesh>
          <sphereGeometry args={[0.42, 24, 24]} />
          <meshStandardMaterial color={preset.skin} />
        </mesh>
        <mesh position={[0, 0.08, -0.05]}>
          <sphereGeometry args={[0.46, 24, 24]} />
          <meshStandardMaterial color={preset.hair} />
        </mesh>
        <group position={[0, 0.1, 0.32]}>
          <mesh position={[-0.13, 0.03, 0.02]} scale={[0.5, 0.5, 0.5]}>
            <sphereGeometry args={[0.1, 12, 12]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
          <mesh position={[0.13, 0.03, 0.02]} scale={[0.5, 0.5, 0.5]}>
            <sphereGeometry args={[0.1, 12, 12]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
          <mesh position={[-0.135, 0.045, 0.03]} scale={[0.3, 0.3, 0.3]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.125, 0.045, 0.03]} scale={[0.3, 0.3, 0.3]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
        <mesh position={[0, -0.04, 0.33]} scale={[0.14, 0.06, 0.08]}>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshStandardMaterial color="#7a1f1f" />
        </mesh>
        {accessoryMesh(preset.accessory, preset.clothesSecondary)}
      </group>

      {/* --- Torso --- */}
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[0.5, 0.62, 0.32]} />
        <meshStandardMaterial color={preset.clothes} />
      </mesh>
      <mesh position={[0, 0.55, 0.18]} scale={[0.42, 0.5, 0.02]}>
        <boxGeometry args={[0.5, 0.62, 0.32]} />
        <meshStandardMaterial color={preset.accent} />
      </mesh>

      {/* --- Arms --- */}
      <group ref={armLRef} position={[-0.32, 0.72, 0]}>
        <mesh position={[0, -0.3, 0]} scale={[0.18, 0.62, 0.18]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={preset.skin} />
        </mesh>
      </group>
      <group ref={armRRef} position={[0.32, 0.72, 0]}>
        <mesh position={[0, -0.3, 0]} scale={[0.18, 0.62, 0.18]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={preset.skin} />
        </mesh>
      </group>

      {/* --- Legs --- */}
      <mesh position={[-0.14, 0.18, 0]} scale={[0.22, 0.42, 0.22]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={preset.clothesSecondary} />
      </mesh>
      <mesh position={[0.14, 0.18, 0]} scale={[0.22, 0.42, 0.22]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={preset.clothesSecondary} />
      </mesh>

      {/* Highlight ring for the current player. */}
      {isMine && (
        <group position={[0, 1.15, 0]}>
          <mesh>
            <torusGeometry args={[0.62, 0.025, 16, 32]} />
            <meshBasicMaterial color={preset.accent} transparent opacity={0.9} depthWrite={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function accessoryMesh(type: string, color: string) {
  if (type === "cap") {
    return (
      <group position={[0, 0.14, 0.02]} rotation={[-0.25, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.72, 0.22, 0.55]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  if (type === "headphones") {
    return (
      <group>
        <mesh position={[-0.42, 0.05, 0]}>
          <torusKnotGeometry args={[0.16, 0.05, 12, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0.42, 0.05, 0]}>
          <torusKnotGeometry args={[0.16, 0.05, 12, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0, 0.08, 0]} scale={[0.95, 0.35, 0.02]}>
          <boxGeometry args={[0.9, 0.12, 0.12]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      </group>
    );
  }
  if (type === "goggles") {
    return (
      <group position={[0, 0.06, 0.34]}>
        <mesh position={[-0.15, 0, 0]}>
          <torusGeometry args={[0.13, 0.02, 8, 16]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0.15, 0, 0]}>
          <torusGeometry args={[0.13, 0.02, 8, 16]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, -0.02, 0]} scale={[1, 0.5, 0.2]}>
          <boxGeometry args={[0.34, 0.08, 0.02]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
      </group>
    );
  }
  if (type === "bow") {
    return (
      <group position={[0, 0.02, 0.36]}>
        <mesh position={[-0.16, 0, 0]} scale={[1, 0.5, 0.15]}>
          <boxGeometry args={[0.18, 0.18, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0.16, 0, 0]} scale={[1, 0.5, 0.15]}>
          <boxGeometry args={[0.18, 0.18, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, -0.06, 0]} scale={[0.3, 1, 0.15]}>
          <boxGeometry args={[0.18, 0.18, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  if (type === "headband") {
    return (
      <group position={[0, 0.09, 0.33]}>
        <mesh scale={[1.05, 0.18, 0.05]}>
          <torusGeometry args={[0.42, 0.02, 8, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  }
  if (type === "bandana") {
    return (
      <group position={[0, 0.05, 0.35]}>
        <mesh position={[0, -0.03, -0.02]} scale={[0.95, 0.35, 0.9]}>
          <boxGeometry args={[0.9, 0.1, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, -0.07, 0.02]}>
          <coneGeometry args={[0.12, 0.08, 12]} />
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
