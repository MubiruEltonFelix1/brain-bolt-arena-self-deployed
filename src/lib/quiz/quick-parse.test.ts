import { describe, expect, test } from "bun:test";
import { parseQuickQuestions } from "./quick-parse";

describe("parseQuickQuestions", () => {
  test("parses TSV pasted from spreadsheets with header", () => {
    const tsv = [
      "Question\tOption A\tOption B\tOption C\tOption D\tCorrect\tTime\tPoints",
      "What does CPU stand for?\tCentral Processing Unit\tCore Power Unit\tControl Path\tCompute Unit\tA\t20\t1000",
      "Largest planet?\tMars\tJupiter\tVenus\tEarth\tJupiter\t25\t1500",
    ].join("\n");

    const res = parseQuickQuestions(tsv);
    expect(res.warnings).toEqual([]);
    expect(res.questions).toHaveLength(2);
    expect(res.questions[0]).toMatchObject({
      text: "What does CPU stand for?",
      question_type: "mcq",
      correct_index: 0,
      time_limit_sec: 20,
      point_value: 1000,
    });
    expect(res.questions[1]).toMatchObject({
      text: "Largest planet?",
      question_type: "mcq",
      correct_index: 1,
      time_limit_sec: 25,
      point_value: 1500,
    });
  });

  test("parses 2-column TSV into true/false and text questions", () => {
    const tsv = [
      "The Pacific is the largest ocean.\tTRUE",
      "Capital of Australia?\tCanberra;Canberra ACT",
    ].join("\n");

    const res = parseQuickQuestions(tsv);
    expect(res.warnings).toEqual([]);
    expect(res.questions).toHaveLength(2);
    expect(res.questions[0]).toMatchObject({
      question_type: "true_false",
      correct_index: 0,
    });
    expect(res.questions[1]).toMatchObject({
      question_type: "type",
      accepted_answers: ["Canberra", "Canberra ACT"],
    });
  });

  test("parses plain-text numbered blocks with * or Answer: markers", () => {
    const txt = `
1. What is 2 + 2?
A) 3
*B) 4
C) 5

2. Water freezes at 0 degrees Celsius.
Answer: TRUE

Text: Chemical symbol for Gold? -> Au;gold

Feedback: How was today's quiz?
    `.trim();

    const res = parseQuickQuestions(txt);
    expect(res.warnings).toEqual([]);
    expect(res.questions).toHaveLength(4);
    expect(res.questions[0]).toMatchObject({
      text: "What is 2 + 2?",
      question_type: "mcq",
      options: ["3", "4", "5"],
      correct_index: 1,
    });
    expect(res.questions[1]).toMatchObject({
      text: "Water freezes at 0 degrees Celsius.",
      question_type: "true_false",
      correct_index: 0,
    });
    expect(res.questions[2]).toMatchObject({
      text: "Chemical symbol for Gold?",
      question_type: "type",
      accepted_answers: ["Au", "gold"],
    });
    expect(res.questions[3]).toMatchObject({
      text: "How was today's quiz?",
      question_type: "feedback",
    });
  });

  test("warns and defaults to A when no correct answer is marked in MCQ block", () => {
    const txt = `
What color is the sky?
A) Blue
B) Green
    `.trim();

    const res = parseQuickQuestions(txt);
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].correct_index).toBe(0);
    expect(res.warnings).toHaveLength(1);
  });
});
