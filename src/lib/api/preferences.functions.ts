// User preference persistence for the Settings area.
//
// Authenticated, user-scoped key/value store backed by `public.user_preferences`
// with RLS (auth.uid() = user_id). Every handler runs through
// `requireSupabaseAuth` so only the owning user can read/write their own prefs.
//
// Values are stored as jsonb so any primitive or small object can be saved.
// The client reads/writes via these server functions — never direct supabase
// calls from the browser — so the schema stays a server-side detail.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type ServerContext = {
  supabase: import("@supabase/supabase-js").SupabaseClient;
  userId: string;
};

/** Serializable preference value. */
export type PrefValue = string | number | boolean;

export type UserPreference = {
  key: string;
  value: PrefValue;
  updatedAt: string;
};

/** Allowed preference keys. This is the closed set — nothing outside it can be
 *  written, which keeps the surface minimal and auditable. */
export const PREF_KEYS = ["sound_effects", "background_music", "reduced_motion", "theme"] as const;

export type PrefKey = (typeof PREF_KEYS)[number];

export function isPrefKey(value: unknown): value is PrefKey {
  return typeof value === "string" && (PREF_KEYS as readonly string[]).includes(value);
}

/** Default preferences returned when nothing is stored yet. */
export const DEFAULT_PREFS: Record<PrefKey, PrefValue> = {
  sound_effects: true,
  background_music: false,
  reduced_motion: false,
  theme: "system",
};

export type GetPreferencesResult =
  | {
      error: null;
      preferences: Record<PrefKey, PrefValue>;
    }
  | {
      error: "query_failed";
      preferences: null;
    };

export type SetPreferenceResult =
  | {
      ok: true;
      error: null;
    }
  | {
      ok: false;
      error: "invalid_key" | "query_failed";
    };

export const getUserPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ data, context }): Promise<GetPreferencesResult> => {
    const { supabase, userId } = context as unknown as ServerContext;

    const { data: rows, error } = await supabase
      .from("user_preferences")
      .select("key, value, updated_at")
      .eq("user_id", userId);

    if (error) {
      return { error: "query_failed", preferences: null };
    }

    const prefs: Record<PrefKey, PrefValue> = { ...DEFAULT_PREFS };
    for (const row of rows ?? []) {
      if (isPrefKey(row.key)) {
        const raw = row.value as PrefValue;
        prefs[row.key] = raw;
      }
    }

    return { error: null, preferences: prefs };
  });

export const setUserPreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      key: z.string().min(1).max(80),
      value: z.union([z.string(), z.number(), z.boolean()]),
    }),
  )
  .handler(async ({ data, context }): Promise<SetPreferenceResult> => {
    const { supabase, userId } = context as unknown as ServerContext;

    if (!isPrefKey(data.key)) {
      return { ok: false, error: "invalid_key" };
    }

    const { error } = await supabase.from("user_preferences").upsert(
      {
        user_id: userId,
        key: data.key,
        value: data.value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id, key" },
    );

    if (error) {
      return { ok: false, error: "query_failed" };
    }

    return { ok: true, error: null };
  });

export const deleteUserPreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ key: z.string().min(1).max(80) }))
  .handler(async ({ data, context }): Promise<SetPreferenceResult> => {
    const { supabase, userId } = context as unknown as ServerContext;

    if (!isPrefKey(data.key)) {
      return { ok: false, error: "invalid_key" };
    }

    const { error } = await supabase
      .from("user_preferences")
      .delete()
      .eq("user_id", userId)
      .eq("key", data.key);

    if (error) {
      return { ok: false, error: "query_failed" };
    }

    return { ok: true, error: null };
  });
