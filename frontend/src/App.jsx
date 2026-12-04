import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { AccountProvider } from './context/AccountContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';

const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage.jsx'));
const OAuthCallbackPage = lazy(() => import('./pages/OAuthCallbackPage.jsx'));
const DailyJournalPage = lazy(() => import('./pages/DailyJournalPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const JournalPage = lazy(() => import('./pages/JournalPage.jsx'));
const TradesPage = lazy(() => import('./pages/TradesPage.jsx'));
const StrategiesPage = lazy(() => import('./pages/StrategiesPage.jsx'));
const BacktestPage = lazy(() => import('./pages/BacktestPage.jsx'));
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'));
const PropFirmPage = lazy(() => import('./pages/PropFirmPage.jsx'));
const LiveAccountsPage = lazy(() => import('./pages/LiveAccountsPage.jsx'));
const AchievementsPage = lazy(() => import('./pages/AchievementsPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const AccountsPage = lazy(() => import('./pages/AccountsPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

function RouteLoadingFallback() {
  return (
    <div className="fx-route-fallback" role="status" aria-live="polite">
      <div className="fx-route-spinner" aria-hidden="true" />
      <span>Loading workspace…</span>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AccountProvider>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/welcome" element={<Navigate to="/" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/oauth/callback" element={<OAuthCallbackPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/journal" element={<JournalPage />} />
              <Route path="/daily-journal" element={<DailyJournalPage />} />
              <Route path="/trades" element={<TradesPage />} />
              <Route path="/strategies" element={<StrategiesPage />} />
              <Route path="/backtest" element={<BacktestPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/prop-tracker" element={<PropFirmPage />} />
              <Route path="/prop-firms" element={<Navigate to="/prop-tracker" replace />} />
              <Route path="/live-accounts" element={<LiveAccountsPage />} />
              <Route path="/achievements" element={<AchievementsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/profile" element={<Navigate to="/settings" replace />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AccountProvider>
    </AuthProvider>
  );
}
