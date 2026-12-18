export type QuickParsedQuestion = {
  text: string;
  question_type: "mcq" | "true_false" | "type" | "feedback";
  options: string[];
  correct_index: number;
  point_value: number;
  time_limit_sec: number | null;
  accepted_answers: string[] | null;
};

export type QuickParseResult = {
  questions: QuickParsedQuestion[];
  warnings: string[];
};

const LETTER_INDEX: Record<string, number> = {
  a: 0,
  b: 1,
  c: 2,
  d: 3,
  e: 4,
  f: 5,
};

function resolveOptionIndex(raw: string, options: string[]): number {
  const v = raw.trim();
  if (!v) return -1;
  const letter = v.toLowerCase();
  if (letter in LETTER_INDEX && LETTER_INDEX[letter] < options.length) {
    return LETTER_INDEX[letter];
  }
  if (/^\d+$/.test(v)) {
    const n = parseInt(v, 10);
    if (n >= 1 && n <= options.length) return n - 1;
    if (n === 0 && options.length > 0) return 0;
  }
  const lower = v.toLowerCase();
  return options.findIndex((o) => o.trim().toLowerCase() === lower);
}

function parseTrueFalseToken(raw: string): number {
  const v = raw.trim().toLowerCase();
  if (["true", "t", "yes", "y", "1", "a"].includes(v)) return 0;
  if (["false", "f", "no", "n", "0", "b"].includes(v)) return 1;
  return -1;
}

function parseTsvLines(lines: string[]): QuickParseResult {
  const questions: QuickParsedQuestion[] = [];
  const warnings: string[] = [];

  const firstCells = lines[0].split("\t").map((c) => c.trim().toLowerCase());
  const hasHeader =
    firstCells.some((c) => /^(question|prompt|q)$/.test(c)) &&
    (firstCells.some((c) => /^(correct|correct_answer|answer)$/.test(c)) ||
      firstCells.some((c) => /^opt(ion)?[_ ]?[a1]$/.test(c)));

  const startIdx = hasHeader ? 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cells = lines[i].split("\t").map((c) => c.trim());
    const rowNo = i + 1;
    if (cells.length < 2 || !cells[0]) {
      warnings.push(`Line ${rowNo}: skipped (expected Question + Answer/Options separated by tabs).`);
      continue;
    }

    // 2-column shorthand: Question \t TRUE|FALSE (or accepted;answers)
    if (cells.length === 2) {
      const tf = parseTrueFalseToken(cells[1]);
      if (tf >= 0) {
        questions.push({
          text: cells[0],
          question_type: "true_false",
          options: ["TRUE", "FALSE"],
          correct_index: tf,
          point_value: 1000,
          time_limit_sec: null,
          accepted_answers: null,
        });
      } else {
        const accepted = cells[1]
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean);
        questions.push({
          text: cells[0],
          question_type: "type",
          options: [],
          correct_index: -1,
          point_value: 1000,
          time_limit_sec: null,
          accepted_answers: accepted.length ? accepted : [cells[1]],
        });
      }
      continue;
    }

    // Positional MCQ row: Question \t Opt1 \t Opt2 [...Opt6] \t Correct [\t Time] [\t Points]
    let tail = cells.length - 1;
    let pointValue = 1000;
    let timeLimit: number | null = null;

    if (cells.length >= 6 && /^\d+$/.test(cells[tail]) && /^\d+$/.test(cells[tail - 1])) {
      const p = parseInt(cells[tail], 10);
      const t = parseInt(cells[tail - 1], 10);
      if (t >= 5 && t <= 300) {
        timeLimit = t;
        pointValue = Math.max(0, Math.min(100000, p));
        tail -= 2;
      }
    }

    const correctRaw = cells[tail];
    const opts = cells.slice(1, tail).filter(Boolean).slice(0, 6);
    if (opts.length < 2) {
      warnings.push(`Line ${rowNo}: needs at least 2 options before the correct answer.`);
      continue;
    }
    const ci = resolveOptionIndex(correctRaw, opts);
    if (ci < 0) {
      warnings.push(`Line ${rowNo}: couldn't match "${correctRaw}" to an option (defaulted to A).`);
    }
    questions.push({
      text: cells[0],
      question_type: "mcq",
      options: opts,
      correct_index: ci >= 0 ? ci : 0,
      point_value: pointValue,
      time_limit_sec: timeLimit,
      accepted_answers: null,
    });
  }

  return { questions, warnings };
}

function splitPlainBlocks(raw: string): string[][] {
  const lines = raw.split(/\r?\n/);
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }
    // Start a new block on numbered questions like "2. ..." or "Q2: ..." if current already has options/answer
    const looksLikeNewQuestion = /^(?:Q?\d+[.):]|TF:|TEXT:|FEEDBACK:)/i.test(line);
    if (looksLikeNewQuestion && current.length > 1) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) blocks.push(current);
  return blocks;
}

function stripQuestionPrefix(line: string): string {
  return line.replace(/^(?:Q?\d+[.):]\s*)/i, "").trim();
}

