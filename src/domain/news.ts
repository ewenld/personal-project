// Messages of Slip in the feed (Ewen, 28/12): written by hand, one per important change. Each is a post of its day, so it
// goes down with the feed. People like it and comment on it as on a night.
import type { Day } from './types.ts';

export interface News {
  id: string;
  /** the day it goes online: above the nights of that morning */
  day: Day;
  title: string;
  body: string[];
}

export const NEWS: News[] = [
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
