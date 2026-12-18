import type { QuestionFlow } from "./sections";

export type StarterQuestionSeed = {
  text: string;
  question_type: "mcq" | "true_false" | "number" | "type" | "ordering" | "feedback";
  options: string[];
  correct_index: number;
  point_value: number;
  time_limit_sec?: number | null;
  double_points?: boolean;
  correct_number?: number | null;
  number_min?: number | null;
  number_max?: number | null;
  number_tolerance?: number | null;
  accepted_answers?: string[] | null;
  section_index?: number;
};

export type StarterTemplate = {
  id: string;
  name: string;
  tag: string;
  durationLabel: string;
  description: string;
  timePerQuestion: number;
  questionFlow: QuestionFlow;
  sections?: string[];
  questions: StarterQuestionSeed[];
};

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [
  {
    id: "icebreaker",
    name: "5-Min Icebreaker",
    tag: "5 Qs · Mixed",
    durationLabel: "~3 min",
    description: "Fast warm-up mixing True/False, Closest Number, Ordering, MCQ, and an open poll.",
    timePerQuestion: 15,
    questionFlow: "flat",
    questions: [
      {
        text: "Bananas are berries, while strawberries technically are not.",
        question_type: "true_false",
        options: ["TRUE", "FALSE"],
        correct_index: 0,
        point_value: 1000,
      },
      {
        text: "Which planet has the most confirmed moons in our solar system?",
        question_type: "mcq",
        options: ["Jupiter", "Saturn", "Uranus", "Neptune"],
        correct_index: 1,
        point_value: 1000,
      },
      {
        text: "Roughly how many bones are in the adult human body?",
        question_type: "number",
        options: ["general"],
        correct_index: -1,
        point_value: 1000,
        correct_number: 206,
        number_min: 100,
        number_max: 350,
        number_tolerance: 25,
      },
      {
        text: "Order these inventions from oldest to newest:",
        question_type: "ordering",
        options: ["Printing Press", "Steam Engine", "Telephone", "World Wide Web"],
        correct_index: -1,
        point_value: 1500,
        time_limit_sec: 25,
      },
      {
        text: "What's one topic you want to explore next?",
        question_type: "feedback",
        options: ["Type your answer..."],
        correct_index: -1,
        point_value: 0,
        time_limit_sec: 25,
      },
    ],
  },
  {
    id: "knowledge-check",
    name: "Workshop / Lecture Check",
    tag: "4 Qs · Assessment",
    durationLabel: "~4 min",
    description: "Ready-made template for classrooms or team training. Replace the prompts with your own.",
    timePerQuestion: 20,
    questionFlow: "flat",
    questions: [
      {
        text: "Core concept check: Which statement best summarizes today's key takeaway?",
        question_type: "mcq",
        options: [
          "Option A — Replace with correct takeaway",
          "Option B — Common misconception",
          "Option C — Partial truth",
          "Option D — Distractor",
        ],
        correct_index: 0,
        point_value: 1000,
      },
      {
        text: "True or False: You can skip the review step before shipping.",
        question_type: "true_false",
        options: ["TRUE", "FALSE"],
        correct_index: 1,
        point_value: 1000,
      },
      {
        text: "Type the exact key term covered in the second half of the session:",
        question_type: "type",
        options: [],
        correct_index: -1,
        point_value: 1000,
        accepted_answers: ["keyword", "key term"],
      },
      {
        text: "Any lingering questions before we wrap up?",
        question_type: "feedback",
        options: ["Share a question or takeaway..."],
        correct_index: -1,
        point_value: 0,
        time_limit_sec: 30,
      },
    ],
  },
  {
    id: "trivia-rounds",
    name: "Categorized Trivia Night",
    tag: "6 Qs · 2 Rounds",
    durationLabel: "~5 min",
    description: "Pre-structured with two themed sections and a double-points finale.",
    timePerQuestion: 20,
    questionFlow: "categorized",
    sections: ["Round 1 · General", "Round 2 · Double Stakes"],
    questions: [
      {
        text: "What does HTTP stand for?",
        question_type: "mcq",
        options: [
          "HyperText Transfer Protocol",
          "High Transmission Text Process",
          "Hyperlink Terminal Transport Path",
          "Host Transfer Text Protocol",
        ],
        correct_index: 0,
        point_value: 1000,
        section_index: 0,
      },
      {
        text: "Mount Kilimanjaro is located in Tanzania.",
        question_type: "true_false",
        options: ["TRUE", "FALSE"],
        correct_index: 0,
        point_value: 1000,
        section_index: 0,
      },
      {
        text: "Which element has the chemical symbol 'Au'?",
        question_type: "type",
        options: [],
        correct_index: -1,
        point_value: 1000,
        accepted_answers: ["gold"],
        section_index: 0,
      },
      {
        text: "In what year did the first human land on the Moon?",
        question_type: "number",
        options: ["year"],
        correct_index: -1,
        point_value: 1000,
        correct_number: 1969,
        number_min: 1950,
        number_max: 1990,
        number_tolerance: 3,
        section_index: 1,
      },
      {
        text: "Order these oceans from largest to smallest by area:",
        question_type: "ordering",
        options: ["Pacific", "Atlantic", "Indian", "Arctic"],
        correct_index: -1,
        point_value: 1500,
        time_limit_sec: 25,
        section_index: 1,
      },
      {
        text: "Double Points Finale: Which city hosted the 2016 Summer Olympics?",
        question_type: "mcq",
        options: ["Tokyo", "Rio de Janeiro", "London", "Beijing"],
        correct_index: 1,
        point_value: 1000,
        double_points: true,
        section_index: 1,
      },
    ],
  },
  {
    id: "speed-blitz",
    name: "Numbers & Sequence Blitz",
    tag: "4 Qs · Fast",
    durationLabel: "~3 min",
    description: "No multiple choice — purely estimation sliders and fast ordering challenges.",
    timePerQuestion: 20,
    questionFlow: "flat",
    questions: [
      {
        text: "How many minutes are in a full week?",
        question_type: "number",
        options: ["general"],
        correct_index: -1,
        point_value: 1000,
        correct_number: 10080,
        number_min: 5000,
        number_max: 15000,
        number_tolerance: 500,
      },
      {
        text: "Order these units of data from smallest to largest:",
        question_type: "ordering",
        options: ["Kilobyte", "Megabyte", "Gigabyte", "Terabyte"],
        correct_index: -1,
        point_value: 1200,
      },
      {
        text: "What percentage of Earth's surface is covered by water?",
        question_type: "number",
        options: ["percentage"],
        correct_index: -1,
        point_value: 1000,
        correct_number: 71,
        number_min: 0,
        number_max: 100,
        number_tolerance: 5,
      },
      {
        text: "Order these planets from closest to the Sun to farthest:",
        question_type: "ordering",
        options: ["Mercury", "Venus", "Earth", "Mars"],
        correct_index: -1,
        point_value: 1200,
        double_points: true,
      },
    ],
  },
];

export function starterQuestionToInsertRow(
  quizId: string,
  position: number,
  seed: StarterQuestionSeed,
  sectionId: string | null = null,
) {
  return {
    quiz_id: quizId,
    text: seed.text,
    options: seed.options,
    correct_index: seed.correct_index,
    position,
    time_limit_sec: seed.time_limit_sec ?? null,
    point_value: seed.point_value,
    question_type: seed.question_type,
    image_url: null,
    double_points: seed.double_points ?? false,
    is_playable: true,
    max_distance_km: 5000,
    correct_number: seed.correct_number ?? null,
    number_min: seed.number_min ?? null,
    number_max: seed.number_max ?? null,
    number_tolerance: seed.number_tolerance ?? null,
    accepted_answers: seed.accepted_answers ?? null,
    section_id: sectionId,
  };
}
