import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConfidencePlayer } from "./ConfidencePlayer";

function render(remainingSec = 9, paused = false, submitting = false) {
  return renderToStaticMarkup(<ConfidencePlayer remainingSec={remainingSec} paused={paused}
    submitting={submitting} confidenceStreak={4} roundNumber={2} totalRounds={10}
    answerLabel="Kampala" onChangeAnswer={()=>{}} onSubmitConfidence={()=>{}} />);
}
test("confidence choices show the selected answer and both stakes",()=>{
  const html=render();
  for (const label of ["Kampala","Not confident","Confident","Right +40","Wrong −40"]) {
    expect(html).toContain(label);
  }
});
test("pause, expiry and lock disable all three actions",()=>{
  for(const html of [render(0),render(5,true),render(5,false,true)]) {
    expect(html.match(/<button[^>]*disabled/g)).toHaveLength(3);
  }
});
