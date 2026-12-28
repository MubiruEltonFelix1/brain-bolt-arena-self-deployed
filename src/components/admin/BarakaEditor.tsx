import { Link } from "@tanstack/react-router";
import { feature, poster } from "@/lib/baraka";
import { useBarakaTotal } from "@/hooks/use-baraka-total";

export function BarakaEditor({ library = false }: { library?: boolean }) {
  const total = useBarakaTotal();
  return (
    <section
      className={
        "flex flex-wrap items-center gap-4 rounded-2xl bg-card p-5 " +
        (library ? "" : "mb-6 border")
      }
    >
      <img src={poster} alt="" className="w-16 h-20 rounded-xl object-cover" />
      <div className="flex-1 min-w-36">
        <h2 className="font-bold text-lg">
          <Link to="/quizzes/baraka" className="hover:text-volt">
            {feature.title}
          </Link>
        </h2>
        <p className="font-mono text-xs uppercase text-foreground/60 mt-1">
          {total} {total === 1 ? "question" : "questions"} · Spotlight · Published
        </p>
      </div>
      <div className="flex gap-2">
        <Link
          to="/quizzes/baraka"
          className="rounded-xl bg-volt text-background font-bold px-5 py-2"
        >
          Edit
        </Link>
        <Link
          to="/baraka"
          target="_blank"
          rel="noopener"
          className="border border-border rounded-xl px-4 py-2"
        >
          View quiz
        </Link>
      </div>
    </section>
  );
}