export function parseQuickQuestions(rawText: string): QuickParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) return { questions: [], warnings: [] };

  const nonEmptyLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  // Detect tab-separated spreadsheet paste
  const tsvLineCount = nonEmptyLines.filter((l) => l.includes("\t")).length;
  if (tsvLineCount > 0 && tsvLineCount >= Math.ceil(nonEmptyLines.length / 2)) {
    return parseTsvLines(nonEmptyLines);
  }

  const blocks = splitPlainBlocks(trimmed);
  const questions: QuickParsedQuestion[] = [];
  const warnings: string[] = [];

  blocks.forEach((block, bi) => {
    const blockNo = bi + 1;
    const first = block[0];

    // Single-line prefixes: "TF: Sky is blue -> TRUE", "Text: Capital? -> Canberra;Canberra ACT", "Feedback: Thoughts?"
    const tfInline = first.match(/^TF:\s*(.+?)\s*(?:->|=>|\|)\s*(.+)$/i);
    if (block.length === 1 && tfInline) {
      const ci = parseTrueFalseToken(tfInline[2]);
      if (ci < 0) {
        warnings.push(`Question ${blockNo}: TF answer "${tfInline[2]}" must be TRUE or FALSE.`);
        return;
      }
      questions.push({
        text: tfInline[1].trim(),
        question_type: "true_false",
        options: ["TRUE", "FALSE"],
        correct_index: ci,
        point_value: 1000,
        time_limit_sec: null,
        accepted_answers: null,
      });
      return;
    }

    const textInline = first.match(/^TEXT:\s*(.+?)\s*(?:->|=>|\|)\s*(.+)$/i);
    if (block.length === 1 && textInline) {
      const accepted = textInline[2]
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      if (accepted.length === 0) {
        warnings.push(`Question ${blockNo}: TEXT question needs at least one accepted answer.`);
        return;
      }
      questions.push({
        text: textInline[1].trim(),
        question_type: "type",
        options: [],
        correct_index: -1,
        point_value: 1000,
        time_limit_sec: null,
        accepted_answers: accepted,
      });
      return;
    }

    const feedbackInline = first.match(/^FEEDBACK:\s*(.+)$/i);
    if (block.length === 1 && feedbackInline) {
      questions.push({
        text: feedbackInline[1].trim(),
        question_type: "feedback",
        options: [""],
        correct_index: -1,
        point_value: 0,
        time_limit_sec: null,
        accepted_answers: null,
      });
      return;
    }

    const prompt = stripQuestionPrefix(first);
    if (!prompt) {
      warnings.push(`Question ${blockNo}: missing prompt.`);
      return;
    }

    const optionLines: string[] = [];
    let markedCorrect = -1;
    let explicitAnswer = "";

    for (let i = 1; i < block.length; i++) {
      const line = block[i];
      const ansMatch = line.match(/^(?:answer|correct|ans)\s*[:=-]\s*(.+)$/i);
      if (ansMatch) {
        explicitAnswer = ansMatch[1].trim();
        continue;
      }

      // Option line: "A) text", "*B. text", "- [x] text", "1) text", or plain bullet "- text"
      let optText = line;
      let isStarred = false;

      if (/^\*/.test(optText)) {
        isStarred = true;
        optText = optText.replace(/^\*+\s*/, "");
      }
      if (/^[-•]\s*\[x\]/i.test(optText)) {
        isStarred = true;
        optText = optText.replace(/^[-•]\s*\[x\]\s*/i, "");
      } else {
        optText = optText.replace(/^[-•]\s*\[\s\]\s*/, "").replace(/^[-•]\s+/, "");
      }

      optText = optText.replace(/^(?:[A-Fa-f]|[1-6])[.):]\s+/, "").trim();
      if (/^\*/.test(optText)) {
        isStarred = true;
        optText = optText.replace(/^\*+\s*/, "");
      }
      if (/\*+$/.test(optText) || /\(correct\)$/i.test(optText)) {
        isStarred = true;
        optText = optText
          .replace(/\*+$/, "")
          .replace(/\(correct\)$/i, "")
          .trim();
      }

      if (optText) {
        if (isStarred && markedCorrect < 0) markedCorrect = optionLines.length;
        optionLines.push(optText);
      }
    }

    // 2-line block with Answer: TRUE/FALSE or Answer: short text
    if (optionLines.length === 0 && explicitAnswer) {
      const tf = parseTrueFalseToken(explicitAnswer);
      if (tf >= 0) {
        questions.push({
          text: prompt,
          question_type: "true_false",
          options: ["TRUE", "FALSE"],
          correct_index: tf,
          point_value: 1000,
          time_limit_sec: null,
          accepted_answers: null,
        });
        return;
      }
      const accepted = explicitAnswer
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      questions.push({
        text: prompt,
        question_type: "type",
        options: [],
        correct_index: -1,
        point_value: 1000,
        time_limit_sec: null,
        accepted_answers: accepted,
      });
      return;
    }

    if (optionLines.length < 2) {
      warnings.push(
        `Question ${blockNo} ("${prompt.slice(0, 32)}"): needs at least 2 options or "Answer: ..."`,
      );
      return;
    }

    const capped = optionLines.slice(0, 6);
    let correctIdx = markedCorrect;
    if (correctIdx < 0 && explicitAnswer) {
      correctIdx = resolveOptionIndex(explicitAnswer, capped);
    }
    if (correctIdx < 0) {
      warnings.push(
        `Question ${blockNo} ("${prompt.slice(0, 32)}"): no correct option marked (defaulted to A). Mark with * or "Answer: B".`,
      );
      correctIdx = 0;
    }

    questions.push({
      text: prompt,
      question_type: "mcq",
      options: capped,
      correct_index: correctIdx,
      point_value: 1000,
      time_limit_sec: null,
      accepted_answers: null,
    });
  });

  return { questions, warnings };
}
