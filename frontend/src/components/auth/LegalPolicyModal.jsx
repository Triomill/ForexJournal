import { X } from 'lucide-react';

export default function LegalPolicyModal({ type, onClose }) {
  if (!type) return null;
  const isTerms = type === 'terms';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isTerms ? 'Terms of Service' : 'Privacy Policy'}
      onClick={onClose}
    >
      <div
        className="panel panel-pad"
        style={{ maxWidth: 560, width: '100%', maxHeight: '82vh', display: 'flex', flexDirection: 'column', gap: 14 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.1rem', margin: 0 }}>
            {isTerms ? 'Terms of Service' : 'Privacy Policy'}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', fontSize: '0.84rem', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 12 }} className="muted">
          {isTerms ? (
            <>
              <p>
                <strong style={{ color: 'var(--text-primary)' }}>1. Journaling &amp; Analytics Tool:</strong>{' '}
                Forex Journal provides trade logging, account performance analytics, and risk tracking for personal recordkeeping. It does not provide financial advice, brokerage execution, or investment recommendations.
              </p>
              <p>
                <strong style={{ color: 'var(--text-primary)' }}>2. Account Accuracy &amp; Responsibility:</strong>{' '}
                You are responsible for maintaining the confidentiality of your credentials and verifying live balances, margin requirements, and prop firm rules directly with your broker or funding provider.
              </p>
              <p>
                <strong style={{ color: 'var(--text-primary)' }}>3. Data Portability &amp; Termination:</strong>{' '}
                You retain ownership of your trade logs, journals, and uploaded attachments. You may export your records or permanently delete your account at any time in Account &amp; Security settings.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong style={{ color: 'var(--text-primary)' }}>1. Information We Collect:</strong>{' '}
                We store the profile details you provide (name, email, avatar, preferences) and the trading records you log. When you sign in with Google, we receive your verified Google ID, name, email, and profile picture.
              </p>
              <p>
                <strong style={{ color: 'var(--text-primary)' }}>2. How Data Is Used:</strong>{' '}
                Your data is used strictly to operate your trading journal workspace, authenticate sessions securely, and send verification or password recovery emails you request. We do not sell your data or embed third-party ad trackers.
              </p>
              <p>
                <strong style={{ color: 'var(--text-primary)' }}>3. Account Isolation &amp; Deletion:</strong>{' '}
                Every trading account, trade, and attachment is scoped strictly to your user account. Deleting your account in settings permanently removes your user record and associated data.
              </p>
            </>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
