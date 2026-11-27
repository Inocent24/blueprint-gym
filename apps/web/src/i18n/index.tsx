import { createContext, Fragment, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import en, { Key } from './en';
import ny from './ny';

export type Lang = 'en' | 'ny';
type Base<K> = K extends `${infer B}_one` ? B : K extends `${infer B}_other` ? B : K;
export type TKey = Base<Key>;
type Vars = Record<string, string | number>;

const STORE = 'bp-lang';
const DICTS: Record<Lang, Record<string, string>> = { en, ny };

function readLang(): Lang {
  try { return localStorage.getItem(STORE) === 'ny' ? 'ny' : 'en'; } catch { return 'en'; }
}
let current: Lang = readLang();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLang = () => current;

/** Translate with the current language. Falls back to English (and warns in dev) if a key is missing. */
export function tr(key: TKey, vars?: Vars): string {
  const d = DICTS[current];
  let k: string = key;
  if (vars && typeof vars.n === 'number' && `${key}_other` in en) k = vars.n === 1 ? `${key}_one` : `${key}_other`;
  let s = d[k];
  if (s === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] missing ${current} key: ${k}`);
    s = (en as Record<string, string>)[k] ?? key;
  }
  return vars ? s.replace(/\{(\w+)\}/g, (_, v) => (v in vars ? String(vars[v]) : `{${v}}`)) : s;
}

const API_ERRORS: Record<string, TKey> = {
  'Wrong phone/email or password': 'err.wrongLogin',
  'Enter a valid Malawi number, e.g. 0991 234 567': 'err.malawiPhone',
  'Not logged in': 'err.notLoggedIn',
  'Session expired': 'err.sessionExpired',
  'Account disabled': 'err.accountDisabled',
  'Too many login attempts. Try again in 15 minutes.': 'err.tooManyLogins',
  'Plan not found': 'err.planNotFound',
  'Plan not found or inactive': 'err.planNotFoundInactive',
  'Member not found': 'err.memberNotFound',
  'Discount cannot be more than the price': 'err.discountTooBig',
  'Subscription does not belong to this member': 'err.subNotMember',
  'Payment not found': 'err.paymentNotFound',
  'Payment is already voided': 'err.alreadyVoided',
  'Already checked in today': 'err.alreadyCheckedIn',
  'Check-in not found': 'err.checkinNotFound',
  'Already checked out': 'err.alreadyCheckedOut',
  'Check-out must be after check-in': 'err.coBeforeCi',
  'Check-out must be after the check-in time': 'err.coBeforeCiTime',
  'This visit is from an earlier day and can no longer be checked out': 'err.earlierDay',
  'Check-out cannot be in the future': 'err.coFuture',
  'That phone or email is already used': 'err.phoneUsed',
  "You can't disable your own account": 'err.selfDisable',
  'Owner not found': 'err.ownerNotFound',
  'Not found': 'err.notFound',
  'Something went wrong': 'err.generic',
  'Invalid JSON': 'err.invalidJson',
  'Use YYYY-MM-DD': 'err.badDate',
  'Only the owner can do this': 'err.forbidden',
  'Cross-site request blocked': 'err.crossSite',
  'Current password is wrong': 'err.wrongCurrent',
  'Passwords do not match': 'err.pwMismatch',
  'Password must be at least 8 characters': 'err.pwShort',
  'Password is too long (max 72 bytes)': 'err.pwLong',
  'There is already a manager account': 'err.managerExists',
  'Owner accounts cannot be changed here': 'err.ownerLocked',
  'The last active owner cannot be disabled or demoted': 'err.lastOwner',
  'Member is archived. Renew to reactivate.': 'err.archived',
  'Start date must be within 30 days back and 60 days ahead': 'err.startRange',
  'That request id was already used for something else': 'err.idUsed',
  'That record already exists': 'err.recordExists',
  'A related record was not found': 'err.relatedMissing',
  'A value is not allowed': 'err.valueNotAllowed',
  'A number is out of range': 'err.numberRange',
  'Invalid value': 'err.invalidValue',
  'Request too large': 'err.tooLarge',
};

/** Turn an API/network error into text in the current language. Unknown server messages are shown as-is. */
export function errMsg(e: any): string {
  if (!e) return '';
  const msg: string = typeof e === 'string' ? e : e.message ?? '';
  if (API_ERRORS[msg]) return tr(API_ERRORS[msg]);
  const m = /^Request failed \((\d+)\)$/.exec(msg);
  if (m) return tr('err.requestFailed', { n: m[1] });
  if (e instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(msg)) return tr('err.network');
  if (Array.isArray(e?.body?.issues)) return tr('err.invalid');
  return msg;
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: typeof tr };
const I18nCtx = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: tr });
export const useT = () => useContext(I18nCtx);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);
  const setLang = useCallback((l: Lang) => {
    current = l;
    document.documentElement.lang = l;
    try { localStorage.setItem(STORE, l); } catch { /* storage blocked: language just won't persist */ }
    setLangState(l);
  }, []);
  const value = useMemo(() => ({ lang, setLang, t: tr }), [lang, setLang]);
  // Keyed so the whole tree re-renders in the new language (pages read format helpers that use the module-level language).
  return <I18nCtx.Provider value={value}><Fragment key={lang}>{children}</Fragment></I18nCtx.Provider>;
}

/** Small EN | Chichewa toggle. */
export function LangToggle({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useT();
  return (
    <div className={`lang-toggle ${className}`} role="group" aria-label={t('login.langLabel')}>
      <button type="button" lang="en" aria-pressed={lang === 'en'} className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
      <button type="button" lang="ny" aria-pressed={lang === 'ny'} className={lang === 'ny' ? 'on' : ''} onClick={() => setLang('ny')}>Chichewa</button>
    </div>
  );
}
