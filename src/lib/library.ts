import { z } from "zod";
export const shelves = z.object({
  folders: z
    .array(z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(50) }))
    .max(500),
  favorites: z.array(z.string().uuid()).max(10000),
  locations: z.record(z.string().uuid(), z.string().uuid()),
  list: z.boolean(),
  sort: z.enum(["recent", "title", "plays"]),
});
export type Shelves = z.infer<typeof shelves>;
export const emptyLibrary: Shelves = {
  folders: [],
  favorites: [],
  locations: {},
  list: false,
  sort: "recent",
};
export type Book = {
  id: string;
  title: string;
  description: string | null;
  question_count?: number;
  time_per_question: number;
  created_at: string;
  archived_at?: string | null;
  arena_publication_status?: string;
  play_count?: number;
  arena_category?: string | null;
};
export function organize(books: Book[], s: Shelves, view: string, query: string) {
  const names = new Map(s.folders.map((f) => [f.id, f.name]));
  const stars = new Set(s.favorites);
  return books
    .filter((q) => {
      if (Boolean(q.archived_at) !== (view === "Trash")) return false;
      if (view === "Favorites" && !stars.has(q.id)) return false;
      if (view === "Drafts" && q.arena_publication_status !== "draft") return false;
      if (
        !["All quizzes", "Trash", "Favorites", "Drafts"].includes(view) &&
        s.locations[q.id] !== view
      )
        return false;
      return [q.title, q.description, q.arena_category, names.get(s.locations[q.id])]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    })
    .sort((a, b) =>
      s.sort === "title"
        ? a.title.localeCompare(b.title)
        : s.sort === "plays"
          ? (b.play_count ?? 0) - (a.play_count ?? 0)
          : b.created_at.localeCompare(a.created_at),
    );
}
