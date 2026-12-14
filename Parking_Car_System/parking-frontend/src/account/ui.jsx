import { useEffect, useId, useRef, useState } from 'react';

// Mảnh giao diện nhỏ dùng chung cho các mục của trang Tài khoản.

const ICONS = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5',
  trips: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  pay: 'M3 7h18v10H3zM3 10.5h18M7 14.5h3',
  car: 'M5 16.5h14M6.5 16.5V19M17.5 16.5V19M4 16.5v-4l2-5h12l2 5v4M7.5 13h.01M16.5 13h.01',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4h4',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14m0 3h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 2h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  map: 'm9 4-6 2.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13.5m6-11v13.5',
};

export function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Tag({ tone = 'muted', children }) {
  return <span className={`ac-tag ${tone}`}>{children}</span>;
}

export function Empty({ title, children, action }) {
  return (
    <div className="ac-empty">
      <b>{title}</b>
      {children}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function Skeleton({ rows = 3 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="ac-skel" />)}
    </div>
  );
}

export function Head({ eyebrow, title, sub, children }) {
  return (
    <header className="ac-head">
      <div>
        {eyebrow && <div className="ac-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  );
}

/** Lỗi tải một nguồn dữ liệu → dòng báo + nút thử lại (không làm hỏng cả trang). */
export function LoadError({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="ac-note bad" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
      <span>{error?.response?.data?.message || 'Không tải được dữ liệu.'}</span>
      {onRetry && <button type="button" className="ac-link" onClick={onRetry}>Thử lại</button>}
    </div>
  );
}

const Chevron = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
);
const Check = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

/**
 * Dropdown cùng tông (thay <select> gốc): nút + danh sách nổi, đủ bàn phím (↑ ↓ Home End Enter Esc, gõ chữ để nhảy),
 * tự lật lên khi sát đáy màn hình. options: [{ value, label, hint? }].
 */
export function Select({ value, options, onChange, placeholder = 'Chọn…', disabled = false, id, 'aria-label': ariaLabel }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [up, setUp] = useState(false);
  const root = useRef(null);
  const list = useRef(null);
  const listId = useId();
  const typed = useRef({ text: '', at: 0 });
  const idx = options.findIndex((o) => String(o.value) === String(value));
  const current = options[idx];

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  // Giữ mục đang trỏ trong tầm nhìn khi danh sách dài (vd. năm sinh).
  useEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => {
    const r = root.current?.getBoundingClientRect();
    setUp(!!r && window.innerHeight - r.bottom < 280 && r.top > 280);
    setActive(Math.max(idx, 0));
    setOpen(true);
  };
  const pick = (o) => { onChange(o.value); setOpen(false); };
  const move = (next) => setActive(Math.max(0, Math.min(options.length - 1, next)));

  const onKey = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); move(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); move(0); }
    else if (e.key === 'End') { e.preventDefault(); move(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (options[active]) pick(options[active]); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => String(o.label).toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    }
  };

  return (
    <div className="ac-select" ref={root}>
      <button type="button" id={id} className="ac-input ac-select-btn" disabled={disabled} aria-label={ariaLabel}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}>
        <span className={current ? undefined : 'ph'}>{current ? current.label : placeholder}</span>
        <Chevron />
      </button>
      {open && (
        <ul ref={list} id={listId} role="listbox" className={`ac-select-list${up ? ' up' : ''}`}>
          {options.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={i === idx} className={i === active ? 'active' : undefined}
              onPointerEnter={() => setActive(i)} onClick={() => pick(o)}>
              <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
              {i === idx && <Check />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const pad = (n) => String(n).padStart(2, '0');

/** Chọn ngày bằng 3 dropdown ngày / tháng / năm (value 'YYYY-MM-DD' hoặc ''), thay ô date gốc mm/dd/yyyy. */
export function DateSelect({ value, onChange, fromYear = 1940, toYear = new Date().getFullYear() }) {
  const [y = '', m = '', d = ''] = value ? value.split('-') : [];
  const [draft, setDraft] = useState({ y, m, d });
  const cur = value ? { y, m, d } : draft;
  const daysIn = cur.y && cur.m ? new Date(Number(cur.y), Number(cur.m), 0).getDate() : 31;
  const set = (k) => (v) => {
    const next = { ...cur, [k]: v };
    if (next.d && Number(next.d) > (next.y && next.m ? new Date(Number(next.y), Number(next.m), 0).getDate() : 31)) next.d = '';
    setDraft(next);
    onChange(next.y && next.m && next.d ? `${next.y}-${next.m}-${next.d}` : '');
  };
  const range = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a < b ? a + i : a - i));
  return (
    <div className="ac-date">
      <Select aria-label="Ngày" placeholder="Ngày" value={cur.d} onChange={set('d')} options={range(1, daysIn).map((n) => ({ value: pad(n), label: String(n) }))} />
      <Select aria-label="Tháng" placeholder="Tháng" value={cur.m} onChange={set('m')} options={range(1, 12).map((n) => ({ value: pad(n), label: `Tháng ${n}` }))} />
      <Select aria-label="Năm" placeholder="Năm" value={cur.y} onChange={set('y')} options={range(toYear, fromYear).map((n) => ({ value: String(n), label: String(n) }))} />
    </div>
  );
}
