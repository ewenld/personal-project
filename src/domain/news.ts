// Messages of Slip in the feed (Ewen, 28/12): written by hand, one per important change. Each is a post of its day, so it
// goes down with the feed. People like it and comment on it as on a night.
import type { Day } from './types.ts';

export interface News {
  id: string;
  /** its place in the feed: above the nights of that morning. Online before the nights of the day are saved: put the day before */
  day: Day;
  title: string;
  body: string[];
}

export const NEWS: News[] = [
  {
    id: 'jauge-regularite',
    day: 20815, // put online at 3 am on 29/12: with the nights of 28/12, so that those of the morning go above it (Ewen, 29/12)
    title: 'Mise à jour : la régularité rapporte plus',
    body: [
      'La régularité, c’est la clé d’un bon sommeil. Alors maintenant, chaque nuit régulière remplit ta jauge et te rapporte de +10 % à +30 % de pdv.',
      'Une nuit régulière, c’est quand tu t’endors et te réveilles à 40 min près des heures que tu as définies.',
      'Et si tu rates une nuit, tu peux utiliser un gel de série pour conserver ton bonus de régularité.',
    ],
  },
  {
    id: 'bonus-hors-classement',
    day: 20815, // 28/12/2026
    title: 'Mise à jour : le bonus du dimanche change',
    body: [
      'Salut les slipeurs et les slipeuses,',
      'Comme vous le savez, à chaque fin de semaine, les premiers du classement reçoivent des pdv bonus.',
      'Avant, ces pdv bonus comptaient dans le classement de la semaine d’après, ce qui donnait un avantage injuste aux premiers, qui démarraient avec 100 pdv d’avance.',
      'C’est fini ! Les bonus sont toujours versés, mais n’apparaîtront plus dans le classement de la semaine suivante. Chaque lundi, tout le monde repart à égalité.',
    ],
  },
];
