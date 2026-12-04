import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { MailCheck, RefreshCw } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyEmail, refreshSession } = useAuth();

  const urlToken = searchParams.get('token') || '';
  const purpose = searchParams.get('purpose') || 'verify_email';
  const initialEmail = location.state?.email || searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [deliveryInfo, setDeliveryInfo] = useState(location.state?.emailDelivery || null);
  const [verifying, setVerifying] = useState(Boolean(urlToken));
  const [resending, setResending] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!urlToken) return undefined;
    let active = true;

    async function runTokenVerification() {
      setVerifying(true);
      setError(null);
      try {
        if (purpose === 'change_email') {
          await api.auth.confirmEmailChangeToken({ token: urlToken });
          await refreshSession().catch(() => null);
          if (!active) return;
          setStatusMessage('Your new email address has been verified and updated.');
        } else {
          await verifyEmail({ token: urlToken });
          if (!active) return;
          navigate('/dashboard', { replace: true });
        }
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Verification link is invalid or has expired.');
      } finally {
        if (active) setVerifying(false);
      }
    }

    runTokenVerification();
    return () => {
      active = false;
    };
  }, [urlToken, purpose, verifyEmail, refreshSession, navigate]);

  async function handleCodeSubmit(e) {
    e.preventDefault();
    setError(null);
    setStatusMessage('');
    setVerifying(true);
    try {
      await verifyEmail({ email: email.trim(), code: code.trim() });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError('Enter your email address to resend the verification email.');
      return;
    }
    setError(null);
    setStatusMessage('');
    setResending(true);
    try {
      const res = await api.auth.resendVerification({ email: email.trim() });
      const delivery = res?.data?.emailDelivery || null;
      setDeliveryInfo(delivery);
      if (res?.data?.alreadyVerified) {
        setStatusMessage('This email address is already verified. You can sign in now.');
      } else if (delivery?.configured === false) {
        setStatusMessage(
          'Email delivery is not configured on this server yet. Configure SMTP or Resend in backend/.env to send verification emails.'
        );
      } else if (delivery?.sent) {
        setStatusMessage('A fresh verification email and 6-digit code have been sent.');
      } else {
        setStatusMessage('Unable to send verification email right now. Please check server email configuration.');
      }
    } catch (err) {
      setError(err.message || 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  }

  const emailNotConfigured = deliveryInfo && deliveryInfo.configured === false;

  return (
    <AuthLayout
      title={purpose === 'change_email' ? 'Verify your new email' : 'Verify your email'}
      subtitle={
        purpose === 'change_email'
          ? 'Confirming your updated email address.'
          : 'Confirm your email address to activate your account and sign in.'
      }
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
          <div className={`desk-alert ${emailNotConfigured ? 'warning' : 'success'}`} role="status">
            <MailCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{statusMessage}</span>
          </div>
        )}

        {!statusMessage && emailNotConfigured && (
          <div className="desk-alert warning" role="status">
            <span>
              Your account was created, but outbound email delivery is not configured on this server (missing SMTP or Resend settings in <code>backend/.env</code>), so no verification email was sent.
            </span>
          </div>
        )}

        {!statusMessage && !emailNotConfigured && !urlToken && (
          <div className="desk-alert info" role="status">
            <MailCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              Check your inbox for a verification link or enter the 6-digit code below.
            </span>
          </div>
        )}

        {verifying && urlToken ? (
          <p className="muted" style={{ textAlign: 'center', fontSize: '0.88rem', padding: '16px 0' }}>
            Verifying your email address…
          </p>
        ) : purpose === 'change_email' && statusMessage ? (
          <Link to="/settings?tab=security" className="btn btn-primary" style={{ width: '100%' }}>
            Go to Account &amp; Security
          </Link>
        ) : (
          <form className="form-stack" onSubmit={handleCodeSubmit}>
            <div className="field">
              <label htmlFor="verify-email-input">Email address</label>
              <input
                id="verify-email-input"
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>

            <div className="field">
              <label htmlFor="verify-code-input">6-digit verification code</label>
              <input
                id="verify-code-input"
                className="input mono-num"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={verifying}>
              {verifying ? 'Verifying…' : 'Verify & Continue'}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={handleResend}
              disabled={resending}
            >
              <RefreshCw size={13} />
              <span>{resending ? 'Sending…' : 'Resend Verification Email'}</span>
            </button>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}
