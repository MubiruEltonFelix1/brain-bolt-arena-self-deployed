export type Scene = "arena" | "warmup" | "correct" | "missed" | "review";
export const scenes = {
  arena: ["My Arena", "What should we tackle?", "Get my study plan"],
  warmup: ["Before you play", "Ready for a warm-up?", "Plan a warm-up"],
  correct: ["Correct answer", "Go a little deeper", "Why is this right?"],
  missed: ["Answer review", "Let’s unpack that one", "Explain the answer"],
  review: ["Review deck", "Make this one stick", "Explain the answer"],
} as const;
export function suggestions(scene: Scene, result: "right" | "wrong" | "reply" | "start") {
  if (result === "wrong")
    return [
      ["Break it down", "Explain the last practice answer in simple steps."],
      ["Memory tip", "Give me a short way to remember the right answer."],
    ];
  if (result === "right")
    return [["Go deeper", "Explain a more advanced idea behind the last practice question."]];
  if (result === "reply")
    return [
      ["Simplify", "Explain your last reply more simply."],
      ["Give an example", "Give a concrete example of your last explanation."],
    ];
  if (scene === "warmup")
    return [
      [
        "Key concepts",
        "Give me three ideas to review before playing, without revealing quiz answers.",
      ],
    ];
  if (scene === "arena")
    return [
      ["Where to start?", "Suggest a starting point for this topic based on my study summary."],
    ];
  return [
    ["Memory tip", "Give me a mnemonic for the supplied answer."],
    ["Common traps", "What mistake might someone make on this question and why?"],
  ];
}
