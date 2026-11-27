import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useT } from '../i18n';
import { Header, LoadMore, LoadState, MemberRow, usePaged } from '../ui';

const FILTERS = [['', 'status.all'], ['active', 'status.active'], ['expiring', 'status.expiring'], ['expired', 'status.expired'], ['owing', 'status.owing'], ['frozen', 'status.frozen'], ['archived', 'status.archived']] as const;

export default function Members() {
  const { t: tt } = useT();
  const [sp, setSp] = useSearchParams();
  const filter = sp.get('filter') ?? '';
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
  const list = usePaged(`/members?q=${encodeURIComponent(dq)}&filter=${filter}`, 'members');
  return (
    <>
      <Header title={tt('members.title')} action={<Link to="/members/new" className="btn primary small">{tt('members.add')}</Link>} />
      <input className="search" type="search" aria-label={tt('members.search')} autoComplete="off" placeholder={tt('members.placeholder')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips" role="group" aria-label={tt('members.filter')}>
        {FILTERS.map(([v, l]) => (
          <button key={v} className={`fchip ${filter === v ? 'on' : ''}`} aria-pressed={filter === v} onClick={() => setSp(v ? { filter: v } : {})}>{tt(l)}</button>
        ))}
      </div>
      <LoadState q={list} empty={list.items.length === 0} emptyText={tt('members.none')}>
        <div className="list">
          {list.items.map((m: any) => <MemberRow key={m.id} m={m} to={`/members/${m.id}`} />)}
        </div>
        <LoadMore p={list} />
      </LoadState>
    </>
  );
}
