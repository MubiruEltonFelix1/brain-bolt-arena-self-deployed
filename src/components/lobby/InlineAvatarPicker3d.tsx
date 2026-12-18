// Inline 3D avatar picker for the join page.
//
// Small scrollable row of 3D avatar previews plus a larger preview of the
// selection. Validates against the approved AVATARS3D catalog.

import { useState } from "react";
import { Canvas } from "@react-three/fiber";
import { PlayerCharacter } from "@/components/lobby/PlayerCharacter3d";
import { AVATARS3D, resolveAvatar3d } from "@/lib/avatar3d";

type InlineAvatarPicker3dProps = {
  value: string | null | undefined;
  onChange: (id: string) => void;
};

export function InlineAvatarPicker3d({ value, onChange }: InlineAvatarPicker3dProps) {
  const [previewId, setPreviewId] = useState(value ?? AVATARS3D[0].id);
  const selected = resolveAvatar3d(value, "join-picker");
  const preview = resolveAvatar3d(previewId, "join-picker");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">
          Pick your champion
        </p>
        <span className="font-mono text-xs text-volt">{preview.name}</span>
      </div>

      {/* Large 3D preview. */}
      <div className="relative w-full aspect-square max-w-sm mx-auto rounded-2xl border border-border bg-[#0B1120] overflow-hidden">
        <Canvas
          camera={{ position: [0, 0, 4.5], fov: 30, near: 0.1, far: 100 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          dpr={[1, 2]}
          style={{ width: "100%", height: "100%", display: "block" }}
        >
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 8, 5]} intensity={1} color="#ffffff" />
          <directionalLight position={[-5, 4, -5]} intensity={0.5} color="#CCFF00" />
          <PlayerCharacter
            participantId="join-preview"
            avatarId={value}
            nickname={preview.name}
            position={[0, 0, 2.5]}
            scale={1}
            isMine
          />
        </Canvas>
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <p className="font-display text-xl italic uppercase text-foreground">{preview.name}</p>
          <p className="font-mono text-[9px] uppercase text-foreground/50">{preview.tagline}</p>
        </div>
      </div>

      {/* Scrollable collection. */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2">
        {AVATARS3D.map((a) => {
          const active = a.id === value;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                onChange(a.id);
                setPreviewId(a.id);
              }}
              className={`shrink-0 w-12 h-12 rounded-xl border-2 p-1 transition-all flex items-center justify-center ${
                active
                  ? "border-volt bg-volt/10 scale-105 shadow-[0_0_16px_rgba(204,255,0,0.3)]"
                  : "border-border hover:border-foreground/40 opacity-80 hover:opacity-100"
              }`}
              aria-checked={active}
              title={a.name}
            >
              <Canvas
                camera={{ position: [0, 0, 3.5], fov: 30 }}
                gl={{ alpha: true, powerPreference: "high-performance" }}
                dpr={[1, 2]}
                style={{ width: "100%", height: "100%", display: "block" }}
              >
                <ambientLight intensity={0.6} />
                <directionalLight position={[3, 4, 3]} intensity={0.8} />
                <PlayerCharacter
                  participantId={a.id}
                  avatarId={a.id}
                  nickname={a.name}
                  position={[0, 0, 2]}
                  scale={0.65}
                />
              </Canvas>
            </button>
          );
        })}
      </div>
    </div>
  );
}
