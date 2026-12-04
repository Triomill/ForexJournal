import { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  SYMBOL_CATEGORIES,
  filterSymbolsCatalog,
  findSymbolMeta,
  normalizeSymbolKey,
} from '../config/symbolsCatalog.js';
import SymbolIcon from './SymbolIcon.jsx';

export default function SymbolPicker({
  id = undefined,
  value = '',
  onChange,
  mode = undefined,
  multiple = false,
  clearable = false,
  placeholder = 'Select symbol (e.g., XAUUSD, EURUSD, NVDA)...',
  allowCustom = true,
  className = '',
}) {
  const isMulti = mode ? mode === 'multi' : Boolean(multiple);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [highlightIndex, setHighlightIndex] = useState(0);

  const searchInputRef = useRef(null);

  const selectedList = useMemo(() => {
    if (isMulti) {
      return Array.isArray(value) ? value.filter(Boolean) : [];
    }
    return value ? [String(value)] : [];
  }, [isMulti, value]);

  const filteredItems = useMemo(
    () => filterSymbolsCatalog(query, category),
    [query, category]
  );

  const customCandidate = useMemo(() => {
    if (!allowCustom) return null;
    const trimmed = query.trim().toUpperCase();
    if (!trimmed) return null;
    const norm = normalizeSymbolKey(trimmed);
    const alreadyExists = filteredItems.some(
      (item) => normalizeSymbolKey(item.symbol) === norm
    );
    return alreadyExists ? null : trimmed;
  }, [allowCustom, query, filteredItems]);

  const totalOptionsCount = filteredItems.length + (customCandidate ? 1 : 0);

  useEffect(() => {
    if (open) {
      setHighlightIndex(0);
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 15);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    function handleEsc(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('keydown', handleEsc, true);
    };
  }, [open]);

  function isSelectedSymbol(sym) {
    const norm = normalizeSymbolKey(sym);
    return selectedList.some((s) => normalizeSymbolKey(s) === norm);
  }

  function handleSelectSymbol(sym) {
    const upper = String(sym || '').trim().toUpperCase();
    if (!upper) return;

    if (isMulti) {
      const exists = isSelectedSymbol(upper);
      const next = exists
        ? selectedList.filter((s) => normalizeSymbolKey(s) !== normalizeSymbolKey(upper))
        : [...selectedList, upper];
      onChange(next);
    } else {
      onChange(upper);
      setOpen(false);
      setQuery('');
    }
  }

  function handleRemoveChip(e, sym) {
    e.stopPropagation();
    if (isMulti) {
      onChange(selectedList.filter((s) => normalizeSymbolKey(s) !== normalizeSymbolKey(sym)));
    } else {
      onChange('');
    }
  }

  function handleSearchKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (totalOptionsCount > 0) {
        setHighlightIndex((prev) => (prev + 1) % totalOptionsCount);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (totalOptionsCount > 0) {
        setHighlightIndex((prev) => (prev - 1 + totalOptionsCount) % totalOptionsCount);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIndex < filteredItems.length) {
        handleSelectSymbol(filteredItems[highlightIndex].symbol);
      } else if (customCandidate) {
        handleSelectSymbol(customCandidate);
      }
    }
  }

  const singleMeta = !isMulti && value ? findSymbolMeta(value) : null;

  return (
    <div className={`sym-picker ${className}`.trim()}>
      {/* Clean Dark Trigger Box */}
      {isMulti ? (
        <div
          id={id}
          role="button"
          tabIndex={0}
          className={`sym-picker-trigger sym-picker-multi ${open ? 'open' : ''}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOpen(true);
            }
          }}
        >
          <div className="sym-picker-chips">
            {selectedList.length === 0 ? (
              <span className="sym-picker-placeholder">{placeholder}</span>
            ) : (
              selectedList.map((sym) => (
                <span key={sym} className="sym-picker-chip">
                  <SymbolIcon symbol={sym} size={16} />
                  <span>{sym}</span>
                  <button
                    type="button"
                    className="sym-picker-chip-x"
                    aria-label={`Remove ${sym}`}
                    onClick={(e) => handleRemoveChip(e, sym)}
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>
          <span className="sym-picker-caret" aria-hidden="true">
            ▾
          </span>
        </div>
      ) : (
        <button
          id={id}
          type="button"
          className={`sym-picker-trigger ${open ? 'open' : ''}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <span className="sym-picker-val-wrap">
            {value ? (
              <>
                <SymbolIcon symbol={value} size={22} />
                <span className="sym-picker-val-sym">{value}</span>
                {singleMeta && singleMeta.name !== value && (
                  <span className="sym-picker-val-name">{singleMeta.name}</span>
                )}
              </>
            ) : (
              <span className="sym-picker-placeholder">{placeholder}</span>
            )}
          </span>

          <span className="sym-picker-actions">
            {clearable && value && (
              <span
                role="button"
                tabIndex={0}
                className="sym-picker-clear"
                aria-label="Clear selected symbol"
                onClick={(e) => handleRemoveChip(e, value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleRemoveChip(e, value);
                  }
                }}
              >
                ×
              </span>
            )}
            <span className="sym-picker-caret" aria-hidden="true">
              ▾
            </span>
          </span>
        </button>
      )}

      {/* TradingView-style Symbol Search Modal */}
      {open && (
        <div
          className="modal-backdrop sym-search-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Symbol Search"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div
            className="modal-panel sym-search-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="sym-search-header">
              <h2 className="sym-search-title">Symbol Search</h2>
              <button
                type="button"
                className="ticket-close-btn"
                onClick={() => setOpen(false)}
                aria-label="Close Symbol Search"
              >
                ×
              </button>
            </div>

            {/* Full-Width Live Search Input */}
            <div className="sym-picker-search-wrap">
              <svg
                className="sym-picker-search-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                ref={searchInputRef}
                type="text"
                className="sym-picker-search-input"
                placeholder="Search symbol or name (e.g. Gold, XAUUSD, BTCUSDT, NVDA)..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
              />
              {query && (
                <button
                  type="button"
                  className="sym-picker-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                >
                  ×
                </button>
              )}
            </div>

            {/* 5 Category Filter Pills: All | Forex | Indices | Crypto | Stocks */}
            <div className="sym-picker-tabs" role="tablist" aria-label="Asset categories">
              {SYMBOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={category === cat.id}
                  className={`sym-picker-tab ${category === cat.id ? 'active' : ''}`}
                  onClick={() => {
                    setCategory(cat.id);
                    setHighlightIndex(0);
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Scrollable Instrument List */}
            <div className="sym-picker-list" role="listbox">
              {filteredItems.map((item, idx) => {
                const selected = isSelectedSymbol(item.symbol);
                const highlighted = idx === highlightIndex;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`sym-picker-row ${selected ? 'selected' : ''} ${
                      highlighted ? 'highlighted' : ''
                    }`}
                    onMouseEnter={() => setHighlightIndex(idx)}
                    onClick={() => handleSelectSymbol(item.symbol)}
                  >
                    <span className="sym-picker-row-left">
                      <SymbolIcon symbol={item.symbol} size={28} />
                      <span className="sym-picker-row-text">
                        <strong className="sym-picker-row-sym">{item.symbol}</strong>
                        <span className="sym-picker-row-name">
                          {item.name.toUpperCase()}
                        </span>
                      </span>
                    </span>
                    {isMulti && selected && (
                      <span className="sym-picker-row-right">
                        <span className="sym-picker-check" aria-hidden="true">
                          <Check size={13} strokeWidth={2.5} />
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}

              {customCandidate && (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  className={`sym-picker-row sym-picker-custom ${
                    highlightIndex === filteredItems.length ? 'highlighted' : ''
                  }`}
                  onMouseEnter={() => setHighlightIndex(filteredItems.length)}
                  onClick={() => handleSelectSymbol(customCandidate)}
                >
                  <span className="sym-picker-row-left">
                    <SymbolIcon symbol={customCandidate} size={28} />
                    <span className="sym-picker-row-text">
                      <strong className="sym-picker-row-sym">
                        + Use custom symbol: {customCandidate}
                      </strong>
                      <span className="sym-picker-row-name">CUSTOM INSTRUMENT</span>
                    </span>
                  </span>
                </button>
              )}

              {totalOptionsCount === 0 && (
                <div className="sym-picker-empty">
                  No symbols match &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>

            {/* Footer for Multi-Select Mode */}
            {isMulti && (
              <div className="sym-search-footer">
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  {selectedList.length} selected
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setOpen(false)}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
