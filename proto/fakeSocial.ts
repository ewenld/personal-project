// Stands in for src/data/social.ts (Supabase): four friends with invented nights, kept in the browser.
import type { Bet, FeedPost, Group, LadderRow, Member, NewsPost, Social, Talk } from '../src/data/social.ts';
import type { AppState, Day } from '../src/domain/types.ts';
import { badgeOf } from '../src/domain/badge.ts';
import { NEWS } from '../src/domain/news.ts';
import { weekStats } from '../src/domain/scoring.ts';
import { addNight, emptyState } from '../src/domain/state.ts';
import { dayNum, mondayOf } from '../src/domain/time.ts';

const KEY = 'slip-proto/social';
export const ME = 'me';
const FRIENDS = ['Léa', 'Hugo', 'Inès', 'Tom'];
const FIRST = mondayOf(dayNum(new Date())) - 28;

interface Kept {
  name: string;
  photo: string | null;
  groups: { id: string; name: string; creator: string; members: string[] }[];
  /** my likes by post, and my comments */
  likes: Record<string, boolean>;
  words: Record<string, { id: number; body: string; at: string }[]>;
  /** my bets by night (a friend accepts a few seconds after `at`), and the bets of friends I accepted, `name|day` */
  bets: Record<string, { target: number; at: number }>;
  taken: Record<string, boolean>;
}
const START: Kept = {
  name: 'Ewen', photo: null, likes: {}, words: {}, bets: {}, taken: {},
  groups: [
    { id: 'g1', name: 'Les lève-tôt', creator: ME, members: [ME, 'Léa', 'Hugo', 'Inès', 'Tom'] },
    { id: 'g2', name: 'La coloc', creator: 'Léa', members: [ME, 'Léa', 'Hugo'] },
  ],
};
let kept: Kept = START;
try { kept = { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* storage blocked: memory only */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* memory only */ } };

