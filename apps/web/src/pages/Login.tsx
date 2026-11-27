import { FormEvent, useState } from 'react';
import { useAuth } from '../auth';
import { errMsg, LangToggle, useT } from '../i18n';

export default function Login() {
  const { login, gymName } = useAuth();
  const { t } = useT();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await login(id, pw); } catch (x: any) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <div className="login">
      <img
        className="login-photo"
        src="/images/login-hero-1080.jpg"
        srcSet="/images/login-hero-1080.jpg 1080w, /images/login-hero-1600.jpg 1600w, /images/login-hero-2160.jpg 2160w"
        sizes="100vw"
        width={1080} height={1620}
        // @ts-expect-error fetchpriority is not in React 18 types; the lowercase attribute still reaches the DOM
        fetchpriority="high"
        alt={t('login.photoAlt')}
      />
      <div className="login-scrim" aria-hidden="true" />
      <div className="login-panel">
        <div className="login-brand">
          <img className="login-logo" src="/favicon.svg" alt="" width={72} height={72} />
          <h1>{gymName}</h1>
          <p>{t('login.subtitle')}</p>
        </div>
        <form className="form" onSubmit={submit}>
          <label>{t('login.identifier')}
            <input value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" enterKeyHint="next" required />
          </label>
          <label>{t('login.password')}
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" enterKeyHint="go" required />
          </label>
          {err && <div className="alert error" role="alert">{err}</div>}
          <button className="btn primary big" disabled={busy}>{busy ? t('login.signingIn') : t('login.signIn')}</button>
        </form>
        <LangToggle className="on-login" />
      </div>
    </div>
  );
}
