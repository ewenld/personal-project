// The pdv shop (Ewen, 17/12): your pdv add up over time and can be traded for rewards.
// Pure functions only (architecture rule 1). Same items and prices as public.shop_items (supabase/schema.sql).
import type { AppState, Day, Purchase } from './types.ts';

export interface ShopItem {
  id: string;
  name: string;
  emoji: string;
  price: number;
}

/** For now a single item (Ewen, 17/12 : « Un bon pour un cookie à 1000 pdv »). */
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'cookie', name: 'Bon pour un cookie', emoji: '🍪', price: 1000 },
];

export const itemOf = (id: string): ShopItem | undefined => SHOP_ITEMS.find((i) => i.id === id);

/** Every pdv earned so far: nights, naps and zone bonuses. */
export function earnedPts(state: Pick<AppState, 'nights' | 'naps' | 'bonuses'>): number {
  let pts = 0;
  for (const n of Object.values(state.nights)) pts += n.res.pts;
  for (const list of Object.values(state.naps)) for (const p of list) pts += p.res.pts;
  for (const b of Object.values(state.bonuses ?? {})) pts += b;
  return pts;
}

export const spentPts = (state: Pick<AppState, 'purchases'>): number =>
  (state.purchases ?? []).reduce((s, p) => s + p.price, 0);

/** The counter at the top of the home screen: pdv earned minus pdv spent in the shop. */
export const balanceOf = (state: AppState): number => earnedPts(state) - spentPts(state);

/** Buys an item with your pdv. The server checks the balance again (buy_item). */
export function buy(state: AppState, itemId: string, today: Day): { state: AppState | null; error: string | null } {
  const item = itemOf(itemId);
  if (!item) return { state: null, error: 'Cet article n’existe plus.' };
  const left = balanceOf(state);
  if (left < item.price) return { state: null, error: `Il te manque ${item.price - left} pdv.` };
  const purchase: Purchase = { item: item.id, price: item.price, day: today };
  return { state: { ...state, purchases: [...(state.purchases ?? []), purchase] }, error: null };
}

/** « 3 695 » */
export const fmtPts = (n: number): string => new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f|\u00a0/g, ' ');
