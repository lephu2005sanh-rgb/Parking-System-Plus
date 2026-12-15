// Dropdown tự vẽ thay cho <select> của hệ điều hành — dùng y như <select>:
//   <Dropdown value={v} onChange={(e) => set(e.target.value)}><option value="a">A</option>…</Dropdown>
// onChange nhận object giống event ({ target: { name, value } }) nên các handler cũ giữ nguyên.
import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";

function textOf(node) {
  if (node == null || node === false || node === true) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf(node.props.children);
  return "";
}

// Gom mọi <option> (kể cả trong mảng / Fragment / <optgroup>) thành danh sách phẳng.
function collect(children, out = [], group = "") {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) return collect(child.props.children, out, group);
    if (child.type === "optgroup") return collect(child.props.children, out, child.props.label || "");
    if (child.type === "option") {
      const label = textOf(child.props.children);
      out.push({
        value: String(child.props.value ?? label),
        label,
        disabled: !!child.props.disabled,
        group,
      });
    }
    return undefined;
  });
  return out;
}

const SEARCH_AT = 9;

export default function Dropdown({
  value,
  defaultValue,
  onChange,
  children,
  name,
  id,
  disabled = false,
  className = "",
  style,
  placeholder = "Chọn…",
  "aria-label": ariaLabel,
  required,
}) {
  const options = useMemo(() => collect(children), [children]);
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = String(value ?? inner ?? "");
  // Giống <select>: giá trị không khớp mục nào thì hiển thị mục đầu tiên.
  const selected = options.find((o) => o.value === current) || options[0] || null;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const listRef = useRef(null);
  const searchRef = useRef(null);
  const listId = useId();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  function place() {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const want = Math.min(320, options.length * 38 + (options.length >= SEARCH_AT ? 52 : 0) + 12);
    const up = below < want + 12 && r.top > below;
    setPos({
      left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 200) - 8)),
      width: Math.max(r.width, 200),
      top: up ? undefined : r.bottom + 6,
      bottom: up ? window.innerHeight - r.top + 6 : undefined,
      maxHeight: Math.max(160, (up ? r.top : below) - 18),
    });
  }

  function openMenu() {
    if (disabled) return;
    place();
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === selected?.value)));
    setOpen(true);
  }

  function close(focusBack = true) {
    setOpen(false);
    if (focusBack) btnRef.current?.focus();
  }

  function choose(opt) {
    if (!opt || opt.disabled) return;
    if (value == null) setInner(opt.value);
    if (opt.value !== current) onChange?.({ target: { name, value: opt.value, id }, currentTarget: { name, value: opt.value } });
    close();
  }

  // Bấm ra ngoài / cuộn / đổi kích thước → đóng hoặc đặt lại vị trí.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      close(false);
    };
    const onScroll = (e) => {
      if (popRef.current?.contains(e.target)) return;
      place();
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  });

  useEffect(() => {
    if (open && options.length >= SEARCH_AT) searchRef.current?.focus();
  }, [open, options.length]);

  useLayoutEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function move(step) {
    if (!shown.length) return;
    let i = active;
    for (let n = 0; n < shown.length; n += 1) {
      i = (i + step + shown.length) % shown.length;
      if (!shown[i].disabled) break;
    }
    setActive(i);
  }

  function onKey(e) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(shown.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); choose(shown[active]); }
    else if (e.key === "Tab") close(false);
  }

  const label = selected?.label || placeholder;
  const isPlaceholder = !selected || selected.value === "";

  return (
    <>
      <button
        ref={btnRef}
        id={id}
        type="button"
        className={`ad-dd ${open ? "open" : ""} ${isPlaceholder ? "is-empty" : ""} ${className}`}
        style={style}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKey}
      >
        <span className="ad-dd-label">{label}</span>
        <ChevronDown size={16} className="ad-dd-caret" aria-hidden="true" />
      </button>
      {name && <input type="hidden" name={name} value={current} />}

      {open && pos && createPortal(
        <div
          ref={popRef}
          className="ad-scope ad-dd-pop"
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: Math.min(340, pos.maxHeight) }}
          onKeyDown={onKey}
        >
          {options.length >= SEARCH_AT && (
            <div className="ad-dd-search">
              <Search size={14} />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                placeholder="Tìm…"
                aria-label="Tìm trong danh sách"
              />
            </div>
          )}
          <div ref={listRef} id={listId} role="listbox" className="ad-dd-list" aria-label={ariaLabel}>
            {shown.length === 0 && <div className="ad-dd-empty">Không có mục phù hợp</div>}
            {shown.map((o, i) => {
              const showGroup = o.group && (i === 0 || shown[i - 1].group !== o.group);
              const isSel = o.value === selected?.value;
              return (
                <Fragment key={`${o.group}|${o.value}|${i}`}>
                  {showGroup && <div className="ad-dd-group">{o.group}</div>}
                  <div
                    role="option"
                    data-idx={i}
                    aria-selected={isSel}
                    aria-disabled={o.disabled || undefined}
                    className={`ad-dd-opt ${isSel ? "sel" : ""} ${i === active ? "act" : ""} ${o.disabled ? "dis" : ""} ${o.value === "" ? "muted" : ""}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o)}
                  >
                    <span>{o.label}</span>
                    {isSel && <Check size={15} />}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
