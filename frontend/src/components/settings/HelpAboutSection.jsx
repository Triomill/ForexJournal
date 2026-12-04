import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, Cpu, FileText, Sparkles } from 'lucide-react';

const DOC_FAQS = [
  {
    q: 'Why do accounts never merge different currencies automatically?',
    a: 'Each currency is tracked separately so USD, EUR, or GBP returns are never distorted by arbitrary exchange rate conversions.',
  },
  {
    q: 'Does changing my timezone affect recorded trade timestamps?',
    a: 'No. Updating your display timezone or 12h/24h format only changes how clocks and summaries appear in the interface. Stored execution timestamps are never modified.',
  },
  {
    q: 'Where do I configure drawdown limits, daily loss caps, and strategy rules?',
    a: 'Risk limits belong to each trading account under Accounts (/accounts) and Prop Accounts (/prop-tracker). Strategy checklists live inside Strategies (/strategies).',
  },
  {
    q: 'How are CSV and PDF exports protected?',
    a: 'CSV exports sanitize spreadsheet formula prefixes (=, +, -, @) and PDF statements are generated directly on the server from your recorded ledger.',
  },
];

const CHANGELOG = [
  {
    ver: 'v0.1.0 · Application Release',
    notes: [
      'Website Settings separated cleanly from trading-account risk limits and strategy rules.',
      'Added coordinated Light & Dark themes, typography/density controls, High Contrast & Color-Blind modes.',
      'Added Google Sign-In, email verification, password recovery, profile photo cropping, IANA timezones, and JSON/CSV/PDF exports.',
    ],
  },
];

export default function HelpAboutSection({ highlightedKey }) {
  const [health, setHealth] = useState(null);
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((r) => r.json())
      .then((res) => {
        if (!cancelled) setHealth(res?.data || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Application Build & Health Telemetry */}
      <section
        className={`vset-dossier fx-zone-navy fx-grain ${highlightedKey === 'about-info' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="about-info"
      >
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--zone-navy-muted)' }}>
            Platform Build &amp; Documentation
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.35rem', color: '#faf8f3', marginTop: 4 }}>
            Forex Trading Journal · v0.1.0
          </h2>
          <p style={{ fontSize: '0.78rem', color: 'var(--zone-navy-muted)', marginTop: 4 }}>
            Multi-account Forex trading journal, prop evaluation tracker, and performance analytics.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="tag" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.2)', color: '#faf8f3' }}>
            <Cpu size={11} />
            <span>{health?.database?.connected ? 'Service Online' : 'Local Session'}</span>
          </span>
          {typeof health?.uptimeSeconds === 'number' && (
            <span className="tag mono-num" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.2)', color: '#faf8f3' }}>
              Uptime {Math.floor(health.uptimeSeconds / 60)}m
            </span>
          )}
        </div>
      </section>

      {/* FAQs Accordion */}
      <section className="vset-panel">
        <div className="vset-panel-head">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <BookOpen size={15} style={{ color: 'var(--mod-prop)' }} />
            <span>Documentation &amp; Frequently Asked Questions</span>
          </h3>
          <p>Core platform behavior, privacy guarantees, and configuration locations.</p>
        </div>

        <div className="vset-list" style={{ marginTop: 10 }}>
          {DOC_FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '13px 4px',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontWeight: 600,
                    fontSize: '0.86rem',
                  }}
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={15}
                    className="muted"
                    style={{
                      transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 150ms ease',
                      flexShrink: 0,
                    }}
                  />
                </button>
                {expanded && (
                  <p className="muted" style={{ fontSize: '0.8rem', lineHeight: 1.58, padding: '0 4px 14px' }}>
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Release Changelog */}
      <section className="vset-panel">
        <div className="vset-panel-head">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={15} style={{ color: 'var(--accent-primary)' }} />
            <span>Changelog &amp; Policies</span>
          </h3>
          <p>Recent updates and workspace data handling commitments.</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 10 }}>
          {CHANGELOG.map((rel) => (
            <div key={rel.ver} style={{ padding: 14, borderRadius: 'var(--radius-lg)', background: 'var(--bg-surface-alt)', border: '1px solid var(--border-hairline)' }}>
              <strong style={{ fontSize: '0.86rem' }}>{rel.ver}</strong>
              <ul style={{ marginTop: 8, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {rel.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          ))}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.76rem' }} className="muted">
            <FileText size={13} />
            <span>
              Local-First Data Ownership: User records and uploaded attachments remain on your configured database instance; no third-party ad trackers are embedded.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
