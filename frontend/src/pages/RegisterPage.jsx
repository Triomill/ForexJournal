import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import GoogleAuthButton from '../components/auth/GoogleAuthButton.jsx';
import LegalPolicyModal from '../components/auth/LegalPolicyModal.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [legalModal, setLegalModal] = useState(null); // 'terms' | 'privacy' | null
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const passwordChecks = useMemo(() => {
    const length = password.length >= 8 && password.length <= 128;
    const upperLower = /[A-Z]/.test(password) && /[a-z]/.test(password);
    const number = /\d/.test(password);
    const special = /[^A-Za-z0-9]/.test(password) || password.length >= 12;
    const matches = Boolean(password) && password === confirmPassword;

    let score = 0;
    if (length) score += 1;
    if (upperLower) score += 1;
    if (number) score += 1;
    if (special) score += 1;

    const strength = !password
      ? null
      : score <= 1
        ? { label: 'Weak', pct: 25, cls: 'danger' }
        : score === 2
          ? { label: 'Fair', pct: 55, cls: 'caution' }
          : score === 3
            ? { label: 'Good', pct: 80, cls: '' }
            : { label: 'Strong', pct: 100, cls: '' };

    return { length, upperLower, number, matches, strength };
  }, [password, confirmPassword]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.');
      return;
    }
    if (!passwordChecks.length || !passwordChecks.upperLower || !passwordChecks.number) {
      setError('Password must be 8–128 characters and include uppercase, lowercase, and a number.');
      return;
    }
    if (!passwordChecks.matches) {
      setError('Password confirmation does not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        acceptedTerms: true,
      });

      if (result?.verificationRequired) {
        navigate(`/verify-email?email=${encodeURIComponent(result.user?.email || email.trim())}`, {
          replace: true,
          state: {
            email: result.user?.email || email.trim(),
            emailDelivery: result.emailDelivery || null,
          },
        });
        return;
      }

      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up your personal trading journal and track every account in one place."
      maxWidth={468}
      footer={
        <>
          <span>Already have an account?</span>{' '}
          <Link to="/login" className="auth-inline-link">
            Sign in
          </Link>
        </>
      }
    >
      <div className="form-stack">
        {error && (
          <div className="desk-alert error" role="alert">
            {error}
          </div>
        )}

        <GoogleAuthButton
          label="Continue with Google"
          next="/dashboard"
          disabled={submitting}
          onUnavailable={(msg) => setError(msg)}
        />

        <div className="auth-divider">
          <span>or create with email</span>
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="reg-first-name">First name</label>
              <input
                id="reg-first-name"
                className="input"
                required
                maxLength={60}
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Alex"
              />
            </div>

            <div className="field">
              <label htmlFor="reg-last-name">Last name</label>
              <input
                id="reg-last-name"
                className="input"
                required
                maxLength={60}
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Morgan"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="reg-email">Email address</label>
            <input
              id="reg-email"
              className="input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>

          <div className="field">
            <label htmlFor="reg-password">Password</label>
            <div className="auth-pw-wrap">
              <input
                id="reg-password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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

            {passwordChecks.strength && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="meter-track" style={{ flex: 1 }}>
                    <div
                      className={`meter-fill ${passwordChecks.strength.cls}`}
                      style={{ width: `${passwordChecks.strength.pct}%` }}
                    />
                  </div>
                  <span className="muted" style={{ fontSize: '0.72rem', fontWeight: 600 }}>
                    {passwordChecks.strength.label}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.72rem' }}>
                  <span className={passwordChecks.length ? 'tone-pos' : 'muted'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Check size={11} /> 8+ chars
                  </span>
                  <span className={passwordChecks.upperLower ? 'tone-pos' : 'muted'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Check size={11} /> Upper &amp; lower
                  </span>
                  <span className={passwordChecks.number ? 'tone-pos' : 'muted'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Check size={11} /> Number
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="reg-confirm-password">Confirm password</label>
            <div className="auth-pw-wrap">
              <input
                id="reg-confirm-password"
                className="input"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
              />
              <button
                type="button"
                className="auth-pw-toggle"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {confirmPassword && !passwordChecks.matches && (
              <span className="tone-neg" style={{ fontSize: '0.74rem', marginTop: 4 }}>
                Passwords do not match.
              </span>
            )}
          </div>

          <label className="auth-checkbox-row" htmlFor="reg-terms" style={{ alignItems: 'flex-start' }}>
            <input
              id="reg-terms"
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span style={{ fontSize: '0.78rem', lineHeight: 1.45 }}>
              I agree to the{' '}
              <button
                type="button"
                className="auth-text-btn"
                onClick={() => setLegalModal('terms')}
              >
                Terms of Service
              </button>{' '}
              and{' '}
              <button
                type="button"
                className="auth-text-btn"
                onClick={() => setLegalModal('privacy')}
              >
                Privacy Policy
              </button>
              .
            </span>
          </label>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Creating account…' : 'Create Account'}
          </button>
        </form>
      </div>

      <LegalPolicyModal type={legalModal} onClose={() => setLegalModal(null)} />
    </AuthLayout>
  );
}
