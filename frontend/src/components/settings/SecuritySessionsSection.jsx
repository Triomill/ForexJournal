import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlink,
} from 'lucide-react';
import { api } from '../../api/client.js';
import { SettingField } from './SettingsPrimitives.jsx';

export default function SecuritySessionsSection({
  user,
  isDemoUser,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  showCurrentPw,
  setShowCurrentPw,
  showNewPw,
  setShowNewPw,
  changingPw,
  confirmLogoutAll,
  setConfirmLogoutAll,
  onChangePassword,
  onSetInitialPassword,
  onRequestEmailChange,
  onConfirmEmailChange,
  onCancelEmailChange,
  onUnlinkGoogle,
  onDeleteAccount,
  onLogout,
  onLogoutAll,
  highlightedKey,
}) {
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailReauthPassword, setEmailReauthPassword] = useState('');
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState(null);
  const [emailError, setEmailError] = useState('');

  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState('');

  const [setPwVal, setSetPwVal] = useState('');
  const [setPwConfirm, setSetPwConfirm] = useState('');
  const [setPwBusy, setSetPwBusy] = useState(false);
  const [setPwError, setSetPwError] = useState('');
  const [setPwNotice, setSetPwNotice] = useState('');

  const [providerBusy, setProviderBusy] = useState(false);
  const [providerError, setProviderError] = useState('');
  const [providerNotice, setProviderNotice] = useState('');

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteEmailInput, setDeleteEmailInput] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const hasPassword = user?.hasPassword !== false;
  const googleProvider = (user?.authProviders || []).find((p) => p.provider === 'GOOGLE') || null;
  const pendingEmail = user?.pendingEmail || null;

  const pwChecks = {
    len: newPassword.length >= 8 && newPassword.length <= 128,
    caseMix: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    num: /\d/.test(newPassword),
    match: Boolean(newPassword) && newPassword === confirmPassword,
  };
  const pwScore = [pwChecks.len, pwChecks.caseMix, pwChecks.num].filter(Boolean).length;

  async function handleRequestEmailChangeSubmit(e) {
    e.preventDefault();
    setEmailError('');
    setEmailNotice(null);
    setEmailBusy(true);
    try {
      const res = await onRequestEmailChange({
        newEmail: newEmailInput.trim(),
        currentPassword: hasPassword ? emailReauthPassword : undefined,
      });
      setNewEmailInput('');
      setEmailReauthPassword('');
      const delivery = res?.emailDelivery;
      if (delivery?.configured === false) {
        setEmailNotice({
          tone: 'warning',
          text: `Pending email recorded (${res.pendingEmail}), but outbound email delivery is not configured on this server. Configure SMTP or Resend in backend/.env to receive the verification code.`,
        });
      } else {
        setEmailNotice({
          tone: 'success',
          text: `Verification sent to ${res.pendingEmail}. Enter the 6-digit code or open the link in that email to complete the change.`,
        });
      }
    } catch (err) {
      setEmailError(err.message || 'Unable to request email change.');
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleConfirmEmailOtp(e) {
    e.preventDefault();
    setEmailError('');
    setEmailNotice(null);
    setEmailBusy(true);
    try {
      await onConfirmEmailChange({ code: emailOtpCode.trim() });
      setEmailOtpCode('');
      setEmailNotice({
        tone: 'success',
        text: 'Your application email address has been verified and updated.',
      });
    } catch (err) {
      setEmailError(err.message || 'Invalid or expired verification code.');
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleCancelEmailChangeClick() {
    setEmailError('');
    setEmailNotice(null);
    setEmailBusy(true);
    try {
      await onCancelEmailChange();
      setEmailOtpCode('');
    } catch (err) {
      setEmailError(err.message || 'Could not cancel pending email change.');
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleSendRecoveryEmail() {
    if (!user?.email || isDemoUser) return;
    setRecoveryBusy(true);
    setRecoveryNotice('');
    try {
      const res = await api.auth.forgotPassword({ email: user.email });
      const configured = res?.data?.emailDelivery?.configured !== false;
      setRecoveryNotice(
        configured
          ? `A password recovery link has been sent to ${user.email}.`
          : 'Outbound email delivery is not configured on this server, so no recovery email was sent.'
      );
    } catch (err) {
      setRecoveryNotice(err.message || 'Could not initiate password recovery.');
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function handleSetPasswordSubmit(e) {
    e.preventDefault();
    setSetPwError('');
    setSetPwNotice('');
    if (setPwVal !== setPwConfirm) {
      setSetPwError('Password confirmation does not match.');
      return;
    }
    setSetPwBusy(true);
    try {
      await onSetInitialPassword({ newPassword: setPwVal, confirmPassword: setPwConfirm });
      setSetPwVal('');
      setSetPwConfirm('');
      setSetPwNotice('Application password added. You can now sign in with email and password as well as Google.');
    } catch (err) {
      setSetPwError(err.message || 'Could not set password.');
    } finally {
      setSetPwBusy(false);
    }
  }

  async function handleConnectGoogle() {
    setProviderError('');
    setProviderNotice('');
    setProviderBusy(true);
    try {
      const res = await api.auth.startGoogleLink();
      if (res?.data?.authorizeUrl) {
        window.location.assign(res.data.authorizeUrl);
      }
    } catch (err) {
      setProviderError(err.message || 'Unable to start Google account connection.');
      setProviderBusy(false);
    }
  }

  async function handleDisconnectGoogle() {
    setProviderError('');
    setProviderNotice('');
    setProviderBusy(true);
    try {
      await onUnlinkGoogle();
      setProviderNotice('Google Sign-In has been disconnected from your account.');
    } catch (err) {
      setProviderError(err.message || 'Could not disconnect Google.');
    } finally {
      setProviderBusy(false);
    }
  }

  async function handleDeleteSubmit(e) {
    e.preventDefault();
    setDeleteError('');
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE in uppercase to confirm.');
      return;
    }
    setDeleteBusy(true);
    try {
      await onDeleteAccount({
        confirmation: 'DELETE',
        ...(hasPassword ? { currentPassword: deletePassword } : { confirmEmail: deleteEmailInput.trim() }),
      });
    } catch (err) {
      setDeleteError(err.message || 'Could not delete account.');
      setDeleteBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Security Overview */}
      <div className={`vset-security-banner ${isDemoUser ? 'fx-zone-editorial' : 'fx-zone-sage'}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="vset-sec-badge">
            <ShieldCheck size={18} />
          </div>
          <div>
            <strong style={{ fontSize: '0.92rem', display: 'block' }}>
              Account Security &amp; Authentication
            </strong>
            <span className="muted" style={{ fontSize: '0.76rem' }}>
              Manage your sign-in methods, verified email address, password recovery, and active sessions.
            </span>
          </div>
        </div>
        <span className={`tag ${isDemoUser ? 'tag-caution' : 'tag-profit'}`}>
          {isDemoUser ? 'Demo Account' : user?.emailVerified ? 'Verified Account' : 'Verification Pending'}
        </span>
      </div>

      {/* Connected Authentication Providers */}
      <section className="vset-panel">
        <div className="vset-panel-head">
          <h3>Connected Sign-In Methods</h3>
          <p>View and manage how you sign in to your account.</p>
        </div>

        {providerError && <div className="desk-alert error" style={{ marginTop: 12 }}>{providerError}</div>}
        {providerNotice && <div className="desk-alert success" style={{ marginTop: 12 }}>{providerNotice}</div>}

        <div className="vset-list" style={{ marginTop: 12 }}>
          <SettingField
            title="Email &amp; Password"
            badge={{ text: hasPassword ? 'Configured' : 'Not set', tone: hasPassword ? 'is-live' : 'is-note' }}
            description={
              hasPassword
                ? `Sign in with ${user?.email || 'your email'} and your account password.`
                : 'Your account currently signs in with Google only. You can add a password below as a backup sign-in method.'
            }
            inline
          >
            <span className={`tag ${hasPassword ? 'tag-profit' : ''}`}>
              {hasPassword ? 'Active' : 'Google Only'}
            </span>
          </SettingField>

          <SettingField
            title="Google Sign-In"
            badge={{
              text: googleProvider ? 'Connected' : 'Not connected',
              tone: googleProvider ? 'is-live' : 'is-note',
            }}
            description={
              googleProvider
                ? `Connected to Google account: ${googleProvider.providerEmail || 'Verified Google identity'}`
                : 'Connect your Google account for one-click sign-in.'
            }
            inline
          >
            {isDemoUser ? (
              <span className="tag">Unavailable in Demo</span>
            ) : googleProvider ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={providerBusy || !hasPassword}
                title={
                  hasPassword
                    ? 'Disconnect Google Sign-In'
                    : 'Set an account password before disconnecting Google'
                }
                onClick={handleDisconnectGoogle}
              >
                <Unlink size={13} />
                <span>{providerBusy ? 'Disconnecting…' : 'Disconnect'}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={providerBusy}
                onClick={handleConnectGoogle}
              >
                <Link2 size={13} />
                <span>{providerBusy ? 'Redirecting…' : 'Connect Google'}</span>
              </button>
            )}
          </SettingField>
        </div>
      </section>

      {/* Application Email Address & Safe Verification */}
      <section
        className={`vset-panel ${highlightedKey === 'sec-email' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="sec-email"
      >
        <div className="vset-panel-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <h3>Application Email Address</h3>
            <span className={`tag ${user?.emailVerified ? 'tag-profit' : 'tag-caution'}`}>
              <CheckCircle2 size={11} />
              <span>{user?.emailVerified ? 'Verified' : 'Unverified'}</span>
            </span>
          </div>
          <p>
            Used for account notifications, password recovery, and email/password sign-in.
          </p>
        </div>

        <div className="vset-list" style={{ marginTop: 12 }}>
          <SettingField
            title="Current Application Email"
            badge={{ text: isDemoUser ? 'Read-only demo' : 'Primary contact', tone: isDemoUser ? 'is-note' : 'is-live' }}
            description={
              googleProvider
                ? `Your Google Sign-In identity (${googleProvider.providerEmail}) is separate from your application email. Changing your application email below will not change your Google account email and keeps Google Sign-In connected.`
                : 'Changing your email requires password confirmation and verification of the new address before taking effect.'
            }
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Mail size={14} className="muted" />
              <strong className="mono-num" style={{ fontSize: '0.88rem' }}>{user?.email || '—'}</strong>
            </div>
          </SettingField>
        </div>

        {emailError && <div className="desk-alert error" style={{ marginTop: 12 }}>{emailError}</div>}
        {emailNotice && (
          <div className={`desk-alert ${emailNotice.tone}`} style={{ marginTop: 12 }}>
            {emailNotice.text}
          </div>
        )}

        {!isDemoUser && pendingEmail && (
          <div
            style={{
              marginTop: 14,
              padding: 14,
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--accent-primary-border)',
              background: 'var(--accent-primary-soft)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: '0.82rem' }}>
              <strong>Pending verification:</strong> <span className="mono-num">{pendingEmail}</span>
              <div className="muted" style={{ fontSize: '0.76rem', marginTop: 2 }}>
                Your current email remains active until you verify the new address using the link or 6-digit code sent to it.
              </div>
            </div>
            <form onSubmit={handleConfirmEmailOtp} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                className="input mono-num"
                style={{ maxWidth: 160 }}
                placeholder="6-digit code"
                value={emailOtpCode}
                onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={emailBusy}>
                {emailBusy ? 'Verifying…' : 'Verify & Update Email'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={emailBusy}
                onClick={handleCancelEmailChangeClick}
              >
                Cancel Change
              </button>
            </form>
          </div>
        )}

        {!isDemoUser && (
          <form onSubmit={handleRequestEmailChangeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            <div className={hasPassword ? 'form-grid-2' : 'form-stack'}>
              <div className="field">
                <label htmlFor="sec-new-email">New Email Address</label>
                <input
                  id="sec-new-email"
                  type="email"
                  className="input"
                  required
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  placeholder="new.email@example.com"
                />
              </div>

              {hasPassword && (
                <div className="field">
                  <label htmlFor="sec-email-pw">Current Password (Reauthentication)</label>
                  <input
                    id="sec-email-pw"
                    type="password"
                    className="input"
                    required
                    value={emailReauthPassword}
                    onChange={(e) => setEmailReauthPassword(e.target.value)}
                    placeholder="Enter your current password"
                  />
                </div>
              )}
            </div>

            <div>
              <button type="submit" className="btn btn-secondary btn-sm" disabled={emailBusy}>
                {emailBusy ? 'Requesting Verification…' : 'Change & Verify Email'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Password Management & Recovery */}
      <section className="vset-panel">
        <div className="vset-panel-head">
          <h3>{hasPassword ? 'Change Password & Recovery' : 'Set Application Password'}</h3>
          <p>
            {hasPassword
              ? 'Updating your password signs out all other active sessions.'
              : 'Add a password so you can also sign in with your email address.'}
          </p>
        </div>

        {!hasPassword ? (
          <form onSubmit={handleSetPasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            {setPwError && <div className="desk-alert error">{setPwError}</div>}
            {setPwNotice && <div className="desk-alert success">{setPwNotice}</div>}

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="sec-set-pw">New Password</label>
                <input
                  id="sec-set-pw"
                  type="password"
                  className="input"
                  required
                  disabled={isDemoUser}
                  value={setPwVal}
                  onChange={(e) => setSetPwVal(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                />
              </div>
              <div className="field">
                <label htmlFor="sec-set-pw-confirm">Confirm Password</label>
                <input
                  id="sec-set-pw-confirm"
                  type="password"
                  className="input"
                  required
                  disabled={isDemoUser}
                  value={setPwConfirm}
                  onChange={(e) => setSetPwConfirm(e.target.value)}
                  placeholder="Re-enter password"
                />
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={setPwBusy || isDemoUser}>
                {setPwBusy ? 'Saving Password…' : 'Set Password'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={onChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            {recoveryNotice && <div className="desk-alert info">{recoveryNotice}</div>}

            <div className="field">
              <label htmlFor="sec-cur-pw">Current Password</label>
              <div className="vset-pw-input-wrap">
                <input
                  id="sec-cur-pw"
                  type={showCurrentPw ? 'text' : 'password'}
                  className="input"
                  required
                  disabled={isDemoUser}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={isDemoUser ? 'Password changes are locked in demo mode' : 'Enter current password'}
                />
                <button
                  type="button"
                  className="vset-pw-eye"
                  onClick={() => setShowCurrentPw((p) => !p)}
                  aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                >
                  {showCurrentPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="sec-new-pw">New Password</label>
                <div className="vset-pw-input-wrap">
                  <input
                    id="sec-new-pw"
                    type={showNewPw ? 'text' : 'password'}
                    className="input"
                    required
                    disabled={isDemoUser}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 characters"
                  />
                  <button
                    type="button"
                    className="vset-pw-eye"
                    onClick={() => setShowNewPw((p) => !p)}
                    aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                  >
                    {showNewPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="sec-conf-pw">Confirm New Password</label>
                <input
                  id="sec-conf-pw"
                  type={showNewPw ? 'text' : 'password'}
                  className="input"
                  required
                  disabled={isDemoUser}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                />
              </div>
            </div>

            {newPassword && (
              <div className="vset-pw-meter" aria-label="Password strength">
                <div
                  className="vset-pw-fill"
                  style={{
                    width: `${(pwScore / 3) * 100}%`,
                    background:
                      pwScore === 3
                        ? 'var(--signal-profit)'
                        : pwScore === 2
                          ? 'var(--signal-caution)'
                          : 'var(--signal-loss)',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className={`tag ${pwChecks.len ? 'tag-profit' : ''}`}>8–128 chars</span>
              <span className={`tag ${pwChecks.caseMix ? 'tag-profit' : ''}`}>Upper + lower</span>
              <span className={`tag ${pwChecks.num ? 'tag-profit' : ''}`}>1+ number</span>
              <span className={`tag ${pwChecks.match ? 'tag-profit' : ''}`}>Matches</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={changingPw || isDemoUser || !pwChecks.len || !pwChecks.caseMix || !pwChecks.num || !pwChecks.match}
              >
                {changingPw ? 'Updating Password…' : 'Update Password'}
              </button>

              {!isDemoUser && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={recoveryBusy}
                  onClick={handleSendRecoveryEmail}
                >
                  <KeyRound size={13} />
                  <span>{recoveryBusy ? 'Sending…' : 'Forgot password? Send recovery email'}</span>
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      {/* Active Sessions & Sign Out */}
      <section
        className={`vset-section ${highlightedKey === 'sec-sessions' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="sec-sessions"
      >
        <div className="vset-section-head">
          <div>
            <h3>Sessions &amp; Sign Out</h3>
            <p>End your current browser session or sign out across every active device.</p>
          </div>
        </div>
        <div className="vset-list">
          <SettingField
            title="Current Session"
            description="Sign out of this browser while leaving other devices signed in."
            inline
          >
            <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
              <LogOut size={13} />
              <span>Sign Out</span>
            </button>
          </SettingField>

          <SettingField
            title="Sign Out of All Sessions"
            badge={{ text: 'All devices', tone: 'is-warn' }}
            description="Revokes every active session on web and mobile devices and signs you out immediately."
            inline
          >
            {!confirmLogoutAll ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmLogoutAll(true)}
              >
                Sign Out All Sessions
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setConfirmLogoutAll(false)}
                >
                  Cancel
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={onLogoutAll}>
                  Confirm Sign Out All
                </button>
              </div>
            )}
          </SettingField>
        </div>
      </section>

      {/* Permanent Account Deletion */}
      {!isDemoUser && (
        <section className="vset-danger-box">
          <div className="vset-section-head">
            <div>
              <h3 style={{ color: 'var(--signal-loss-text)', display: 'flex', alignItems: 'center', gap: 7 }}>
                <ShieldAlert size={16} />
                <span>Delete Account</span>
              </h3>
              <p>
                Permanently delete your account, trading accounts, trade history, journals, strategies, and attachments. This cannot be undone.
              </p>
            </div>
          </div>

          {!deleteOpen ? (
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  setDeleteError('');
                  setDeleteConfirmText('');
                  setDeletePassword('');
                  setDeleteEmailInput('');
                  setDeleteOpen(true);
                }}
              >
                <Trash2 size={13} />
                <span>Delete Account</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleDeleteSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
              {deleteError && <div className="desk-alert error">{deleteError}</div>}

              <div className="desk-alert warning">
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  This action permanently erases all data associated with <strong>{user?.email}</strong>. Export a backup in Data &amp; Privacy first if you want to keep your records.
                </span>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="del-confirm-word">Type DELETE to confirm</label>
                  <input
                    id="del-confirm-word"
                    className="input mono-num"
                    required
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>

                {hasPassword ? (
                  <div className="field">
                    <label htmlFor="del-confirm-pw">Current Password</label>
                    <input
                      id="del-confirm-pw"
                      type="password"
                      className="input"
                      required
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Enter your password"
                    />
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="del-confirm-email">Confirm Account Email</label>
                    <input
                      id="del-confirm-email"
                      type="email"
                      className="input"
                      required
                      value={deleteEmailInput}
                      onChange={(e) => setDeleteEmailInput(e.target.value)}
                      placeholder={user?.email || 'your@email.com'}
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={deleteBusy}
                  onClick={() => setDeleteOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-danger btn-sm" disabled={deleteBusy}>
                  <Trash2 size={13} />
                  <span>{deleteBusy ? 'Deleting Account…' : 'Permanently Delete Account'}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
