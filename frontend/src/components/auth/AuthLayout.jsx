import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { MeridianEmblem } from '../illustrations/DeskIllustrations.jsx';

export default function AuthLayout({ title, subtitle, children, footer, maxWidth = 440 }) {
  return (
    <main className="auth-saas-page">
      <header className="auth-saas-header">
        <Link to="/" className="desk-brand" style={{ textDecoration: 'none' }}>
          <MeridianEmblem size={28} />
          <span className="desk-brand-wordmark">
            <span className="desk-brand-label">Forex Journal</span>
            <span className="desk-brand-sub">Trading Performance &amp; Risk</span>
          </span>
        </Link>

        <Link
          to="/"
          className="btn btn-ghost btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <ArrowLeft size={14} />
          <span>Back to Home</span>
        </Link>
      </header>

      <section className="auth-saas-center">
        <div className="auth-saas-card" style={{ maxWidth }}>
          <div className="auth-saas-head">
            <h1 className="auth-saas-title">{title}</h1>
            {subtitle && <p className="auth-saas-subtitle">{subtitle}</p>}
          </div>

          {children}

          {footer && <div className="auth-saas-footer">{footer}</div>}
        </div>
      </section>
    </main>
  );
}
