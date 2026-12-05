import { useState, type FormEvent } from 'react';
import { pendingInvite } from '../data/social.ts';
import { Avatar, CameraIcon } from './Avatar.tsx';
import { PhotoMenu } from './PhotoMenu.tsx';

interface Props {
  sendCode: (email: string) => Promise<string | null>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  /** on a phone, in the browser: reopens the add-to-home-screen guide */
  onShowInstall?: () => void;
}

/** Sign-in without a password: an e-mail with a code (and a link) is sent. */
export function SignIn({ sendCode, verifyCode, onShowInstall }: Props) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invited = pendingInvite() !== null;

  const run = async (e: FormEvent, task: () => Promise<string | null>, then?: () => void) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await task();
    setBusy(false);
    if (err) setError(err);
    else then?.();
  };

  return (
    <main className="app auth">
      <h1>Slip</h1>
      {invited && <p className="callout">Un ami t’invite à comparer vos nuits. Connecte-toi pour le rejoindre.</p>}
      {step === 'email' ? (
        <form className="stack" onSubmit={(e) => run(e, () => sendCode(email), () => setStep('code'))}>
          <p>Connecte-toi avec ton e-mail pour retrouver tes nuits sur tous tes appareils et jouer avec tes amis.</p>
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input id="email" className="text-input" type="email" autoComplete="email" inputMode="email" required
              value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
          {error && <p className="err">{error}</p>}
          <button className="btn primary" disabled={busy || !email.includes('@')}>{busy ? 'Envoi…' : 'Recevoir mon code'}</button>
          <p className="note">Pas de mot de passe : on t’envoie un code à usage unique.</p>
          {onShowInstall && (
            <p className="note">
              Tu as ajouté Slip à ton écran d’accueil ? Ouvre-le depuis l’icône et connecte-toi là-bas : sur iPhone,
              l’app et le navigateur ne partagent pas la connexion.{' '}
              <button type="button" className="link" onClick={onShowInstall}>Comment ajouter Slip à l’écran d’accueil</button>
            </p>
          )}
        </form>
      ) : (
        <form className="stack" onSubmit={(e) => run(e, () => verifyCode(email, code))}>
          <p>On a envoyé un e-mail à <strong>{email}</strong>. Saisis le code reçu, ou touche le lien de l’e-mail.</p>
          <div className="field">
            <label htmlFor="code">Code</label>
            <input id="code" className="text-input code-input" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9 ]*" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          </div>
          {error && <p className="err">{error}</p>}
          <button className="btn primary" disabled={busy || code.replace(/\D/g, '').length < 6}>{busy ? 'Vérification…' : 'Me connecter'}</button>
          <button type="button" className="link left" onClick={() => { setStep('email'); setCode(''); setError(null); }}>
            Changer d’e-mail ou renvoyer le code
          </button>
          <p className="note">Rien reçu ? Regarde dans les spams. Le code reste valable une heure.</p>
        </form>
      )}
    </main>
  );
}

interface NameProps {
  onSave: (name: string) => Promise<string | null>;
  onSignOut: () => void;
  /** optional profile photo (Ewen, 05/12) */
  photo: string | null;
  onPickPhoto: (file: File) => Promise<string | null>;
  onRemovePhoto: () => Promise<string | null>;
}

/** First sign-in, « Ton profil »: an optional photo and the name friends see in the ladder. */
export function NameStep({ onSave, onSignOut, photo, onPickPhoto, onRemovePhoto }: NameProps) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const ok = name.trim().length >= 1 && name.trim().length <= 30;
  return (
    <main className="app auth">
      <h1>Ton profil</h1>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const err = await onSave(name);
        setBusy(false);
        setError(err);
      }}>
        <p>C’est ce que tes amis verront dans le classement.</p>
        <div className="photo-row">
          <button type="button" className="prof-av editable" onClick={() => setMenu(true)} aria-label="Photo de profil">
            <Avatar name={name} photo={photo} />
            <span className="cam"><CameraIcon /></span>
          </button>
          <div className="photo-acts">
            <button type="button" className="photo-pick" onClick={() => setMenu(true)}>Photo de profil</button>
            <span className="note">Facultatif</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="name">Pseudo</label>
          <input id="name" className="text-input" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        {error && <p className="err">{error}</p>}
        <button className="btn primary" disabled={busy || !ok}>Continuer</button>
        <button type="button" className="link left" onClick={onSignOut}>Se déconnecter</button>
      </form>
      {menu && <PhotoMenu hasPhoto={!!photo} onPick={onPickPhoto} onRemove={onRemovePhoto} onClose={() => setMenu(false)} />}
    </main>
  );
}
