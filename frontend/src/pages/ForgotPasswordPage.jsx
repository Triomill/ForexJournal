import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { api } from '../api/client.js';
import AuthLayout from '../components/auth/AuthLayout.jsx';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setStatusMessage('');
    setSubmitting(true);
    try {
      const res = await api.auth.forgotPassword({ email: email.trim() });
      setDeliveryInfo(res?.data?.emailDelivery || null);
      setStatusMessage(
        res?.data?.message ||
          'If an account exists for that email, a password reset link has been sent.'
      );
    } catch (err) {
      setError(err.message || 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your registered email address and we will send you a secure recovery link."
      footer={
        <Link to="/login" className="auth-inline-link">
          Back to Sign In
        </Link>
      }
    >
      <div className="form-stack">
        {error && (
          <div className="desk-alert error" role="alert">
            {error}
          </div>
        )}

        {statusMessage && (
          <div
            className={`desk-alert ${deliveryInfo?.configured === false ? 'warning' : 'success'}`}
            role="status"
          >
            <MailCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{statusMessage}</span>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="forgot-email">Email address</label>
            <input
              id="forgot-email"
              className="input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Sending recovery link…' : 'Send Recovery Link'}
          </button>
        </form>

        <div style={{ textAlign: 'center', fontSize: '0.78rem' }} className="muted">
          Already have a recovery token?{' '}
          <Link to="/reset-password" className="auth-inline-link">
            Enter recovery token
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
