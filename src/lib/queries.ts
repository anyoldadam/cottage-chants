import { queryOptions } from "@tanstack/react-query";

import { getClassic, getClassics, getNow } from "./classics.functions";
import { getLive, getLiveStatusFn } from "./live.functions";
import { getNoise, getNoiseSeason } from "./noise.functions";
import {
  getChant,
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
export const classicQuery = (id: string) =>
  queryOptions({ queryKey: ["classic", id], queryFn: () => getClassic({ data: { id } }) });
export const nowQuery = queryOptions({ queryKey: ["now"], queryFn: () => getNow() });
export const matchdayQuery = (chantId: string | null, classicId: string | null) =>
  queryOptions({
    queryKey: ["matchday", chantId, classicId],
    queryFn: () => getMatchday({ data: { chantId, classicId } }),
  });

export const liveQuery = queryOptions({ queryKey: ["live"], queryFn: () => getLive() });
export const liveStatusQuery = queryOptions({
  queryKey: ["live-status"],
  queryFn: () => getLiveStatusFn(),
});

export const noiseQuery = queryOptions({ queryKey: ["noise"], queryFn: () => getNoise() });
export const noiseSeasonQuery = queryOptions({
  queryKey: ["noise-season"],
  queryFn: () => getNoiseSeason(),
  staleTime: 10 * 60 * 1000,
});
