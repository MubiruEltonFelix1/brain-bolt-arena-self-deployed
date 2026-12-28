export function SlideRail({
  questions,
  activeId,
  selecting,
  listMode,
  setListMode,
  jumpToQuestion,
  addQuestion,
  atLimit,
}: {
  questions: {
    id: string;
    text: string;
    is_playable?: boolean | null;
    label: string;
    options: unknown[];
  }[];
  activeId?: string;
  selecting?: boolean;
  listMode: boolean;
  setListMode: (v: boolean) => void;
  jumpToQuestion: (id: string) => void;
  addQuestion: () => void;
  atLimit?: boolean;
}) {
  return (
    <aside className="min-w-0 lg:sticky lg:top-20 space-y-3">
      <div className="flex items-center justify-between text-sm">
        <strong>Questions · {questions.length}</strong>
        {!selecting && (
          <button className="text-volt" onClick={() => setListMode(!listMode)}>
            {listMode ? "Focus" : "Show all"}
          </button>
        )}
      </div>
      <nav
        aria-label="Questions"
        className="flex lg:flex-col overflow-auto gap-2 lg:max-h-[calc(100dvh-15rem)] pb-1"
      >
        {questions.map((q, i) => (
          <button
            id={`rail-${q.id}`}
            key={q.id}
            aria-current={activeId === q.id}
            onClick={() => jumpToQuestion(q.id)}
            className="w-40 lg:w-full shrink-0 rounded-xl bg-card border border-border aria-current:border-volt aria-current:bg-volt/10 text-left p-3 hover:border-white/50"
          >
            <span className="block truncate text-xs font-semibold">
              {i + 1}. {q.text || "Untitled"}
            </span>
            <span className="block truncate text-xs text-foreground/60 mt-1">
              {q.is_playable === false ? "Excluded · " : ""}
              {q.label}
            </span>
            <span aria-hidden className="flex gap-1 mt-2">
              {q.options.slice(0, 6).map((_, j) => (
                <span
                  key={j}
                  className={`w-4 h-1 rounded ${["bg-rose-400", "bg-blue-400", "bg-amber-300", "bg-teal-400", "bg-violet-400", "bg-orange-400"][j]}`}
                />
              ))}
            </span>
          </button>
        ))}
      </nav>
      <button
        onClick={addQuestion}
        disabled={atLimit}
        className="bg-volt text-black rounded-xl font-bold py-3 w-full"
      >
        {atLimit ? "Slide limit reached" : "＋ Add question"}
      </button>
    </aside>
  );
}
