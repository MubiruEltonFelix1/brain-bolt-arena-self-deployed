import { useQuery } from "@tanstack/react-query";
import { playBaraka } from "@/lib/api/baraka.functions";
import { feature } from "@/lib/baraka";
export const totalKey = ["baraka", "published-count"];
export function useBarakaTotal() {
  return (
    useQuery({
      queryKey: totalKey,
      queryFn: async () =>
        (await playBaraka({ data: { action: "board" } })).total ?? feature.question_count,
      staleTime: 30000,
    }).data ?? feature.question_count
  );
}
