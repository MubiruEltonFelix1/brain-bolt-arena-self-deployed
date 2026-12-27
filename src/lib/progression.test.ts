import { computeStats, placementLabel } from "./player-stats";
import { expect, test } from "bun:test";
import { playerProgress, runXP } from "./progression";

const solo = { id: "one", quiz_id: "quiz", accuracy_percentage: 100, final_rank: 0, total_participants: 0 };
test("progress starts at one and never awards solo medals", () => {
  expect(playerProgress([])).toMatchObject({ level: 1, xp: 0, progress: 0 });
  expect(playerProgress([solo, solo])).toMatchObject({ xp: 100, medals: [0,0,0] });
  expect(playerProgress([{...solo, final_rank:1,total_participants:1}]).medals).toEqual([0,0,0]);
});
test("one-player hosted runs do not inflate wins or podiums", () => {
  const practice = { ...solo, session_id: "practice", final_rank: 1, total_participants: 1,
    completed_at: "2026-12-28", quiz_title: "Chess", final_score: 1000 };
  expect(computeStats([practice], {answered: 1, correct: 1})).toMatchObject({won:0,podiums:0,played:1});
  expect(placementLabel(practice)).toBe("Solo");
});
test("multiplayer places and level boundaries", () => {
  const win = { ...solo, final_rank: 1, total_participants: 4 };
  expect(playerProgress([win, {...win, id:"two"}])).toMatchObject({
    xp:250,level:2,progress:0,medals:[2,0,0],quizzes:1,
  });
  expect(runXP(99.99,2)).toBe(105);
  expect(runXP(0,3)).toBe(60);
  expect(runXP(90,4)).toBe(95);
});
test("long histories keep earlier achievements", () => {
  const runs = Array.from({length:201},(_,i)=>({...solo,id:String(i),quiz_id:String(i%5)}));
  const p = playerProgress(runs);
  expect(p.xp).toBe(20100);
  expect(p.badges.filter(b=>b.value>=b.target)).toHaveLength(5);
  expect(p.title).toBe("Mastermind");
});
