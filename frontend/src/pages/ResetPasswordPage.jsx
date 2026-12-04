import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client.js';
import AuthLayout from '../components/auth/AuthLayout.jsx';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlToken = searchParams.get('token') || '';

  const [token, setToken] = useState(urlToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  const checks = useMemo(
    () => ({
      length: newPassword.length >= 8 && newPassword.length <= 128,
      upperLower: /[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword),
      number: /\d/.test(newPassword),
      matches: Boolean(newPassword) && newPassword === confirmPassword,
    }),
    [newPassword, confirmPassword]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!token.trim()) {
      setError('A valid password reset token is required.');
      return;
    }
    if (!checks.length || !checks.upperLower || !checks.number) {
      setError('Password must be 8–128 characters and include uppercase, lowercase, and a number.');
      return;
    }
    if (!checks.matches) {
      setError('Password confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.resetPassword({
        token: token.trim(),
        newPassword,
      });
      setDone(true);
    } catch (err) {
      setError(err.message || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={done ? 'Password updated' : 'Set a new password'}
      subtitle={
        done
          ? 'Your password has been changed and all previous sessions have been signed out.'
          : 'Choose a strong new password for your account.'
      }
      footer={
        <Link to="/login" className="auth-inline-link">
          Return to Sign In
        </Link>
      }
    >
      {done ? (
        <div className="form-stack">
          <div className="desk-alert success" role="status">
            Your password has been reset successfully.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() =>
              navigate('/login', {
                replace: true,
                state: { statusMessage: 'Password updated. Please sign in with your new password.' },
              })
            }
          >
            Continue to Sign In
          </button>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleSubmit}>
          {error && (
            <div className="desk-alert error" role="alert">
              {error}
            </div>
          )}

          {!urlToken && (
            <div className="field">
              <label htmlFor="reset-token">Recovery token</label>
              <input
                id="reset-token"
                className="input mono-num"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste your recovery token"
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="reset-new-pw">New password</label>
            <div className="auth-pw-wrap">
              <input
                id="reset-new-pw"
                className="input"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                className="auth-pw-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>

            {newPassword && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.72rem', marginTop: 6 }}>
                <span className={checks.length ? 'tone-pos' : 'muted'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Check size={11} /> 8+ chars
                </span>
                <span className={checks.upperLower ? 'tone-pos' : 'muted'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Check size={11} /> Upper &amp; lower
                </span>
                <span className={checks.number ? 'tone-pos' : 'muted'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Check size={11} /> Number
                </span>
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="reset-confirm-pw">Confirm new password</label>
            <input
              id="reset-confirm-pw"
              className="input"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Updating password…' : 'Update Password'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
