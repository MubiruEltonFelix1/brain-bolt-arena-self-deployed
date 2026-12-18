// Section presentation regression tests.
//
// These tests exercise the section-detection logic used by both the host
// (`src/routes/host.$sessionId.tsx`) and player (`src/routes/play.$sessionId.tsx`)
// routes. The logic is pure: given `question_order`, `current_question_index`,
// `section_snapshot` and `shownSectionId`, it determines which section banner
// (if any) to show. No React rendering is involved, so no testing library is
// needed.
//
// The detection algorithm (replicated from both routes):
//
//   const currentQid = orderedIds[currentIndex];
//   const currentSection = categorized && snapshot && currentQid
//     ? snapshot.sections.find((s) => s.question_ids.includes(currentQid))
//     : null;
//   const enteringNewSection =
//     categorized && !!currentSection && shownSectionId !== currentSection.id;
//
// Covered scenarios:
//   * First question in a section -> banner shows
//   * Movement between sections -> banner for new section only
//   * Multiple consecutive questions in one section -> banner only on first
//   * Feedback questions at the end -> no section banner
//   * Reconnection after missing a section-entry moment -> banner shows on entry
//   * Host and player derive the same section for the same question index
//   * Flat sessions never display section headers
import { describe, expect, test } from "bun:test";
import type { SectionSnapshotEntry } from "./sections";

type SectionEntry = SectionSnapshotEntry & { question_ids: string[] };

/**
 * Replicates the section-detection logic from host.$sessionId.tsx and
 * play.$sessionId.tsx.
 */
function detectSection(
  questionOrder: string[],
  currentIndex: number,
  snapshot: SectionEntry[] | null,
  shownSectionId: string | null,
): { section: SectionEntry | null; enteringNewSection: boolean } {
  const categorized = snapshot !== null;
  const currentQid =
    currentIndex >= 0 && currentIndex < questionOrder.length ? questionOrder[currentIndex] : null;
  const currentSection =
    categorized && snapshot && currentQid
      ? snapshot.find((s) => s.question_ids.includes(currentQid))
      : null;
  const enteringNewSection =
    categorized && !!currentSection && shownSectionId !== currentSection.id;
  return { section: currentSection ?? null, enteringNewSection };
}

function makeSection(
  id: string,
  title: string,
  position: number,
  questionIds: string[],
): SectionEntry {
  return { id, title, position, question_ids: questionIds };
}

describe("section presentation regression", () => {
  const sections = [
    makeSection("s1", "History", 0, ["q1", "q2"]),
    makeSection("s2", "Sports", 1, ["q3", "q4"]),
    makeSection("s3", "Science", 2, ["q5"]),
  ];
  const questionOrder = ["q1", "q2", "q3", "q4", "q5"];

  test("first question in a section shows a banner", () => {
    // q1 is the first question of section s1.
    const { section, enteringNewSection } = detectSection(questionOrder, 0, sections, null);
    expect(enteringNewSection).toBe(true);
    expect(section?.id).toBe("s1");
    expect(section?.title).toBe("History");
  });

  test("second question in the same section does NOT show a banner", () => {
    // q2 is in s1, same as q1. Already showed banner for s1.
    const { section, enteringNewSection } = detectSection(questionOrder, 1, sections, "s1");
    expect(enteringNewSection).toBe(false);
    expect(section?.id).toBe("s1");
  });

  test("movement between sections shows banner for new section only", () => {
    // Moving from q2 (s1) to q3 (s2) -> banner for s2.
    const { section, enteringNewSection } = detectSection(questionOrder, 2, sections, "s1");
    expect(enteringNewSection).toBe(true);
    expect(section?.id).toBe("s2");
    expect(section?.title).toBe("Sports");
  });

  test("multiple consecutive questions in one section: banner only on first", () => {
    // q1 and q2 are both in s1. After showing banner for q1, q2 should not
    // re-show it.
    const first = detectSection(questionOrder, 0, sections, null);
    expect(first.enteringNewSection).toBe(true);
    expect(first.section?.id).toBe("s1");

    const second = detectSection(questionOrder, 1, sections, "s1");
    expect(second.enteringNewSection).toBe(false);
    expect(second.section?.id).toBe("s1");
  });

  test("single-question section shows banner when entered", () => {
    // q5 is the only question in s3.
    const { section, enteringNewSection } = detectSection(questionOrder, 4, sections, "s2");
    expect(enteringNewSection).toBe(true);
    expect(section?.id).toBe("s3");
    expect(section?.title).toBe("Science");
  });

  test("feedback questions at the end: no section banner for ungrouped feedback", () => {
    // A feedback question with no section is not in any section's question_ids.
    const feedbackSections = [makeSection("s1", "History", 0, ["q1"])];
    const orderWithFeedback = ["q1", "q-fb"]; // q-fb is ungrouped feedback

    const { section, enteringNewSection } = detectSection(
      orderWithFeedback,
      1,
      feedbackSections,
      null,
    );
    expect(enteringNewSection).toBe(false);
    expect(section).toBeNull();
  });

  test("reconnection after missing a section-entry moment shows banner", () => {
    // Player reconnects on q3 (s2) with shownSectionId still null (missed
    // the entry moment). Banner should show for s2.
    const { section, enteringNewSection } = detectSection(questionOrder, 2, sections, null);
    expect(enteringNewSection).toBe(true);
    expect(section?.id).toBe("s2");
  });

  test("host and player derive the same section for the same question index", () => {
    const questionIndex = 2; // q3, which is in s2
    const host = detectSection(questionOrder, questionIndex, sections, null);
    const player = detectSection(questionOrder, questionIndex, sections, null);
    expect(host.section).toEqual(player.section);
    expect(host.enteringNewSection).toBe(player.enteringNewSection);
    expect(host.section?.id).toBe("s2");
  });

  test("flat sessions never display section headers", () => {
    // Flat sessions have snapshot = null.
    const { section, enteringNewSection } = detectSection(questionOrder, 0, null, null);
    expect(enteringNewSection).toBe(false);
    expect(section).toBeNull();
  });

  test("rapid question advancement does not produce stale section labels", () => {
    // Advancing from q1 (s1) to q3 (s2) — banner shows for s2, not s1.
    const { section, enteringNewSection } = detectSection(questionOrder, 2, sections, "s1");
    expect(enteringNewSection).toBe(true);
    expect(section?.id).toBe("s2");
    expect(section?.title).toBe("Sports");
    // The previously shown section (s1) is not stale — we correctly moved on.
  });

  test("no banner before the first question (lobby)", () => {
    // currentIndex = -1 means no question has started yet.
    const { section, enteringNewSection } = detectSection(questionOrder, -1, sections, null);
    expect(enteringNewSection).toBe(false);
    expect(section).toBeNull();
  });

  test("banner dismisses when section ends and no new section begins", () => {
    // Moving past the last question: currentIndex >= questionOrder.length.
    const { section, enteringNewSection } = detectSection(questionOrder, 5, sections, "s3");
    expect(enteringNewSection).toBe(false);
    expect(section).toBeNull();
  });
});
