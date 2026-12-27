import { useBrandingProfiles } from "@/hooks/use-branding-profiles";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { HostShell } from "@/components/host-shell";
import { useHostStatus } from "@/hooks/use-host-status";
import { BrandBanner } from "@/components/BrandBanner";
import type { BrandingProfile } from "@/lib/branding";
import { toast } from "sonner";
import { toastError, toastHostAccessError } from "@/lib/errors";

export const Route = createFileRoute("/branding")({
  component: BrandingPage,
});

type Draft = {
  id: string | null;
  organization_name: string;
  logo_url: string;
  primary_color: string;
  secondary_color: string;
};

const EMPTY: Draft = {
  id: null,
  organization_name: "",
  logo_url: "",
  primary_color: "#CCFF00",
  secondary_color: "#FF2D55",
};

const hex = /^#[0-9a-f]{6}$/i;
function validLogo(url: string) {
  try {
    return ["https:", "http:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
const palettes = [
  ["Electric", "#CCFF00", "#1EDBF4"],
  ["Sunset", "#FFB34C", "#FF4B88"],
  ["Ocean", "#55E2FF", "#5965FF"],
  ["Orchid", "#E6A7FF", "#883DFF"],
];
function BrandingPage() {
  const { user, canHost } = useHostStatus();
  const { data, refetch: load, isError: loadError, isLoading } = useBrandingProfiles(user?.id);
  const profiles = data?.profiles ?? [];
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);

  const [compact, setCompact] = useState(false);
  const [failedLogo, setFailedLogo] = useState("");

  const logo = draft.logo_url.trim();
  const invalidLogo = !!logo && (!validLogo(logo) || failedLogo === logo);
  const invalidColor = !hex.test(draft.primary_color) || !hex.test(draft.secondary_color);
  useEffect(() => setDraft(EMPTY), [user?.id]);

  function edit(p: BrandingProfile) {
    document.getElementById("brand-editor")?.scrollIntoView({ block: "start" });
    setDraft({
      id: p.id,
      organization_name: p.organization_name,
      logo_url: p.logo_url ?? "",
      primary_color: p.primary_color ?? "#CCFF00",
      secondary_color: p.secondary_color ?? "#FF2D55",
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !data) return;
    if (!canHost) return toastHostAccessError({ context: "save branding pre-check" });
    const name = draft.organization_name.trim();
    if (name.length < 2) return toast.error("Organization name required");

    if (invalidLogo || invalidColor) return;
    setSaving(true);
    const payload = {
      owner_principal_id: data.owner,
      organization_name: name,
      logo_url: draft.logo_url.trim() || null,
      primary_color: hex.test(draft.primary_color) ? draft.primary_color : EMPTY.primary_color,
      secondary_color: hex.test(draft.secondary_color)
        ? draft.secondary_color
        : EMPTY.secondary_color,
    };

    const { error } = draft.id
      ? await supabase
          .from("branding_profiles")
          .update(payload)
          .eq("id", draft.id)
          .select("id")
          .single()
      : await supabase.from("branding_profiles").insert(payload).select("id").single();
    setSaving(false);
    if (error) return toastError(error, { context: "save branding" });
    toast.success(draft.id ? "Branding updated" : "Branding created");
    setDraft(EMPTY);
    load();
  }

  async function remove(id: string) {
    if (
      !confirm(
        "Delete this branding profile? Existing sessions using it will fall back to BrainBolt defaults.",
      )
    )
      return;
    const { error } = await supabase
      .from("branding_profiles")
      .delete()
      .eq("id", id)
      .select("id")
      .single();
    if (error) return toastError(error, { context: "delete branding" });
    toast.success("Deleted");
    if (draft.id === id) setDraft(EMPTY);
    load();
  }

  const preview: BrandingProfile = {
    id: draft.id ?? "preview",
    owner_principal_id: user?.id ?? "",
    organization_name: draft.organization_name || "Your Organization",
    logo_url: invalidLogo ? null : logo || null,
    primary_color: hex.test(draft.primary_color) ? draft.primary_color : EMPTY.primary_color,
    secondary_color: hex.test(draft.secondary_color)
      ? draft.secondary_color
      : EMPTY.secondary_color,
  };

  return (
    <HostShell title="Branding">
      <div className="max-w-6xl mx-auto px-4 sm:px-7 py-8 space-y-7">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-volt">Host studio</p>
          <h1 className="font-display text-4xl sm:text-6xl italic uppercase mt-2">
            Brand your game
          </h1>
          <p className="text-foreground/60 text-sm mt-2 max-w-xl">
            Add your organization's identity to matches. BrainBolt branding stays visible — this
            adds a "Presented by" banner across the lobby, host, player and results screens.
          </p>
        </div>

        <section className="grid lg:grid-cols-2 gap-6 items-start">
          <form
            id="brand-editor"
            onSubmit={save}
            className="scroll-mt-24 min-w-0 rounded-3xl bg-card border border-border p-5 sm:p-7 space-y-5"
          >
            <h2 className="font-display text-2xl italic uppercase">
              {draft.id ? "Edit profile" : "New profile"}
            </h2>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase text-foreground/60">
                Organization name
              </span>
              <input
                value={draft.organization_name}
                onChange={(e) => setDraft({ ...draft, organization_name: e.target.value })}
                placeholder="Makerere Tech Challenge"
                className="w-full rounded-xl bg-background border border-border px-3 py-3 focus:outline-none focus:border-volt"
                maxLength={80}
              />
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase text-foreground/60">
                Logo URL (optional)
              </span>
              <input
                value={draft.logo_url}
                onChange={(e) => {
                  setFailedLogo("");
                  setDraft({ ...draft, logo_url: e.target.value });
                }}
                type="url"
                placeholder="https://your-org.com/logo.png"
                className="w-full rounded-xl bg-background border border-border px-3 py-3 focus:outline-none focus:border-volt"
              />
              <span className="text-[10px] text-foreground/40">
                Paste a public image URL. Square, min 128×128 recommended.
              </span>
            </label>

            {invalidLogo && (
              <p role="alert" className="text-sm text-rose-300">
                Use a working public image link or leave the logo blank.
              </p>
            )}
            <fieldset className="space-y-3">
              <legend className="font-bold">Team colours</legend>
              <div className="flex flex-wrap gap-2">
                {palettes.map(([name, primary_color, secondary_color]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setDraft({ ...draft, primary_color, secondary_color })}
                    className="inline-flex items-center gap-2 rounded-full px-3 min-h-10 bg-white/5 hover:bg-white/10 text-xs border border-white/10"
                  >
                    <span
                      className="size-4 rounded-full"
                      style={{
                        background:
                          "linear-gradient(120deg," +
                          primary_color +
                          " 50%," +
                          secondary_color +
                          " 50%)",
                      }}
                    />
                    {name}
                  </button>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {(["primary_color", "secondary_color"] as const).map((key) => {
                  const name = key === "primary_color" ? "Primary" : "Secondary";
                  return (
                    <div key={key} className="min-w-0">
                      <label htmlFor={key} className="text-sm">
                        {name}
                      </label>
                      <div className="flex items-center rounded-xl bg-background border border-border p-1 mt-1 focus-within:border-volt">
                        <input
                          type="color"
                          aria-label={"Choose " + name}
                          className="cursor-pointer size-11 shrink-0"
                          value={hex.test(draft[key]) ? draft[key] : EMPTY[key]}
                          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                        />
                        <input
                          id={key}
                          maxLength={7}
                          aria-invalid={!hex.test(draft[key])}
                          value={draft[key]}
                          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                          className="w-full min-w-0 font-mono uppercase px-2 outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              {invalidColor && (
                <p role="alert" className="text-rose-300 text-sm">
                  Use six hex digits with a leading #, such as #CCFF00.
                </p>
              )}
            </fieldset>
            <div className="flex items-center gap-3 pt-2">
              <button
                disabled={
                  saving ||
                  !canHost ||
                  !data ||
                  invalidColor ||
                  invalidLogo ||
                  draft.organization_name.trim().length < 2
                }
                className="rounded-xl bg-volt text-black text-sm font-bold px-5 min-h-12 disabled:opacity-40"
              >
                {saving ? "Saving…" : draft.id ? "Save changes" : "Create profile"}
              </button>
              {draft.id && (
                <button
                  type="button"
                  onClick={() => setDraft(EMPTY)}
                  className="font-mono text-xs uppercase text-foreground/60 hover:text-volt"
                >
                  Cancel
                </button>
              )}
            </div>
            {!canHost && (
              <p className="text-[11px] text-foreground/50">
                You need hosting authorization to create branding profiles.
              </p>
            )}
          </form>

          <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Live preview</h2>
              <div className="flex gap-1 rounded-xl bg-card p-1">
                {["Lobby", "Compact"].map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={compact === !!i}
                    onClick={() => setCompact(!!i)}
                    className="text-xs rounded-lg px-3 min-h-10 aria-pressed:bg-white/15"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-3xl overflow-hidden bg-[#061426] border border-white/10">
              {preview.logo_url && (
                <img
                  alt=""
                  src={preview.logo_url}
                  className="hidden"
                  onError={() => setFailedLogo(logo)}
                />
              )}
              <BrandBanner
                branding={preview}
                variant={compact ? "compact" : "banner"}
                className="p-4"
              />
              <div
                className="p-6 text-center text-white"
                style={{
                  background:
                    "radial-gradient(ellipse at 50% 100%," +
                    preview.secondary_color +
                    "44, transparent 74%)",
                }}
              >
                <div className="mt-4 text-xs uppercase tracking-widest text-white/70">
                  {compact ? "Question 1 of 10" : "Game PIN"}
                </div>
                <div className="text-4xl sm:text-5xl font-display italic mt-2">
                  {compact ? "Ready to play?" : "482 913"}
                </div>
                <div className="flex items-end justify-center my-6">
                  {(compact ? ["000"] : ["102", "000", "221"]).map((id) => (
                    <img
                      key={id}
                      alt=""
                      src={"/crew/" + id + ".webp"}
                      className={id === "000" ? "w-[40%]" : "w-[29%]"}
                    />
                  ))}
                </div>
                <p className="text-sm">
                  {compact ? "Get ready for the first question" : "Waiting for players"}
                </p>
              </div>
            </div>
            <p className="text-sm text-foreground/60">
              Sample game. Select a saved profile beside the game mode on the Host page.
            </p>
          </aside>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl italic uppercase">Your profiles</h2>
          {isLoading ? (
            <p role="status">Loading profiles…</p>
          ) : loadError ? (
            <button className="text-volt" onClick={() => void load()}>
              Couldn’t load profiles. Retry
            </button>
          ) : profiles.length === 0 ? (
            <div className="border-2 border-dashed border-border p-8 text-center text-foreground/50 text-sm">
              No branding profiles yet.
            </div>
          ) : (
            <ul className="space-y-2">
              {profiles.map((p) => (
                <li
                  key={p.id}
                  className="rounded-2xl bg-card border border-border p-3 flex items-center gap-2 sm:gap-4"
                >
                  {p.logo_url ? (
                    <img
                      src={p.logo_url}
                      alt=""
                      className="h-10 w-10 object-contain bg-white/5 p-1"
                    />
                  ) : (
                    <div className="h-10 w-10 bg-background border border-border grid place-items-center text-xs font-mono text-foreground/40">
                      —
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-display italic uppercase truncate">{p.organization_name}</p>
                    <div className="flex gap-1 mt-1">
                      {p.primary_color && (
                        <span
                          className="h-3 w-3 border border-border"
                          style={{ background: p.primary_color }}
                        />
                      )}
                      {p.secondary_color && (
                        <span
                          className="h-3 w-3 border border-border"
                          style={{ background: p.secondary_color }}
                        />
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => edit(p)}
                    className="font-mono text-xs uppercase border border-border rounded-xl px-3 min-h-11 hover:border-volt hover:text-volt"
                  >
                    Edit
                  </button>
                  <button
                    aria-label={"Delete " + p.organization_name}
                    onClick={() => remove(p.id)}
                    className="font-mono text-xs uppercase border border-border rounded-xl px-3 min-h-11 hover:border-pink-shock hover:text-pink-shock"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </HostShell>
  );
}