/** Same text, same number between 0 and 1: a friend's night never changes. */
function chance(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
const hm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const friends = new Map<string, { state: AppState; next: Day }>();
/** The nights of a friend up to `today`. */
function friendState(name: string, today: Day): AppState {
  const f = friends.get(name) ?? { state: emptyState(FIRST), next: FIRST };
  for (; f.next <= today; f.next++) {
    const c = (what: string) => chance(`${name}${f.next}${what}`);
    if (c('miss') < 0.1) continue;
    const perfect = c('perfect') < 0.22, late = c('late') < 0.12;
    const bed = perfect ? 22 * 60 - 10 : 22 * 60 + 10 * Math.floor(c('bed') * 10) + (late ? 190 : 0);
    const wake = perfect ? 8 * 60 : 6 * 60 + 40 + 10 * Math.floor(c('wake') * 9);
    const r = addNight(f.state, f.next, hm(bed), hm(wake));
    if (r.state) f.state = r.state;
  }
  friends.set(name, f);
  const nights = Object.fromEntries(Object.entries(f.state.nights).filter(([d]) => Number(d) <= today));
  return { ...f.state, nights };
}

/** `mine`: your own nights as the app has them now. */
export function createFakeSocial(mine: () => AppState): Social {
  const stateOf = (id: string, today: Day) => (id === ME ? mine() : friendState(id, today));
  const member = (id: string): Member => ({ userId: id, name: id === ME ? kept.name : id, photo: id === ME ? kept.photo : null });
  const ladders = new Map<string, LadderRow[]>();
  const rows = (g: Kept['groups'][number], monday: Day, today: Day): LadderRow[] => g.members.map((id) => {
    const s = stateOf(id, today), st = weekStats(monday, today, s.nights, s.naps);
    return { ...member(id), pts: st.pts, sleepMin: st.nightMin + st.napMin, isMe: id === ME, nightToday: !!s.nights[today], badge: badgeOf(s.nights) };
  }).sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
  const group = (id: string) => {
    const g = kept.groups.find((x) => x.id === id);
    if (!g) throw new Error('Groupe introuvable.');
    return g;
  };
  const save = (groups: Kept['groups']) => { kept = { ...kept, groups }; keep(); };

  /** Likes and comments of the friends (invented) and yours. */
  const talk = (key: string, author: string, words: string[]): Talk => {
    const others = FRIENDS.filter((f) => f !== author);
    const fans = others.filter((f) => chance(`${key}${f}like`) < 0.6);
    const cheered = !!kept.likes[key];
    const speaker = others[Math.floor(chance(`${key}who`) * others.length)];
    const said = words.length && chance(`${key}word`) < 0.4
      ? [{ ...member(speaker), id: 1, body: words[Math.floor(chance(`${key}text`) * words.length)], at: new Date(Date.now() - 2 * 3600000).toISOString() }] : [];
    return {
      cheers: fans.length + (cheered ? 1 : 0), cheered,
      cheerers: [...(cheered ? [ME] : []), ...fans].slice(0, 3).map((id) => ({ ...member(id), isMe: id === ME })),
      comments: [...said, ...(kept.words[key] ?? []).map((w) => ({ ...member(ME), ...w }))],
    };
  };
  const like = (key: string, on: boolean) => { kept = { ...kept, likes: { ...kept.likes, [key]: on } }; keep(); };
  const say = (key: string, body: string) => {
    const w = { id: Date.now(), body: body.trim(), at: new Date().toISOString() };
    kept = { ...kept, words: { ...kept.words, [key]: [...(kept.words[key] ?? []), w] } };
    keep();
  };

  const who = (id: string) => ({ ...member(id), isMe: id === ME });
  /** a friend, never `not`, always the same for the same text */
  const someone = (text: string, not: string) => { const l = FRIENDS.filter((f) => f !== not); return l[Math.floor(chance(text) * l.length)]; };
  /** Two friends bet on each night: the first bet is still free the evening before, the second is already accepted. */
  const friendBets = (day: Day, today: Day): Bet[] => [0, 2].map((k) => {
    const id = FRIENDS[(day + k) % 4], key = `${id}|${day}`;
    const taker = kept.taken[key] ? ME : k === 0 && day > today ? null : someone(`${key}taker`, id);
    return { owner: who(id), taker: taker ? who(taker) : null, day, target: 22 * 60 + 10 * Math.floor(chance(`${key}target`) * 9) };
  });
  const social: Social = {
    bets: {
      list: async (today) => {
        const mineBets = Object.entries(kept.bets).map(([d, b]): Bet => {
          const day = Number(d);
          return { owner: who(ME), taker: Date.now() > b.at + 5000 ? who(someone(`${d}mytaker`, ME)) : null, day, target: b.target };
        }).filter((b) => b.day > today || b.taker);
        const days = Array.from({ length: 30 }, (_, i) => today + 1 - i);
        return [...mineBets, ...days.flatMap((d) => friendBets(d, today))];
      },
      place: async (day, target) => { kept = { ...kept, bets: { ...kept.bets, [day]: { target, at: Date.now() } } }; keep(); },
      drop: async (day) => {
        const b = kept.bets[day];
        if (b && Date.now() > b.at + 5000) throw new Error("Trop tard : quelqu'un a déjà accepté ton pari.");
        const { [day]: _, ...bets } = kept.bets;
        kept = { ...kept, bets }; keep();
      },
      take: async (owner, day) => { kept = { ...kept, taken: { ...kept.taken, [`${owner}|${day}`]: true } }; keep(); },
    },
    profile: async () => ({ name: kept.name, inviteCode: 'proto', photo: kept.photo }),
    setPhoto: async (jpeg) => {
      const photo = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(jpeg); });
      kept = { ...kept, photo }; keep();
      return photo;
    },
    removePhoto: async () => { kept = { ...kept, photo: null }; keep(); },
    rename: async (name) => { kept = { ...kept, name: name.trim() }; keep(); },
    groups: async (monday) => {
      const today = dayNum(new Date()) + mine().simDays;
      return kept.groups.map((g): Group => {
        const r = rows(g, monday, today), me = r.find((x) => x.isMe)!;
        return { id: g.id, name: g.name, code: g.id, isCreator: g.creator === ME, creatorName: member(g.creator).name, members: g.members.length,
          myRank: 1 + r.filter((x) => x.pts > me.pts).length, top: r.slice(0, 4).map(({ userId, name, photo }) => ({ userId, name, photo })) };
      });
    },
    ladder: async (id, monday, today) => {
      const r = rows(group(id), monday, today);
      ladders.set(`${id}|${monday}|${today}`, r);
      return r;
    },
    cachedLadder: (id, monday, today) => ladders.get(`${id}|${monday}|${today}`) ?? null,
    prefetchLadders: (ids, monday, today) => { for (const id of ids) void social.ladder(id, monday, today).catch(() => undefined); },
    feed: async (today, before = null, from = null) => {
      const all: FeedPost[] = [ME, ...FRIENDS].flatMap((id) => {
        const s = stateOf(id, today), badge = badgeOf(s.nights);
        return Object.entries(s.nights).map(([d, night]): FeedPost => {
          const day = Number(d), monday = mondayOf(day);
          const week = Object.entries(s.nights).filter(([x]) => Number(x) >= monday && Number(x) <= Math.min(today, monday + 6))
            .map(([x, n]) => ({ day: Number(x), bed: n.bed, wake: n.wake, perfect: n.res.perfect }));
          const words = night.res.ratee ? ['Courage, ce soir ça repart 💪'] : night.res.perfect ? ['Machine 🔥', 'Respect !'] : ['Belle nuit 👏', 'Bien joué !'];
          return { author: { ...member(id), isMe: id === ME, badge }, bounds: night.bounds ?? s.bounds, day, night, week, ...talk(`${id}|${day}`, id, words) };
        });
      }).filter((p) => p.day <= today).sort((a, b) => b.day - a.day || b.night.wake - a.night.wake);
      if (before === null) return all.filter((p) => p.day >= today - 1);
      const older = all.filter((p) => p.day < before && (from === null || p.day >= from));
      const days = [...new Set(older.map((p) => p.day))].slice(0, 2);
      return from === null ? older.filter((p) => days.includes(p.day)) : older;
    },
    cheer: async (owner, day, on) => like(`${owner}|${day}`, on),
    comment: async (owner, day, body) => say(`${owner}|${day}`, body),
    news: async () => NEWS.map((n): NewsPost => ({ ...n, ...talk(`news|${n.id}`, '', []) })),
    cheerNews: async (id, on) => like(`news|${id}`, on),
    commentNews: async (id, body) => say(`news|${id}`, body),
    friendWeek: async (id, monday) => {
      const s = stateOf(id, dayNum(new Date()) + mine().simDays);
      const nights = Object.fromEntries(Object.entries(s.nights).filter(([d]) => Number(d) >= monday && Number(d) <= monday + 6));
      return { ...member(id), bounds: s.bounds, nights, naps: {}, badge: badgeOf(s.nights) };
    },
    logView: () => undefined,
    createGroup: async (name) => {
      const id = `g${Date.now()}`;
      save([...kept.groups, { id, name: name.trim(), creator: ME, members: [ME] }]);
      return id;
    },
    joinGroup: async (code) => ({ id: code, name: group(code).name }),
    renameGroup: async (id, name) => save(kept.groups.map((g) => (g.id === id ? { ...g, name: name.trim() } : g))),
    deleteGroup: async (id) => save(kept.groups.filter((g) => g.id !== id)),
    removeMember: async (id, user) => save(kept.groups.map((g) => (g.id === id ? { ...g, members: g.members.filter((m) => m !== user) } : g))),
  };
  return social;
}
