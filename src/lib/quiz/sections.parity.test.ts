// Parity tests: TypeScript `buildSessionSnapshot` vs the SQL ordering logic
// used by `create_categorized_session` and
// `prepare_competition_session_internal`.
//
// There is no test database in this environment, so we cannot run the SQL
// directly. Instead, this file replicates the exact SQL ORDER BY and snapshot
// construction in TypeScript and asserts it produces identical results to
// `buildSessionSnapshot`. If the SQL implementation is ever changed, this test
// is the signal that the TypeScript side may need updating too.
//
// SQL being replicated (from create_categorized_session and
// prepare_competition_session_internal):
//
//   SELECT jsonb_agg(q.id ORDER BY
//     COALESCE(s.position, 999999), s.created_at, s.id, q.position, q.id
//   ) INTO v_order
//   FROM public.questions q
//   LEFT JOIN public.quiz_sections s ON q.section_id = s.id
//   WHERE q.quiz_id = p_quiz_id AND q.is_playable;
//
//   -- snapshot sections, ordered by (position, created_at, id):
//   SELECT jsonb_agg(... ORDER BY s.position, s.created_at, s.id)
//   FROM public.quiz_sections s WHERE s.quiz_id = p_quiz_id;
//
import { describe, expect, test } from "bun:test";
import {
  buildSessionSnapshot,
  compareSections,
  normalizeSectionTitle,
  sortSections,
  type QuizSection,
  type SectionableQuestion,
  type SessionSnapshot,
} from "./sections";

function section(
  id: string,
  title: string,
  position: number,
  createdAt = "2026-01-01T00:00:00.000Z",
): QuizSection {
  return { id, quiz_id: "quiz-1", title, position, created_at: createdAt };
}

function q(
  id: string,
  position: number,
  overrides: Partial<SectionableQuestion> = {},
): SectionableQuestion {
  return {
    id,
    position,
    question_type: "mcq",
    is_playable: true,
    section_id: null,
    ...overrides,
  };
}

/**
 * Replicates the SQL ORDER BY from create_categorized_session and
 * prepare_competition_session_internal:
 *
 *   ORDER BY COALESCE(s.position, 999999), s.created_at, s.id, q.position, q.id
 *
 * PostgreSQL sorts NULLs LAST by default in ASC order, so ungrouped questions
 * (s.* IS NULL) sort after all sectioned questions. Within the same bucket,
 * questions order by (position, id).
 */
function sqlOrderQuestions(
  sections: readonly QuizSection[],
  questions: readonly SectionableQuestion[],
): string[] {
  const sectionMap = new Map(sections.map((s) => [s.id, s] as const));
  // NULLs sort last in PostgreSQL ASC, so use a value that sorts after any
  // real created_at and id.
  const maxCreatedAt = "9999-12-31T23:59:59.999999+00";
  const maxId = "\uffff";

  return [...questions]
    .sort((a, b) => {
      const sa = a.section_id ? sectionMap.get(a.section_id) : undefined;
      const sb = b.section_id ? sectionMap.get(b.section_id) : undefined;

      // COALESCE(s.position, 999999)
      const pa = sa ? sa.position : 999999;
      const pb = sb ? sb.position : 999999;
      if (pa !== pb) return pa - pb;

      // s.created_at (NULLs last)
      const ca = sa ? sa.created_at : maxCreatedAt;
      const cb = sb ? sb.created_at : maxCreatedAt;
      if (ca !== cb) return ca < cb ? -1 : 1;

      // s.id (NULLs last)
      const ia = sa ? sa.id : maxId;
      const ib = sb ? sb.id : maxId;
      if (ia !== ib) return ia < ib ? -1 : 1;

      // q.position, q.id
      if (a.position !== b.position) return a.position - b.position;
      return a.id.localeCompare(b.id);
    })
    .map((q) => q.id);
}

/**
 * Replicates the SQL snapshot construction:
 *
 *   SELECT jsonb_agg(
 *     jsonb_build_object('id', s.id, 'title', s.title, 'position', s.position,
 *       'question_ids', coalesce(sq.q_ids, '[]'::jsonb))
 *     ORDER BY s.position, s.created_at, s.id
 *   )
 *   FROM public.quiz_sections s
 *   LEFT JOIN LATERAL (
 *     SELECT jsonb_agg(q.id ORDER BY q.position, q.id) AS q_ids
 *     FROM public.questions q WHERE q.section_id = s.id AND q.is_playable
 *   ) sq ON true
 *   WHERE s.quiz_id = p_quiz_id
 */
function sqlSnapshot(
  flow: "categorized",
  sections: readonly QuizSection[],
  questions: readonly SectionableQuestion[],
): SessionSnapshot | null {
  const ordered = sortSections(sections);
  const sectionEntries = ordered.map((s) => {
    const questionIds = questions
      .filter((q) => q.section_id === s.id)
      .sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return a.id.localeCompare(b.id);
      })
      .map((q) => q.id);
    return {
      id: s.id,
      title: normalizeSectionTitle(s.title),
      position: s.position,
      question_ids: questionIds,
    };
  });

  return {
    presentation_mode: "categorized",
    sections: sectionEntries,
  };
}

