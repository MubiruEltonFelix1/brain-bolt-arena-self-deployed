import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";

const Saved = createContext<{ ids: string[]; toggle: (id: string) => void }>({
  ids: [],
  toggle: () => {},
});
export const useBookmarks = () => useContext(Saved);

export function Bookmarks({ children, owner }: { children: ReactNode; owner: string }) {
  const key = "brainbolt:arena:saved:" + owner;
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    function read() {
      try {
        const value = JSON.parse(localStorage.getItem(key) ?? "[]");
        setIds(Array.isArray(value) ? value.filter((id) => typeof id === "string") : []);
      } catch {
        setIds([]);
      }
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [key]);
  function toggle(id: string) {
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids];
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setIds(next);
    } catch {
      toast.error("This browser could not save your bookmarks.");
    }
  }
  return <Saved.Provider value={{ ids, toggle }}>{children}</Saved.Provider>;
}

export function SaveQuiz({ id, title }: { id: string; title: string }) {
  const { ids, toggle } = useBookmarks();
  const saved = ids.includes(id);
  return (
    <button
      aria-label={"Save " + title}
      aria-pressed={saved}
      onClick={() => toggle(id)}
      className="absolute top-2 left-2 rounded-full bg-black/70 size-10 grid place-items-center text-white aria-pressed:text-volt focus-visible:outline-volt"
    >
      <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
