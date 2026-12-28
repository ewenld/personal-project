import { useState } from 'react';
import type { AppState, Day } from '../domain/types.ts';
import { SHOP_ITEMS, balanceOf, fmtPts, freezeInReserve, freezeWait, itemOf, priceOf, type ShopItem } from '../domain/shop.ts';
import { fmtLong } from '../domain/time.ts';
import { Page } from './Groups.tsx';
import { Sheet } from './Sheet.tsx';

/** Violet heart of the pdv counter (Ewen, 17/12 : « utilise un cœur plutôt qu'un rond »). */
export function PdvHeart() {
  return (
    <svg className="coin" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <radialGradient id="pdvHeartG" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#e2d6ff" /><stop offset=".45" stopColor="#8a63ff" /><stop offset="1" stopColor="#3b22a8" />
        </radialGradient>
      </defs>
      <path d="M12 21C5.8 16.9 2.3 13.4 2.3 9.2 2.3 6.2 4.6 3.8 7.5 3.8c1.9 0 3.5 1 4.5 2.5 1-1.5 2.6-2.5 4.5-2.5 2.9 0 5.2 2.4 5.2 5.4 0 4.2-3.5 7.7-9.7 11.8z" fill="url(#pdvHeartG)" />
      <ellipse cx="7.4" cy="8" rx="2.4" ry="1.5" transform="rotate(-35 7.4 8)" fill="#fff" fillOpacity=".55" />
    </svg>
  );
}

/** The counter at the top of the home screen, next to the avatar (Ewen, 17/12, like the Alan app): opens the shop. */
export function PdvPill({ state, onOpen }: { state: AppState; onOpen: () => void }) {
  const b = fmtPts(balanceOf(state));
  return (
    <button type="button" className="pdv-pill" onClick={onOpen} aria-label={`${b} pdv, ouvrir le shop`}>
      <PdvHeart /><span>{b}</span>
    </button>
  );
}

/**
 * The shop (Ewen, 17/12): your pdv, the items (for now one « Bon pour un cookie » at 1000 pdv), then « Mes bons ».
 * Trading asks for a confirmation; afterwards the voucher just shows in « Mes bons », with no message (Ewen, 17/12 16:24).
 */
export function ShopPage({ state, today, onBuy, onBack }: { state: AppState; today: Day; onBuy: (itemId: string) => string | null; onBack: () => void }) {
  const [asking, setAsking] = useState<ShopItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bal = balanceOf(state);
  const mine = (state.purchases ?? []).filter((p) => !itemOf(p.item)?.about).reverse();
  return (
    <Page label="Shop" onBack={asking ? () => setAsking(null) : onBack} className="shop-page">
      <div className="shop-hero">
        <p className="sh-k">Tes pdv</p>
        <p className="sh-bal"><PdvHeart /><span>{fmtPts(bal)}</span></p>
        <p className="note">Tous les pdv gagnés depuis le début, moins ceux déjà échangés.</p>
      </div>
      {error && <p className="banner err" role="alert"><span>{error}</span><button className="link" onClick={() => setError(null)}>OK</button></p>}
      <h2 className="prof-h">À échanger</h2>
      {SHOP_ITEMS.map((it) => {
        const price = priceOf(state, it);
        const miss = price - bal;
        const wait = it.id === 'gel' ? freezeWait(state, today) : 0;
        const why = it.id === 'gel' && freezeInReserve(state) ? 'En réserve'
          : wait > 0 ? `Le prochain dans ${wait} jour${wait > 1 ? 's' : ''}` : miss > 0 ? `Encore ${fmtPts(miss)} pdv` : null;
        return (
          <article key={it.id} className="shop-item">
            <span className="si-emoji" aria-hidden="true">{it.emoji}</span>
            <div><h2>{it.name}</h2><p className="si-price"><PdvHeart />{fmtPts(price)} pdv</p>{it.about && <p className="note">{it.about}</p>}</div>
            {why
              ? <p className="si-miss">{why}</p>
              : <button type="button" className="btn primary si-buy" onClick={() => { setError(null); setAsking(it); }}>Échanger</button>}
          </article>
        );
      })}
      {mine.length > 0 && (
        <>
          <h2 className="prof-h">Mes bons</h2>
          <ul className="vouchers">
            {mine.map((p, i) => <Voucher key={p.id ?? `l${i}`} item={p.item} day={p.day} />)}
          </ul>
          <p className="note">Montre ce bon pour récupérer ta récompense.</p>
        </>
      )}
      {asking && (
        <Sheet label="Échanger des pdv" onClose={() => setAsking(null)} above>
          <h2>Échanger {fmtPts(priceOf(state, asking))} pdv ?</h2>
          <p>Tu obtiens un {asking.name.charAt(0).toLowerCase() + asking.name.slice(1)} {asking.emoji}. Il te restera {fmtPts(bal - priceOf(state, asking))} pdv.</p>
          {asking.about && <p>{asking.about}</p>}
          {!asking.about && <p className="note">Tes pdv de la semaine et ton classement ne changent pas.</p>}
          <button type="button" className="btn primary" autoFocus onClick={() => { setError(onBuy(asking.id)); setAsking(null); }}>Échanger</button>
        </Sheet>
      )}
    </Page>
  );
}

function Voucher({ item, day }: { item: string; day: Day }) {
  const it = itemOf(item) ?? { name: item, emoji: '🎁' };
  return (
    <li className="voucher">
      <span className="si-emoji" aria-hidden="true">{it.emoji}</span>
      <div><b>{it.name}</b><span className="note">Obtenu le {fmtLong(day).toLowerCase()}</span></div>
    </li>
  );
}
