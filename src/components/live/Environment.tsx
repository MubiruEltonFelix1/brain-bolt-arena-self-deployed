import {useDeviceMode} from "./DeviceMode"
import { useState, useEffect } from "react";
import { Palette } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import "./Environment.css";

import { themes, initial, read, preset, type Config } from "./environment-config";
export function asset(id: string, file: string) {
  if (!/^[a-f0-9-]{36}[.]webp$/.test(file)) return "";
  return supabase.storage.from("live-scenes").getPublicUrl(id + "/" + file).data.publicUrl;
}
function scene(id: string, x: Config, previewPhoto?: string) {
  const custom = x.theme === "custom";
  const accent = custom ? x.accent : themes.find((t) => t[0] === x.theme)![2];
  const light =
    [1, 3, 5].reduce(
      (a, k, i) => a + parseInt(accent.slice(k, k + 2), 16) * [0.3, 0.59, 0.11][i],
      0,
    ) > 146;
  const photo = (custom && (previewPhoto || asset(x.source || id, x.photo))) || preset(x.theme);
  const opacity = custom ? x.dim / 100 : x.theme === "football" ? 0.5 : 0.32;
  return {
    "--scene-accent": accent,
    "--scene-ink": light ? "#100b22" : "white",
    "--scene-bg":
      "linear-gradient(#060612bb,transparent 45%,#07061bd9),linear-gradient(rgb(8 6 25 / " +
      opacity +
      "),rgb(8 6 25 / " +
      opacity +
      ')),url("' +
      photo +
      '")',
  } as React.CSSProperties;
}
// Body scope includes the leaderboard and expanded QR rendered through portals.
export function Environment({ id, value }: { id: string; value: unknown }) {
  const x = read(value);
  const {data}=useDeviceMode();
  useEffect(() => {
    const style = scene(id, x);
    if(data)Object.assign(style,{"--scene-bg":"linear-gradient(145deg,#100b2d,#071428)"});
    document.body.dataset.scene = x.theme;
    for (const [key, v] of Object.entries(style)) document.body.style.setProperty(key, String(v));
    return () => {
      delete document.body.dataset.scene;
      for (const key of Object.keys(style)) document.body.style.removeProperty(key);
    };
  }, [id, value,data]);
  return null;
}
export function EventMark({ id, value }: { id: string; value: unknown }) {
  const x = read(value);
  if (x.theme !== "custom") return null;
  const logo = asset(x.source || id, x.logo);
  return logo || x.event ? (
    <span className="event-mark">
      {logo && <img src={logo} alt="Event logo" />}
      <b>{x.event}</b>
    </span>
  ) : null;
}

async function compress(file: File, max: number) {
  if (
    file.size > 12 * 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error();
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, max / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * ratio));
  canvas.height = Math.max(1, Math.round(img.height * ratio));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise<string>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.size <= 3145728 ? resolve(URL.createObjectURL(blob)) : reject(Error()),
      "image/webp",
      0.85,
    ),
  );
}
type Props = { id: string; value: unknown; onSave: (config: Config) => void };
export function ThemePicker(props: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!busy) setOpen(v);
      }}
    >
      <DialogTrigger aria-label="Choose environment">
        <Palette size={19} />
        <span className="hidden lg:inline">Themes</span>
      </DialogTrigger>
      <DialogContent className="scene-editor" aria-describedby={undefined}>
        <DialogTitle>Choose your environment</DialogTitle>
        <Editor {...props} busy={busy} setBusy={setBusy} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
function Editor({
  id,
  value,
  onSave,
  busy,
  setBusy,
  close,
}: Props & { busy: boolean; setBusy: (v: boolean) => void; close: () => void }) {
  const [x, set] = useState(() => read(value));
  const [error, fail] = useState("");
  const local = (s: string) => s.startsWith("blob:");
  useEffect(
    () => () => {
      if (local(x.photo)) URL.revokeObjectURL(x.photo);
    },
    [x.photo],
  );
  useEffect(
    () => () => {
      if (local(x.logo)) URL.revokeObjectURL(x.logo);
    },
    [x.logo],
  );
  const custom = x.theme === "custom";
  const preview = scene(id, x, local(x.photo) ? x.photo : undefined);
  const logo = local(x.logo) ? x.logo : asset(x.source || id, x.logo);
  async function save() {
    setBusy(true);
    fail("");
    try {
      const config = custom ? { ...x } : { ...initial, theme: x.theme };
      for (const key of ["photo", "logo"] as const) {
        // Reused artwork stays linked until a host edits this room.
        if (!config[key] || (!local(config[key]) && (!config.source || config.source === id)))
          continue;
        const file = crypto.randomUUID() + ".webp";
        const source = local(config[key]) ? config[key] : asset(config.source!, config[key]);
        const response = await fetch(source);
        if (!response.ok) throw Error();
        const blob = await response.blob();
        const { error } = await supabase.storage
          .from("live-scenes")
          .upload(id + "/" + file, blob, { contentType: blob.type });
        if (error) throw error;
        config[key] = file;
      }
      delete config.source;
      const { data, error } = await supabase.rpc("set_live_environment", {
        p_session: id,
        p_config: config,
      });
      if (error || !data) throw Error();
      onSave(config);
      close();
    } catch {
      fail("Couldn’t save this environment. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <div className="scene-options">
        {themes.map(([key, title]) => (
          <button
            key={key}
            aria-pressed={x.theme === key}
            onClick={() => set({ ...x, theme: key })}
            style={{
              backgroundImage: "linear-gradient(transparent,#08061bee),url(" + preset(key) + ")",
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div
        className="scene-example"
        style={{
          ...preview,
          backgroundImage: "var(--scene-bg)",
        }}
      >
        {custom && logo && <img src={logo} alt="Logo" />}
        <b>{(custom && x.event) || "BrainBolt Live"}</b>
        <span>Start game →</span>
      </div>
      {custom && (
        <>
          <div className="scene-fields">
            <label>
              Event name
              <input
                maxLength={40}
                placeholder="Kampala Quiz Night"
                value={x.event}
                onChange={(e) => set({ ...x, event: e.target.value })}
              />
            </label>
            <label>
              Accent
              <input
                type="color"
                value={x.accent}
                onChange={(e) => set({ ...x, accent: e.target.value })}
              />
            </label>
            {(["photo", "logo"] as const).map((key) => (
              <div key={key}>
                <label>
                  {key === "photo" ? "Background" : "Logo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      e.target.value = "";
                      setBusy(true);
                      fail("");
                      try {
                        const url = await compress(file, key === "logo" ? 512 : 1920);
                        set({ ...x, [key]: url });
                      } catch {
                        fail("Choose a JPG, PNG or WebP under 12 MB.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </label>
                {x[key] && <button onClick={() => set({ ...x, [key]: "" })}>Remove {key}</button>}
              </div>
            ))}
          </div>
          <label>
            Dim background · {x.dim}%
            <input
              type="range"
              min="15"
              max="85"
              value={x.dim}
              onChange={(e) => set({ ...x, dim: +e.target.value })}
            />
          </label>
          <p>Applied images are public to anyone with the link. Use artwork you can share.</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button
          onClick={() => {
            set(initial);
            fail("");
          }}
        >
          Reset to Island
        </button>
        <button onClick={save}>{busy ? "Working…" : "Apply to room"}</button>
      </footer>
    </fieldset>
  );
}
