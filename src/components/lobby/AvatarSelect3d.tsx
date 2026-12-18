// Avatar selection screen with a live 3D preview.
//
// Renders the chosen avatar from the approved catalog (AVATARS3D). Selection is
// validated against the catalog — no arbitrary asset paths or model URLs are
// accepted. The structure is ready for future cosmetics (hairstyles, clothing,
// accessories, colors, unlockables) without changing the surface API.

import { useState, useCallback } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { PlayerCharacter } from "@/components/lobby/PlayerCharacter3d";
import { AVATARS3D, type Avatar3dPreset, resolveAvatar3d } from "@/lib/avatar3d";

type AvatarSelect3dProps = {
  /** Currently selected avatar id. */
  value: string;
  /** Participant id seed used for deterministic fallback animation. */
  participantSeed: string;
  /** Called when the user confirms their selection. */
  onConfirm: (avatarId: string) => void;
  /** Display name (edited here). */
  nickname: string;
  /** Nickname change handler. */
  onNicknameChange: (nickname: string) => void;
  /** Whether a confirmation is in flight. */
  busy?: boolean;
  /** Optional close / back action. */
  onBack?: () => void;
};

const PREVIEW_POS = [0, 0, 3] as [number, number, number];

export function AvatarSelect3d({
  value,
  participantSeed,
  onConfirm,
  nickname,
  onNicknameChange,
  busy = false,
  onBack,
}: AvatarSelect3dProps) {
  const [selectedId, setSelectedId] = useState(value);
  const selected = resolveAvatar3d(selectedId, participantSeed);

  const handlePick = useCallback((id: string) => {
    if (!AVATARS3D.some((a) => a.id === id)) return; // catalog validation
    setSelectedId(id);
  }, []);

  const handleConfirm = useCallback(() => {
    onConfirm(selectedId);
  }, [selectedId, onConfirm]);

  const isValidNickname = nickname.trim().length >= 2;

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-foreground flex flex-col">
      <div className="px-6 py-4 flex items-center justify-between">
        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-2 font-mono text-xs uppercase text-foreground/60 hover:text-volt transition-colors"
          >
            <span>←</span> Back
          </button>
        )}
        <p className="font-mono text-xs uppercase tracking-widest text-volt">
          Choose your champion
        </p>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center py-6">
        {/* 3D preview — large, centered. */}
        <div className="relative w-full max-w-[640px] aspect-[4/5] mx-auto">
          <Canvas
            camera={{ position: [0, 0, 5], fov: 30, near: 0.1, far: 100 }}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            dpr={[1, 2]}
            style={{ width: "100%", height: "100%", display: "block" }}
          >
            <ambientLight intensity={0.7} />
            <directionalLight position={[5, 8, 5]} intensity={1} color="#ffffff" />
            <directionalLight position={[-5, 4, -5]} intensity={0.5} color="#CCFF00" />
            <PlayerCharacter
              participantId={participantSeed}
              avatarId={selectedId}
              nickname={nickname || "Player"}
              position={PREVIEW_POS}
              scale={1.1}
              isMine
            />
            <OrbitControls
              enableZoom={false}
              enablePan={false}
              autoRotate={false}
              enableDamping={true}
            />
          </Canvas>
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 mb-6">
            <div className="w-32 h-1 bg-[#111827] rounded-full mx-auto">
              <div className="h-full bg-volt rounded-full animate-pulse" style={{ width: "70%" }} />
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-4 text-center">
          <p className="font-display text-3xl italic uppercase">{nickname || "Player"}</p>
          <p className="font-mono text-xs uppercase tracking-widest text-foreground/50">
            {selected.tagline}
          </p>
        </div>

        {/* Scrollable avatar collection. */}
        <section className="w-full max-w-2xl mt-6 px-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/60 mb-3">
            Collection
          </p>
          <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide pb-4 snap-mandatory x-snap-mandatory">
            {AVATARS3D.map((a) => {
              const active = a.id === selectedId;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => handlePick(a.id)}
                  className={[
                    "flex shrink-0 flex-col items-center gap-2 snap-center snap-always",
                    "w-20 h-28 rounded-xl border-2 p-2 transition-all bg-background/40",
                    active
                      ? "border-volt bg-volt/10 shadow-[0_0_20px_rgba(204,255,0,0.25)] scale-105"
                      : "border-border hover:border-foreground/40",
                  ].join(" ")}
                  aria-checked={active}
                >
                  <div className="relative w-16 h-20 rounded-lg overflow-hidden bg-[#0B1120] border border-border/50">
                    <Canvas
                      camera={{ position: [0, 0, 4], fov: 30 }}
                      gl={{ alpha: true, powerPreference: "high-performance" }}
                      dpr={[1, 2]}
                      style={{ width: "100%", height: "100%", display: "block" }}
                    >
                      <ambientLight intensity={0.6} />
                      <directionalLight position={[3, 5, 3]} intensity={0.8} />
                      <PlayerCharacter
                        participantId={a.id}
                        avatarId={a.id}
                        nickname={a.name}
                        position={[0, 0, 2.5]}
                        scale={0.9}
                      />
                    </Canvas>
                  </div>
                  <span className="font-mono text-[10px] uppercase leading-none">{a.name}</span>
                  {active && <span className="size-2 rounded-full bg-volt" />}
                </button>
              );
            })}
          </div>
          <p className="font-mono text-[9px] uppercase tracking-wider text-foreground/40 mt-2 text-center">
            Swipe to browse more champions
          </p>
        </section>
      </div>

      <footer className="w-full bg-[#0A0A0C]/80 backdrop-blur border-t border-border p-8 flex flex-col items-center justify-center gap-4">
        <button
          onClick={handleConfirm}
          disabled={busy || !isValidNickname}
          className="w-full sm:w-80 bg-volt text-background font-display text-2xl py-5 skew-cta uppercase disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-transform"
        >
          {busy ? "LOCKING IN…" : "LOCK IN AVATAR"}
        </button>
        {!isValidNickname && (
          <p className="font-mono text-[10px] uppercase text-pink-shock/90">
            Pick a nickname (2+ characters)
          </p>
        )}
      </footer>
    </div>
  );
}
