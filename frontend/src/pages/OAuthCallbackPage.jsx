import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';

export default function OAuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const rawNext = searchParams.get('next') || '/dashboard';
    const nextRoute = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

    refreshSession()
      .then((user) => {
        if (!active) return;
        if (user) {
          navigate(nextRoute, { replace: true });
        } else {
          setError('Unable to establish your session after Google sign-in.');
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to complete Google sign-in.');
      });

    return () => {
      active = false;
    };
  }, [refreshSession, navigate, searchParams]);

  return (
    <AuthLayout
      title={error ? 'Sign-in issue' : 'Completing sign-in'}
      subtitle={error ? 'We could not finish signing you in with Google.' : 'Verifying your session…'}
      footer={
        error ? (
          <Link to="/login" className="auth-inline-link">
            Back to Sign In
          </Link>
        ) : null
      }
    >
      {error ? (
        <div className="desk-alert error" role="alert">
          {error}
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '18px 0' }}>
          <div className="fx-route-spinner" aria-hidden="true" />
        </div>
      )}
    </AuthLayout>
  );
}
