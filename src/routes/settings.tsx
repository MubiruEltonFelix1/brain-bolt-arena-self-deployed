import { recordIssue } from "@/lib/runtime-health";
import { TabDiagnostics } from "@/components/TabDiagnostics";
import { MobileIcon } from "@/components/MobileIcon";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuthState } from "@/lib/auth-state";
import { HostShell } from "@/components/host-shell";
import { PageLoader } from "@/components/BoltLoader";
import {
  getUserPreferences,
  setUserPreference,
  type PrefKey,
  DEFAULT_PREFS,
} from "@/lib/api/preferences.functions";
import { toastError } from "@/lib/errors";
import type { PrefValue } from "@/lib/api/preferences.functions";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
  head: () => ({
    meta: [
      { title: "Settings · BrainBolt" },
      {
        name: "description",
        content: "Your BrainBolt account, gameplay and appearance preferences.",
      },
    ],
  }),
});

type StoredPrefs = Record<string, unknown>;

/** Field-level validation copy that must surface verbatim (not masked). */
function validationError(message: string): Error {
  const err = new Error(message);
  err.name = "ValidationError";
  return err;
}

function SettingsPage() {
  const { user, status } = useAuthState();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState<StoredPrefs>({ ...DEFAULT_PREFS });
  const [attempt, retry] = useState(0);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  // Profile fields (editable, already supported by the profiles table).
  const [profile, setProfile] = useState<{
    display_name: string;
    username: string | null;
    avatar_url: string | null;
  } | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);

  useEffect(() => {
    setLoaded(null);
    setLoadFailed(false);
    setEditingProfile(false);
    if (!user) return;
    let cancelled = false;
    async function load(id: string) {
      try {
        const [preferences, profileResult] = await Promise.all([
          getUserPreferences({ data: {} }),
          supabase.from("profiles").select("display_name, username, avatar_url").eq("id", id).maybeSingle(),
        ]);
        if (cancelled) return;
        const row = profileResult.data;
        if (preferences.error || profileResult.error || !row) throw new Error("Settings unavailable");
        setPrefs({ ...DEFAULT_PREFS, ...preferences.preferences });
        setProfile({ ...row, display_name: row.display_name ?? "" });
        setDisplayName(row.display_name ?? "");
        setUsername(row.username ?? "");
      } catch {
        if (!cancelled) {
          recordIssue("settings");
          setLoadFailed(true);
        }
      } finally {
        if (!cancelled) setLoaded(id);
      }
    }
    void load(user.id);
    return () => { cancelled = true; };
  }, [user?.id, attempt]);

  // --- Preference persistence ------------------------------------------------

  const savePref = useCallback(async (key: PrefKey, value: PrefValue) => {
    setSaving(true);
    try {
      const result = await setUserPreference({
        data: { key, value },
      });
      if (result.error === "invalid_key") {
        throw validationError(`Unknown preference: ${key}`);
      }
      if (!result.ok) {
        throw new Error("Could not save preference.");
      }
      setPrefs((prev) => ({ ...prev, [key]: value }));
      toast.success("Saved");
    } catch (err) {
      recordIssue("settings");
      if (err instanceof Error && err.name === "ValidationError") {
        toast.error(err.message);
      } else {
        toastError(err, { context: "save preference", fallback: "Couldn't save that preference." });
      }
    } finally {
      setSaving(false);
    }
  }, []);

  function prefValue(key: PrefKey): unknown {
    return prefs[key] ?? DEFAULT_PREFS[key];
  }

  // --- Profile save ----------------------------------------------------------

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !user) return;
    setSaving(true);
    try {
      const patch: { display_name?: string; username?: string | null } = {};
      if (displayName.trim() && displayName.trim() !== profile.display_name) {
        patch.display_name = displayName.trim();
      }
      const nextUsername = username.trim() || null;
      if (nextUsername !== profile.username) {
        if (nextUsername) {
          if (!/^[a-zA-Z0-9_]{3,20}$/.test(nextUsername)) {
            throw validationError("Username: 3–20 chars, letters/numbers/underscore only.");
          }
          const { data: taken } = await supabase
            .from("profiles")
            .select("id")
            .ilike("username", nextUsername)
            .neq("id", user.id)
            .maybeSingle();
          if (taken) throw validationError("Username already taken.");
        }
        patch.username = nextUsername;
      }
      if (Object.keys(patch).length === 0) {
        toast.info("Nothing to save");
        return;
      }
      const { data, error } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", user.id)
        .select("*")
        .single();
      if (error) throw error;
      setProfile(
        data as { display_name: string; username: string | null; avatar_url: string | null },
      );
      setDisplayName(data.display_name ?? "");
      setUsername(data.username ?? "");
      toast.success("Profile updated");
      setEditingProfile(false);
    } catch (err) {
      if (err instanceof Error && err.name === "ValidationError") {
        toast.error(err.message);
      } else {
        toastError(err, { context: "update profile", fallback: "Could not update your profile." });
      }
    } finally {
      setSaving(false);
    }
  }

  if (status === "loading" || (user && loaded !== user.id)) {
    return (
      <HostShell title="Settings">
        <PageLoader fill="section" label="Loading settings" />
      </HostShell>
    );
  }

  if (user && loadFailed) return (
    <HostShell title="Settings">
      <div className="mx-auto max-w-md p-8 text-center space-y-4">
        <p role="alert">Couldn’t load your settings. Check your connection and try again.</p>
        <button className="min-h-12 rounded-xl bg-volt text-black font-bold px-6" onClick={() => retry(n => n + 1)}>Retry</button>
      </div>
    </HostShell>
  );

  if (!user || !profile) {
    return (
      <HostShell title="Settings">
        <div className="min-h-[60vh] grid place-items-center px-6">
          <div className="max-w-md text-center space-y-4">
            <p className="font-display text-2xl italic uppercase">Sign in to manage settings</p>
            <p className="text-sm text-foreground/60">
              Your preferences are tied to your account. Sign in to save them.
            </p>
            <button
              onClick={() => navigate({ to: "/" })}
              className="min-h-11 bg-volt text-background font-display text-lg uppercase italic px-6 py-3 skew-cta"
            >
              BACK TO ARENA
            </button>
          </div>
        </div>
      </HostShell>
    );
  }

  return (
    <HostShell title="Settings">
      <div className="max-w-3xl mx-auto px-6 py-10 space-y-10">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-volt">Settings</p>
            <h1 className="font-display text-5xl italic uppercase mt-1">Your settings</h1>
          </div>
          <Link
            to="/"
            className="border border-border px-5 py-2.5 font-mono text-xs uppercase hover:border-volt hover:text-volt transition-colors"
          >
            Back to arena
          </Link>
        </div>

        {/* Account */}
        <section className="border border-border bg-card p-6 space-y-6">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl italic uppercase text-volt">Account</span>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 bg-background/30 border border-border p-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase text-foreground/50">Display name</p>
                <p className="font-bold mt-1">{profile.display_name}</p>
              </div>
              <p className="font-mono text-xs text-foreground/40">Edit below</p>
            </div>
            <div className="flex items-center justify-between gap-4 bg-background/30 border border-border p-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase text-foreground/50">Username</p>
                <p className="font-bold mt-1">
                  {profile.username ? `@${profile.username}` : "No username set"}
                </p>
              </div>
              <p className="font-mono text-xs text-foreground/40">Edit below</p>
            </div>
            <div className="flex items-center justify-between gap-4 bg-background/30 border border-border p-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase text-foreground/50">Email</p>
                <p className="font-mono text-sm text-foreground/60 mt-1">{user.email ?? "—"}</p>
              </div>
              <p className="font-mono text-xs text-foreground/40">Managed by Supabase Auth</p>
            </div>
          </div>

          {editingProfile ? (
            <form onSubmit={saveProfile} className="space-y-4 mt-4">
              <div className="space-y-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">
                  Your Brain Bolt champion
                </p>
                <label className="block">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
                    Display name
                  </span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={40}
                    required
                    className="mt-1 w-full bg-background border border-border py-3 px-4 font-mono text-sm focus:outline-none focus:border-volt"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
                    Username
                  </span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ""))}
                    placeholder="letters, numbers, underscore"
                    className="mt-1 w-full bg-background border border-border py-3 px-4 font-mono text-sm focus:outline-none focus:border-volt"
                  />
                  <span className="block mt-1 font-mono text-[10px] uppercase text-foreground/40">
                    3–20 characters. Must be unique.
                  </span>
                </label>
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-volt text-background font-display text-xl px-8 py-3 skew-cta active:scale-95 transition-transform disabled:opacity-60"
                >
                  {saving ? "SAVING…" : "SAVE"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="border border-border px-8 py-3 font-mono text-xs uppercase text-foreground/70 hover:border-volt hover:text-volt transition-colors"
                >
                  CLOSE
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={() => setEditingProfile(true)}
              className="border border-border px-5 py-2 font-mono text-xs uppercase text-foreground/70 hover:border-volt hover:text-volt transition-colors"
            >
              Edit profile
            </button>
          )}
        </section>

        {/* Gameplay */}
        <section className="border border-border bg-card p-6 space-y-6">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl italic uppercase text-cyan-jolt">Gameplay</span>
          </div>
          <div className="space-y-5">
            <PrefRow
              key="sound_effects"
              label="Sound effects"
              description="UI clicks, answer locks and round transitions."
              value={prefValue("sound_effects") as boolean}
              onChange={(v) => void savePref("sound_effects", v)}
              disabled={saving}
            />
            <PrefRow
              key="background_music"
              label="Background music"
              description="Ambient track during lobbies and between rounds."
              value={prefValue("background_music") as boolean}
              onChange={(v) => void savePref("background_music", v)}
              disabled={saving}
            />
            <PrefRow
              key="reduced_motion"
              label="Reduced motion"
              description="Turns off non-essential animations throughout the app."
              value={prefValue("reduced_motion") as boolean}
              onChange={(v) => void savePref("reduced_motion", v)}
              disabled={saving}
            />
          </div>
        </section>

        {/* Appearance */}
        <section className="border border-border bg-card p-6 space-y-6">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl italic uppercase text-amber-spark">
              Appearance
            </span>
          </div>
          <div className="space-y-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              Theme
            </p>
            <div className="grid grid-cols-3 gap-3">
              {["system", "dark", "light"].map((theme) => (
                <button
                  key={theme}
                  onClick={() => void savePref("theme", theme)}
                  disabled={saving}
                  aria-pressed={prefValue("theme") === theme}
                  className={`flex flex-col items-center gap-2 p-3 border rounded-md font-mono text-xs uppercase transition-colors ${
                    prefValue("theme") === theme
                      ? "border-volt bg-volt/10 text-volt"
                      : "border-border bg-background/30 text-foreground/60 hover:border-volt hover:text-volt"
                  }`}
                >
                  {theme === "system" ? (
                    <>
                      <span className="text-[10px]"><MobileIcon symbol="📱" /></span>
                      <span>System</span>
                    </>
                  ) : theme === "dark" ? (
                    <>
                      <span className="text-[10px]"><MobileIcon symbol="🌙" /></span>
                      <span>Dark</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px]"><MobileIcon symbol="☀️" /></span>
                      <span>Light</span>
                    </>
                  )}
                </button>
              ))}
            </div>
            <p className="font-mono text-[10px] uppercase text-foreground/40">
              BrainBolt is a dark-first esports app. Your theme choice is saved to your account and
              applied on next load.
            </p>
          </div>
        </section>

        <TabDiagnostics />

        {/* Notifications */}
        <section className="border border-border bg-card p-6 space-y-6">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl italic uppercase text-pink-shock">
              Notifications
            </span>
          </div>
          <div className="space-y-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              No notification preferences yet
            </p>
            <p className="text-sm text-foreground/60">
              BrainBolt doesn't send email or push notifications yet, so there's nothing to toggle
              here. When notification infrastructure lands, preferences will appear in this section.
            </p>
          </div>
        </section>
      </div>
    </HostShell>
  );
}

function PrefRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-3">
      <div className="min-w-0 flex-1">
        <p className="font-bold">{label}</p>
        <p className="font-mono text-[10px] uppercase text-foreground/50">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={value}
        onClick={() => onChange(!value)}
        disabled={disabled}
        className={`relative inline-flex w-14 h-8 shrink-0 cursor-pointer items-center rounded-full border-2 p-0.5 transition-colors ${
          value ? "border-volt bg-volt" : "border-border bg-background/30"
        }`}
      >
        <span
          className={`block size-5 rounded-full bg-background transition-transform ${
            value ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
