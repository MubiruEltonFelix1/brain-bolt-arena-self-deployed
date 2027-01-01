import { expect, test } from "bun:test";
import { emptyLibrary, organize, shelves, type Book } from "./library";
import { sanitizeReturnPath } from "./return-intent";
const key = "6b9bfa91-347d-4e26-a06a-18008e1c3d24";
const other = "4ce1a310-5b48-4042-bd66-26fc4c2767de";
const quiz: Book = {
  title: "Space",
  id: key,
  created_at: "2026-01-01",
  description: "Planet quiz",
  time_per_question: 20,
  arena_publication_status: "draft",
  play_count: 40,
};
const books = [
  quiz,
  {
    ...quiz,
    id: other,
    title: "Anatomy",
    description: "Human body",
    arena_publication_status: "published",
    created_at: "2026-03-01",
    play_count: 15,
  },
  { ...quiz, id: "hidden", archived_at: "2026-04-01" },
];
const prefs = shelves.parse({
  ...emptyLibrary,
  folders: [{ id: key, name: "Classroom" }],
  locations: { [key]: key },
  favorites: [key],
});
test("library preserves private drafts and isolates archived quizzes", () => {
  for (const view of ["Favorites", "Drafts", key])
    expect(organize(books, prefs, view, "")).toEqual([quiz]);
  expect(organize(books, prefs, "Trash", "")).toEqual([books[2]]);
  expect(organize(books, prefs, "All quizzes", "")).toEqual([books[1], quiz]);
});
test("search by folder and description, sort by play count or title", () => {
  for (const q of [" classroom ", "PLANET"])
    expect(organize(books, prefs, "All quizzes", q)).toEqual([quiz]);
  expect(organize(books, { ...prefs, sort: "plays" }, "All quizzes", "")[0]).toBe(quiz);
  expect(organize(books, { ...prefs, sort: "title" }, "All quizzes", "")[0]).toBe(books[1]);
});
test("empty folder names and invalid IDs fail validation", () => {
  expect(shelves.safeParse({ ...prefs, folders: [{ id: key, name: " " }] }).success).toBe(false);
  expect(shelves.safeParse({ ...prefs, favorites: ["invalid"] }).success).toBe(false);
});
test("hosting and creation return to their exact selected screen", () => {
  for (const path of [
    "/create",
    "/create?blank=true",
    "/hosting?panel=history",
    "/hosting?panel=settings",
    "/hosting?starter=trivia-rounds",
    "/hosting?quiz=" + key,
  ])
    expect(sanitizeReturnPath(path)).toBe(path);
  for (const path of [
    "/hosting?panel=history&url=bad",
    "/hosting?quiz=invalid",
    "/create?blank=true#other",
  ])
    expect(sanitizeReturnPath(path)).toBeNull();
});
