import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import GoogleAuthButton from '../components/auth/GoogleAuthButton.jsx';

export default function LoginPage() {
  const { login, startDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [statusMessage, setStatusMessage] = useState(location.state?.statusMessage || null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const authError = searchParams.get('auth_error');
    const authMessage = searchParams.get('auth_message');
    if (authError || authMessage) {
      setError(authMessage || 'Authentication could not be completed. Please try again.');
    }
  }, [searchParams]);

  async function handleLaunchDemo() {
    setError(null);
    setStatusMessage(null);
    setNeedsVerification(false);
    setLaunchingDemo(true);
    try {
      const loggedIn = await startDemo(false);
      const customTarget = loggedIn?.preferences?.defaultLandingRoute;
      navigate(customTarget || '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLaunchingDemo(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setNeedsVerification(false);
    setSubmitting(true);

    try {
      const loggedIn = await login({ email: email.trim(), password, rememberMe });
      const customTarget = location.state?.from?.pathname
        ? redirectTo
        : loggedIn?.preferences?.rememberLastRoute && localStorage.getItem('fj_last_route')
          ? localStorage.getItem('fj_last_route')
          : loggedIn?.preferences?.defaultLandingRoute || '/dashboard';
      navigate(customTarget, { replace: true });
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true);
      }
      setError(err.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Sign in to your account"
      subtitle="Access your trading accounts, execution log, and performance analytics."
      footer={
        <>
          <span>Don&apos;t have an account?</span>{' '}
          <Link to="/register" className="auth-inline-link">
            Create an account
          </Link>
        </>
      }
    >
      <div className="form-stack">
        {error && (
          <div className="desk-alert error" role="alert">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span>{error}</span>
              {needsVerification && (
                <Link
                  to={`/verify-email?email=${encodeURIComponent(email.trim())}`}
                  style={{ fontWeight: 600, fontSize: '0.78rem', textDecoration: 'underline' }}
                >
                  Verify your email address →
                </Link>
              )}
            </div>
          </div>
        )}
        {statusMessage && (
          <div className="desk-alert success" role="status">
            {statusMessage}
          </div>
        )}

        <GoogleAuthButton
          label="Continue with Google"
          rememberMe={rememberMe}
          next={redirectTo}
          disabled={submitting || launchingDemo}
          onUnavailable={(msg) => setError(msg)}
        />

        <div className="auth-divider">
          <span>or sign in with email</span>
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="login-password">Password</label>
              <Link to="/forgot-password" className="auth-inline-link" style={{ fontSize: '0.76rem' }}>
                Forgot password?
              </Link>
            </div>
            <div className="auth-pw-wrap">
              <input
                id="login-password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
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
          </div>

          <label className="auth-checkbox-row" htmlFor="login-remember">
            <input
              id="login-remember"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Remember me on this device</span>
          </label>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting || launchingDemo}
          >
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: '100%' }}
          onClick={handleLaunchDemo}
          disabled={submitting || launchingDemo}
        >
          <Play size={13} aria-hidden="true" />
          <span>{launchingDemo ? 'Launching Demo…' : 'Try Demo Workspace'}</span>
        </button>
      </div>
    </AuthLayout>
  );
}
