import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Folder,
  FolderPlus,
  Grid2X2,
  List,
  Star,
  Play,
  Ellipsis,
  LibraryBig,
  File,
  Trash2,
  PanelLeft,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { cover } from "@/lib/arena-discovery";
import { libraryRead, librarySave } from "@/lib/api/library.functions";
import { emptyLibrary, organize, type Book, type Shelves } from "@/lib/library";
import type { feature } from "@/lib/baraka";
import { supabase } from "@/integrations/supabase/client";
import "./library.css";
const filters = [
  ["All quizzes", LibraryBig],
  ["Favorites", Star],
  ["Drafts", File],
  ["Trash", Trash2],
] as const;
type Props = {
  owner: string;
  books: Book[];
  spotlight?: ReactNode;
  spotTitle: typeof feature.title;
  inbox: ReactNode;
  copy: (id: string) => Promise<void>;
  busy: string | null;
  archive: (id: string, name: string) => Promise<void>;
  reload: () => Promise<void>;
};
export function Library({
  owner,
  books,
  spotlight,
  spotTitle,
  inbox,
  copy,
  busy,
  archive,
  reload,
}: Props) {
  const [view, setView] = useState("All quizzes"),
    [query, search] = useState(""),
    [modal, show] = useState<"new" | "browse" | Book | null>(null),
    [saving, setSaving] = useState(false);
  const key = ["library-v2", owner];
  const cache = useQueryClient();
  const prefs = useQuery({ queryKey: key, queryFn: () => libraryRead(), retry: 1 });
  const s = prefs.data?.value ?? emptyLibrary;
  const frozen = saving || !prefs.data;
  async function save(patch: Partial<Shelves>) {
    if (frozen || !prefs.data) return false;
    const value = { ...s, ...patch };
    setSaving(true);
    try {
      const version = await librarySave({ data: { version: prefs.data.version, value } });
      cache.setQueryData(key, { value, version });
      return true;
    } catch {
      toast.error("Library changed or unavailable. Refreshing your folders.");
      await prefs.refetch();
      return false;
    } finally {
      setSaving(false);
    }
  }
  function browse(t: string) {
    setView(t);
    search("");
    show(null);
  }
  function move(id: string, to: string) {
    const locations = { ...s.locations };
    if (to) locations[id] = to;
    else delete locations[id];
    return save({ locations });
  }
  async function update(book: Book, changes: { title?: string; archived_at?: null }) {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("quizzes")
        .update(changes)
        .eq("id", book.id)
        .eq("owner_principal_id", owner)
        .select("id")
        .single();
      if (error) throw error;
      await reload();
      return true;
    } catch {
      toast.error("Could not update this quiz. Please retry.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  const rows = organize(books, s, view, query);
  const folder = s.folders.find((f) => f.id === view);
  const sidebar = (
    <>
      {filters.map(([t, I]) => (
        <button key={t} aria-pressed={t === view} onClick={() => browse(t)}>
          <I />
          {t}
        </button>
      ))}
      <h3>Folders</h3>
      {s.folders.map((f) => (
        <button key={f.id} aria-pressed={view === f.id} onClick={() => browse(f.id)}>
          <Folder />
          {f.name}
        </button>
      ))}
      <button disabled={frozen} onClick={() => show("new")}>
        <FolderPlus />
        New folder
      </button>
    </>
  );
  const featured =
    !!spotlight &&
    view === "All quizzes" &&
    (spotTitle + " Spotlight fan challenge music")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  return (
    <div className="shelf">
      <aside className="shelf-side">{sidebar}</aside>
      <div className="min-w-0 space-y-5">
        <div className="flex justify-between items-center gap-2 flex-wrap">
          <h1>{folder?.name ?? (view === "All quizzes" ? "My library" : view)}</h1>
          <Link className="sh-primary" to="/create">
            <Plus />
            Create quiz
          </Link>
        </div>
        {inbox}
        {prefs.isError && (
          <button onClick={() => prefs.refetch()}>Folders unavailable · Retry</button>
        )}
        <div className="sh-tools">
          <input
            type="search"
            aria-label="Search quizzes and folders"
            placeholder="Search quizzes or folders"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button className="sh-browse" onClick={() => show("browse")}>
            <PanelLeft />
            Browse
          </button>
          <select
            aria-label="Sort quizzes"
            disabled={frozen}
            value={s.sort}
            onChange={(e) => save({ sort: e.target.value as Shelves["sort"] })}
          >
            <option value="recent">Newest</option>
            <option value="title">A–Z</option>
            <option value="plays">Most plays</option>
          </select>
          <button
            disabled={frozen}
            aria-label="Grid"
            aria-pressed={!s.list}
            onClick={() => save({ list: false })}
          >
            <Grid2X2 />
          </button>
          <button
            disabled={frozen}
            aria-label="List"
            aria-pressed={s.list}
            onClick={() => save({ list: true })}
          >
            <List />
          </button>
        </div>
        {view === "All quizzes" ? (
          <>
            <div className="flex justify-between items-center">
              <b>Folders</b>
              <button
                className="text-volt flex gap-2 items-center"
                disabled={frozen}
                onClick={() => show("new")}
              >
                <FolderPlus />
                New folder
              </button>
            </div>
            {s.folders.length > 0 ? (
              <div className="sh-folders">
                {s.folders.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => browse(f.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("text/plain");
                      if (books.some((q) => q.id === id)) void move(id, f.id);
                    }}
                  >
                    <Folder />
                    {f.name}
                    <small className="ml-auto">
                      {books.filter((q) => !q.archived_at && s.locations[q.id] === f.id).length}
                    </small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-white/60">
                Create a folder to group quizzes by subject or event.
              </p>
            )}
          </>
        ) : (
          <button onClick={() => browse("All quizzes")}>← All quizzes</button>
        )}
        <div className="flex justify-between items-center">
          <small>{rows.length + Number(featured)} results</small>
          <Link to="/hosting" className="text-volt">
            Host a game →
          </Link>
        </div>
        {spotlight && <div hidden={!featured}>{spotlight}</div>}
        {!rows.length && !featured && <p>No matching quizzes.</p>}
        <div className={"sh-grid " + (s.list ? "sh-list" : "")}>
          {rows.map((q) => {
            const fav = s.favorites.includes(q.id);
            return (
              <article
                key={q.id}
                draggable={!q.archived_at && !frozen}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", q.id)}
              >
                <img alt="" loading="lazy" src={cover(q.id, q.title, q.arena_category ?? "")} />
                {!q.archived_at && (
                  <button
                    className="sh-star"
                    aria-label={"Favorite " + q.title}
                    aria-pressed={fav}
                    disabled={frozen}
                    onClick={() =>
                      save({
                        favorites: fav
                          ? s.favorites.filter((id) => id !== q.id)
                          : [...s.favorites, q.id],
                      })
                    }
                  >
                    <Star fill={fav ? "currentColor" : "none"} />
                  </button>
                )}
                <div className="sh-meta">
                  {q.archived_at ? (
                    <b>{q.title}</b>
                  ) : (
                    <Link to="/quizzes/$id" params={{ id: q.id }}>
                      {q.title}
                    </Link>
                  )}
                  <small>
                    {q.question_count ?? 0} Qs · {q.time_per_question}s · {q.play_count ?? 0} plays
                  </small>
                </div>
                <div className="sh-actions">
                  {q.archived_at ? (
                    <button
                      disabled={saving}
                      onClick={async () => {
                        if (await update(q, { archived_at: null }))
                          toast.success("Restored to Library");
                      }}
                    >
                      Restore
                    </button>
                  ) : (
                    <>
                      <Link
                        aria-label={"Host " + q.title}
                        className="sh-primary"
                        to="/hosting"
                        search={{ quiz: q.id }}
                      >
                        <Play />
                        <span>Host</span>
                      </Link>
                      <button aria-label={"Manage " + q.title} onClick={() => show(q)}>
                        <Ellipsis />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          if (!open && !saving) show(null);
        }}
      >
        <DialogContent aria-describedby={undefined} className="max-h-[85dvh] overflow-auto">
          <DialogTitle>
            {modal === "new" ? "New folder" : modal === "browse" ? "Browse library" : "Manage quiz"}
          </DialogTitle>
          {modal === "browse" ? (
            <div className="shelf-side">{sidebar}</div>
          ) : modal === "new" ? (
            <form
              className="sh-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get("folder")).trim();
                if (!name || s.folders.some((f) => f.name.toLowerCase() === name.toLowerCase()))
                  return toast.error("Choose a unique folder name");
                if (await save({ folders: [...s.folders, { id: crypto.randomUUID(), name }] }))
                  browse("All quizzes");
              }}
            >
              <input autoFocus placeholder="Folder name" name="folder" required maxLength={50} />
              <button className="sh-primary" disabled={frozen}>
                Create folder
              </button>
            </form>
          ) : (
            modal && (
              <>
                <Link className="text-volt font-bold" to="/quizzes/$id" params={{ id: modal.id }}>
                  Edit slides →
                </Link>
                <form
                  className="sh-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget),
                      title = String(data.get("title")).trim(),
                      to = String(data.get("to") ?? "");
                    if (!title) return toast.error("Enter a title");
                    if (title !== modal.title && !(await update(modal, { title }))) return;
                    if (
                      prefs.data &&
                      to !== (s.locations[modal.id] ?? "") &&
                      !(await move(modal.id, to))
                    )
                      return;
                    show(null);
                  }}
                >
                  <label>
                    Quiz title
                    <input required name="title" defaultValue={modal.title} />
                  </label>
                  <label>
                    Folder
                    <select disabled={frozen} name="to" defaultValue={s.locations[modal.id] ?? ""}>
                      <option value="">No folder</option>
                      {s.folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button disabled={saving} className="sh-primary">
                    Save changes
                  </button>
                </form>
                <button
                  disabled={!!busy || saving}
                  onClick={async () => {
                    await copy(modal.id);
                    show(null);
                  }}
                >
                  Copy quiz
                </button>
                <button
                  className="text-pink-400"
                  disabled={saving}
                  onClick={async () => {
                    await archive(modal.id, modal.title);
                    show(null);
                  }}
                >
                  Archive to Trash
                </button>
              </>
            )
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
