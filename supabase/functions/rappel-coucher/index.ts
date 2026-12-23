// Slip : fonction Edge « rappel-coucher ». pg_cron l'appelle chaque minute (voir supabase/schema.sql,
// « Rappels »). Elle envoie les notifications du soir (coucher dans 20 min) et du matin (« Bien dormi ? »),
// et celles dont la base écrit elle-même le texte (« X a commenté ta nuit », notifs_a_envoyer).
// À coller telle quelle dans Supabase › Edge Functions › Deploy a new function › Via Editor,
// sous le nom « rappel-coucher », avec « Verify JWT » désactivé (pg_cron n'envoie pas de connexion).
// Un appel en trop ne fait rien de mal : chaque téléphone reçoit au plus un rappel par soir.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';

const url = Deno.env.get('SUPABASE_URL')!;
// Nouvelle clé secrète (sb_secret_…) si le projet en a une, sinon l'ancienne clé service_role.
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
    if (keys.default) return keys.default;
  } catch { /* ignore */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}
const db = createClient(url, secretKey(), { auth: { persistSession: false } });

/** Les clés VAPID de Slip : créées au premier passage, puis toujours les mêmes (gardées dans la base). */
async function vapidKeys(): Promise<CryptoKeyPair> {
  const { data, error } = await db.rpc('push_keys');
  if (error) throw error;
  if (data?.[0]) return webpush.importVapidKeys(data[0].private_jwk);
  const keys = await webpush.generateVapidKeys({ extractable: true });
  const pub = await webpush.exportApplicationServerKey(keys); // base64url, pour l'app
  const saved = await db.rpc('push_keys', { p_public_key: pub, p_private_jwk: await webpush.exportVapidKeys(keys) });
  if (saved.error) throw saved.error;
  return webpush.importVapidKeys(saved.data[0].private_jwk); // si un autre appel a gagné la course, ses clés à lui
}

/** 1320 → « 22h », 1350 → « 22h30 », comme dans l'app. */
const heure = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;

// Le matin, une des deux phrases d'Ewen (06/12) selon le jour, avec le pseudo de la personne.
const MATIN = [
  (n: string) => ({ title: n ? `Bien dormi ${n} ?` : 'Bien dormi ?', body: 'Ajoute ta nuit pour récolter tes points de vie !' }),
  (n: string) => ({ title: n ? `Holaaa ${n} 🥰🥰` : 'Holaaa 🥰🥰', body: 'Alors, t’as dormi combien de temps cette nuit ?' }),
];

type Telephone = { endpoint: string; p256dh: string; auth: string };
type Notif = { title: string; body: string; path: string; tag: string };
type Rappel = { kind: 'soir' | 'matin'; bed: number; name?: string | null };
/** Le contenu de la notification. path = ce que l'app ouvre quand on la touche. */
function message({ kind, bed, name }: Rappel, now = new Date()) {
  const n = (name ?? '').trim();
  if (kind === 'matin') return { ...MATIN[Math.floor(now.getTime() / 86400000) % MATIN.length](n), path: '?nuit=1' };
  return {
    title: 'Bientôt l’heure de dormir 🌙',
    body: `Ton coucher est prévu à ${heure(bed)}, dans 20 min. Pose ton téléphone et prépare-toi.`,
    path: '',
  };
}

Deno.serve(async () => {
  try {
    const server = await webpush.ApplicationServer.new({
      contactInformation: 'https://ewenld.github.io/personal-project/',
      vapidKeys: await vapidKeys(),
    });
    const { data: due, error } = await db.rpc('rappels_a_envoyer');
    if (error) throw error;
    // Une base pas encore à jour n'a pas notifs_a_envoyer : les rappels partent quand même.
    const notifs = await db.rpc('notifs_a_envoyer');
    if (notifs.error) console.error('notifs_a_envoyer', notifs.error.message);
    const urgency = webpush.Urgency.High;
    const envois = [
      ...(due ?? []).map((s: Rappel & Telephone) => ({
        s, content: message(s), options: { ttl: s.kind === 'matin' ? 3 * 3600 : 20 * 60, urgency, topic: `rappel-${s.kind}` },
      })),
      ...(notifs.data ?? []).map((s: Notif & Telephone) => ({
        s, content: { title: s.title, body: s.body, path: s.path, tag: s.tag }, options: { ttl: 24 * 3600, urgency },
      })),
    ];
    let sent = 0, gone = 0, failed = 0;
    for (const { s, content, options } of envois) {
      try {
        await server.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
          .pushTextMessage(JSON.stringify(content), options);
        sent++;
      } catch (e) {
        const status = e instanceof webpush.PushMessageError ? e.response.status : 0;
        if (status === 404 || status === 410) {
          gone++;
          await db.rpc('forget_push', { p_endpoint: s.endpoint });
        } else {
          failed++;
          console.error('push en erreur', status, e instanceof webpush.PushMessageError ? await e.response.text() : e);
        }
      }
    }
    return Response.json({ sent, gone, failed });
  } catch (e) {
    console.error(e);
    return Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 });
  }
});
