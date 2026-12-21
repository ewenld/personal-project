// Back office (Ewen, 20/12): « un back office avec quelques stats sur l'app » and « voir quel profil est-ce que un
// joueur consulte ». Opened at the app's address with ?admin, read from admin_stats (supabase/schema.sql), which
// only answers the accounts of app_private.admins.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { messageOf } from '../data/supabase.ts';
import { dayNum, fmtDur, fmtShort, weekdayIdx } from '../domain/time.ts';

interface View { viewer: string; viewed: string; n: number; homes: number; profiles: number; last: string }
interface Stats {
  players: number; new_7d: number; active_today: number; active_7d: number; prev_active: number; kept: number;
  nights_by_day: { day: number; n: number }[]; nights_7d: number; avg_dur_7d: number | null; perfect_7d: number; ratee_7d: number;
  naps_7d: number; groups: number; groups_2plus: number; avg_group_size: number | null; cookies: number;
  views_7d: number; views: View[]; most_viewed: { name: string; n: number; viewers: number }[];
}

/** The address of the back office: the app's own, with ?admin. */
export const isAdminUrl = (): boolean => new URLSearchParams(window.location.search).has('admin');

const share = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)} %` : '–');
const DAY = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
const when = (iso: string): string =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));

export function AdminPage({ sb, onExit }: { sb: SupabaseClient; onExit: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(null);
    sb.rpc('admin_stats', { p_today: dayNum(new Date()) }).then(({ data, error: e }) => {
      if (!alive) return;
      if (e) setError(messageOf(e));
      else setStats(data as Stats);
    });
    return () => {
      alive = false;
    };
  }, [sb, tick]);

  return (
    <main className="admin">
      <header className="admin-head">
        <h1>Back office Slip</h1>
        <div>
          <button type="button" className="admin-btn" onClick={() => setTick((t) => t + 1)}>Actualiser</button>
          <button type="button" className="admin-btn" onClick={onExit}>Ouvrir l'app</button>
        </div>
      </header>
      {error && <p className="admin-err">{error}</p>}
      {!stats && !error && <p className="admin-muted">Chargement…</p>}
      {stats && <Board s={stats} />}
    </main>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="admin-tile">
      <p className="admin-label">{label}</p>
      <p className="admin-value">{value}</p>
      {sub && <p className="admin-muted">{sub}</p>}
    </div>
  );
}

function Board({ s }: { s: Stats }) {
  const max = Math.max(1, ...s.nights_by_day.map((d) => d.n));
  return (
    <>
      <p className="admin-muted">« Ces 7 jours » = aujourd'hui et les 6 jours d'avant. Un joueur = un compte avec un pseudo.</p>
      <section className="admin-tiles">
        <Tile label="Joueurs" value={s.players} sub={`+${s.new_7d} ces 7 jours`} />
        <Tile label="Actifs ces 7 jours" value={s.active_7d} sub={`${share(s.active_7d, s.players)} des joueurs · ${s.active_today} aujourd'hui`} />
        <Tile label="Rétention d'une semaine" value={share(s.kept, s.prev_active)}
          sub={`${s.kept} sur ${s.prev_active} actifs la semaine d'avant sont revenus`} />
        <Tile label="Durée moyenne d'une nuit" value={s.avg_dur_7d === null ? '–' : fmtDur(s.avg_dur_7d)} sub={`${s.nights_7d} nuits saisies ces 7 jours`} />
        <Tile label="Nuits parfaites" value={share(s.perfect_7d, s.nights_7d)} sub={`${s.perfect_7d} parfaites · ${s.ratee_7d} ratées ces 7 jours`} />
        <Tile label="Groupes" value={s.groups} sub={`${s.groups_2plus} à 2 ou plus · ${s.avg_group_size === null ? '–' : String(s.avg_group_size).replace('.', ',')} membres en moyenne`} />
      </section>
      <p className="admin-muted">Aussi : {s.naps_7d} siestes ces 7 jours, {s.cookies} bon{s.cookies > 1 ? 's' : ''} pour un cookie échangé{s.cookies > 1 ? 's' : ''} au total.</p>

      <section className="admin-card">
        <h2>Nuits saisies par jour (14 jours)</h2>
        <div className="admin-bars" role="img" aria-label="Nuits saisies par jour sur 14 jours">
          {s.nights_by_day.map((d) => (
            <div key={d.day} className="admin-col" title={`${fmtShort(d.day)} : ${d.n} nuit${d.n > 1 ? 's' : ''}`}>
              <span className="admin-n">{d.n}</span>
              <span className="admin-bar" style={{ height: `${(d.n / max) * 100}%` }} />
              <span className="admin-day">{DAY[weekdayIdx(d.day)]}</span>
            </div>
          ))}
        </div>
        <table className="admin-sr">
          <tbody>{s.nights_by_day.map((d) => <tr key={d.day}><td>{fmtShort(d.day)}</td><td>{d.n}</td></tr>)}</tbody>
        </table>
      </section>

      <section className="admin-card">
        <h2>Qui regarde quel profil (30 jours)</h2>
        <p className="admin-muted">{s.views_7d} consultations ces 7 jours. Accueil = ouvert depuis le classement ; profil = avatar touché ensuite. Compté depuis cette mise à jour.</p>
        {s.most_viewed.length > 0 && (
          <p className="admin-top">Les plus regardés : {s.most_viewed.map((m) => `${m.name} (${m.n} fois, par ${m.viewers})`).join(' · ')}</p>
        )}
        {s.views.length === 0 ? (
          <p className="admin-muted">Personne n'a encore ouvert le profil d'un ami.</p>
        ) : (
          <div className="admin-scroll"><table className="admin-table">
            <thead><tr><th>Joueur</th><th>Profil consulté</th><th>Fois</th><th>Accueil</th><th>Profil</th><th>Dernière fois</th></tr></thead>
            <tbody>
              {s.views.map((v) => (
                <tr key={`${v.viewer}|${v.viewed}|${v.last}`}>
                  <td>{v.viewer}</td><td>{v.viewed}</td><td>{v.n}</td><td>{v.homes}</td><td>{v.profiles}</td><td>{when(v.last)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
