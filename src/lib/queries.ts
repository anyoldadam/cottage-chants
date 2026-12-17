import { queryOptions } from "@tanstack/react-query";

import {
  getChant,
  getClassics,
  getHome,
  getMatchday,
  getSongSheet,
  getSquad,
} from "./chants.functions";

export const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => getHome() });
export const songSheetQuery = queryOptions({
  queryKey: ["song-sheet"],
  queryFn: () => getSongSheet(),
});
export const squadQuery = queryOptions({ queryKey: ["squad"], queryFn: () => getSquad() });
export const classicsQuery = queryOptions({ queryKey: ["classics"], queryFn: () => getClassics() });
export const chantQuery = (id: string) =>
  queryOptions({ queryKey: ["chant", id], queryFn: () => getChant({ data: { id } }) });
export const matchdayQuery = (chantId: string | null) =>
  queryOptions({
    queryKey: ["matchday", chantId],
    queryFn: () => getMatchday({ data: { chantId } }),
  });
