// Pure date and time helpers. No browser APIs here (architecture rule 1).

export const pad = (n: number): string => String(n).padStart(2, '0');

/** "22:05" from a Date. */
export const hm = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const minsOfDay = (d: Date): number => d.getHours() * 60 + d.getMinutes();

/** "22:05" -> 1325 */
export const parseHM = (s: string): number => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

/** 1325 -> "22:05" (value for <input type="time">) */
export const fmtTime = (m: number): string => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

/** 1320 -> "22h", 1350 -> "22h30" */
export const fmtH = (m: number): string => {
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${h}h${mm ? pad(mm) : ''}`;
};

/** 9.5 -> "9h30", 28 -> "28h" */
export const fmtTotal = (hours: number): string => {
  const t = Math.round(hours * 60);
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${h}h${m ? pad(m) : ''}`;
};

export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Days since epoch for a local calendar date, safe across DST changes. */
export const dayNum = (d: Date): number => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

export const startOfDay = (d: Date, addDays = 0): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + addDays);