describe("SQL/TypeScript ordering parity", () => {
  test("sections with distinct positions match SQL", () => {
    const sections = [section("s2", "Sports", 1), section("s1", "History", 0)];
    const questions = [
      q("q1", 0, { section_id: "s1" }),
      q("q2", 1, { section_id: "s1" }),
      q("q3", 2, { section_id: "s2" }),
      q("q4", 3, { section_id: "s2" }),
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);
    const sqlSnap = sqlSnapshot("categorized", sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.snapshot).toEqual(sqlSnap);
  });

  test("sections with equal positions tie-break by created_at then id", () => {
    const sections = [
      section("z", "Z", 0, "2026-02-01T00:00:00.000Z"),
      section("a", "A", 0, "2026-01-01T00:00:00.000Z"),
      section("b", "B", 0, "2026-01-15T00:00:00.000Z"),
    ];
    const questions = [
      q("qa", 0, { section_id: "a" }),
      q("qb", 0, { section_id: "b" }),
      q("qz", 0, { section_id: "z" }),
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);
    const sqlSnap = sqlSnapshot("categorized", sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.snapshot).toEqual(sqlSnap);
    // Section order: a (earliest created_at), b, z (latest created_at)
    expect(ts.snapshot?.sections.map((s) => s.id)).toEqual(["a", "b", "z"]);
  });

  test("questions with equal positions order by id", () => {
    const sections = [section("s1", "Section", 0)];
    const questions = [
      q("q2", 0, { section_id: "s1" }),
      q("q1", 0, { section_id: "s1" }),
      q("q3", 0, { section_id: "s1" }),
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.questionOrder).toEqual(["q1", "q2", "q3"]);
  });

  test("empty sections appear in snapshot with no questions", () => {
    const sections = [section("s1", "Has Questions", 0), section("s2", "Empty", 1)];
    const questions = [q("q1", 0, { section_id: "s1" })];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlSnap = sqlSnapshot("categorized", sections, questions);

    expect(ts.snapshot).toEqual(sqlSnap);
    expect(ts.snapshot?.sections).toHaveLength(2);
    expect(ts.snapshot?.sections[1].question_ids).toEqual([]);
  });

  test("ungrouped feedback questions sort after all sections (SQL NULLs last)", () => {
    const sections = [section("s1", "Section", 0)];
    const questions = [
      q("q1", 0, { section_id: "s1" }),
      q("fb", 1, { section_id: null, question_type: "feedback" }),
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.questionOrder).toEqual(["q1", "fb"]);
  });

  test("unassigned scored questions sort after all sections", () => {
    const sections = [section("s1", "Section", 0)];
    const questions = [
      q("q1", 0, { section_id: "s1" }),
      q("q2", 1, { section_id: null }), // dangling/unassigned scored question
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.questionOrder).toEqual(["q1", "q2"]);
  });

  test("reordered sections produce matching order", () => {
    const sections = [
      section("s2", "Second", 1),
      section("s1", "First", 0),
      section("s3", "Third", 2),
    ];
    const questions = [
      q("q3", 0, { section_id: "s3" }),
      q("q1", 1, { section_id: "s1" }),
      q("q2", 2, { section_id: "s2" }),
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);
    const sqlSnap = sqlSnapshot("categorized", sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.snapshot).toEqual(sqlSnap);
    expect(ts.questionOrder).toEqual(["q1", "q2", "q3"]);
  });

  test("deleted section (dangling reference) sorts question after all sections", () => {
    const sections = [section("s1", "Section", 0)];
    const questions = [
      q("q1", 0, { section_id: "s1" }),
      q("q2", 1, { section_id: "deleted-section" }), // section no longer exists
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.questionOrder).toEqual(["q1", "q2"]);
  });

  test("multiple questions in same section ordered by position then id", () => {
    const sections = [section("s1", "Section", 0)];
    const questions = [
      q("q-c", 2, { section_id: "s1" }),
      q("q-a", 0, { section_id: "s1" }),
      q("q-b", 1, { section_id: "s1" }),
    ];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlOrder = sqlOrderQuestions(sections, questions);

    expect(ts.questionOrder).toEqual(sqlOrder);
    expect(ts.questionOrder).toEqual(["q-a", "q-b", "q-c"]);
  });

  test("flat flow produces null snapshot and position-ordered order", () => {
    const sections = [section("s1", "Section", 0)];
    const questions = [q("q2", 1), q("q1", 0)];

    const ts = buildSessionSnapshot("flat", sections, questions);
    expect(ts.snapshot).toBeNull();
    expect(ts.questionOrder).toEqual(["q1", "q2"]);
  });
});

describe("snapshot entry shape", () => {
  test("each section entry has id, title, position, question_ids", () => {
    const sections = [section("s1", "History", 0)];
    const questions = [q("q1", 0, { section_id: "s1" })];

    const result = buildSessionSnapshot("categorized", sections, questions);
    const entry = result.snapshot?.sections[0];

    expect(entry).toEqual({
      id: "s1",
      title: "History",
      position: 0,
      question_ids: ["q1"],
    });
  });

  test("section titles are normalized (trimmed, collapsed whitespace)", () => {
    const sections = [section("s1", "  Round   1  ", 0)];
    const questions = [q("q1", 0, { section_id: "s1" })];

    const ts = buildSessionSnapshot("categorized", sections, questions);
    const sqlSnap = sqlSnapshot("categorized", sections, questions);

    expect(ts.snapshot).toEqual(sqlSnap);
    expect(ts.snapshot?.sections[0].title).toBe("Round 1");
  });
});
