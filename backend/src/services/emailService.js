function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailLayout({ appName, heading, bodyHtml, actionLabel, actionUrl, code, footerNote }) {
  const safeApp = escapeHtml(appName);
  const safeHeading = escapeHtml(heading);
  const safeUrl = actionUrl ? escapeHtml(actionUrl) : '';

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:22px 28px;background:#0f172a;color:#ffffff;font-size:16px;font-weight:700;">
        ${safeApp}
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#111827;">${safeHeading}</h1>
        <div style="font-size:14px;line-height:1.6;color:#374151;">${bodyHtml}</div>
        ${
          code
            ? `<div style="margin:20px 0;padding:14px 18px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;text-align:center;">
                 <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;margin-bottom:4px;">Verification Code</div>
                 <div style="font-family:monospace;font-size:26px;font-weight:700;letter-spacing:0.25em;color:#0f172a;">${escapeHtml(code)}</div>
               </div>`
            : ''
        }
        ${
          safeUrl
            ? `<div style="margin:22px 0;">
                 <a href="${safeUrl}" style="display:inline-block;padding:11px 20px;background:#2458d3;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;border-radius:8px;">
                   ${escapeHtml(actionLabel || 'Continue')}
                 </a>
               </div>
               <p style="margin:0 0 12px;font-size:12px;color:#6b7280;word-break:break-all;">
                 Or copy and paste this link into your browser:<br />${safeUrl}
               </p>`
            : ''
        }
        ${
          footerNote
            ? `<p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">${escapeHtml(footerNote)}</p>`
            : ''
        }
      </td>
    </tr>
  </table>
</body>
</html>`;

  return html;
}

export function createEmailService(config = {}) {
  const {
    appName = 'Forex Journal',
    frontendUrl = 'http://localhost:5173',
    smtpHost = '',
    smtpPort = 587,
    smtpSecure = false,
    smtpUser = '',
    smtpPass = '',
    resendApiKey = '',
    emailFrom = '',
  } = config;

  const primaryFrontendUrl = String(frontendUrl || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

  const hasSmtp = Boolean(smtpHost && smtpUser && smtpPass && emailFrom);
  const hasResend = Boolean(resendApiKey && emailFrom);

  function getProvider() {
    if (hasResend) return 'RESEND';
    if (hasSmtp) return 'SMTP';
    return 'NONE';
  }

  function isConfigured() {
    return hasResend || hasSmtp;
  }

  let cachedTransporter = null;

  async function sendEmail({ to, subject, text, html }) {
    const provider = getProvider();
    if (provider === 'NONE') {
      return {
        sent: false,
        configured: false,
        provider: 'NONE',
        reason: 'Outbound email delivery is not configured (missing SMTP or RESEND_API_KEY).',
      };
    }

    if (provider === 'RESEND') {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [to],
          subject,
          text,
          html,
        }),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        return {
          sent: false,
          configured: true,
          provider: 'RESEND',
          reason: `Resend API error (${response.status}): ${errText || 'Failed to send email.'}`,
        };
      }

      return { sent: true, configured: true, provider: 'RESEND' };
    }

    const nodemailerMod = await import('nodemailer');
    const nodemailer = nodemailerMod.default || nodemailerMod;
    if (!cachedTransporter) {
      cachedTransporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(smtpPort) || 587,
        secure: Boolean(smtpSecure),
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
    }

    await cachedTransporter.sendMail({
      from: emailFrom,
      to,
      subject,
      text,
      html,
    });

    return { sent: true, configured: true, provider: 'SMTP' };
  }

  return {
    isConfigured,
    getProvider,
    getStatus() {
      return {
        configured: isConfigured(),
        provider: getProvider(),
      };
    },
    sendEmail,

    async sendVerificationEmail({ to, displayName, token, code, expiresMinutes = 30 }) {
      const verifyUrl = `${primaryFrontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
      const greeting = displayName ? `Hi ${escapeHtml(displayName)},` : 'Hello,';
      const subject = `Verify your email address — ${appName}`;
      const text = [
        greeting,
        '',
        `Use the verification code ${code} or open the link below to verify your email address for ${appName}:`,
        verifyUrl,
        '',
        `This verification link and code expire in ${expiresMinutes} minutes and can only be used once.`,
        'If you did not create this account, you can safely ignore this message.',
      ].join('\n');

      const html = buildEmailLayout({
        appName,
        heading: 'Verify your email address',
        bodyHtml: `<p>${greeting}</p><p>Confirm your email address to activate your ${escapeHtml(appName)} account. Enter the code below or click the button to verify.</p>`,
        code,
        actionLabel: 'Verify Email Address',
        actionUrl: verifyUrl,
        footerNote: `This link and code expire in ${expiresMinutes} minutes and can only be used once.`,
      });

      return sendEmail({ to, subject, text, html });
    },

    async sendEmailChangeVerification({ to, displayName, token, code, expiresMinutes = 30 }) {
      const confirmUrl = `${primaryFrontendUrl}/verify-email?token=${encodeURIComponent(token)}&purpose=change_email`;
      const greeting = displayName ? `Hi ${escapeHtml(displayName)},` : 'Hello,';
      const subject = `Confirm your new email address — ${appName}`;
      const text = [
        greeting,
        '',
        `Use the verification code ${code} or open the link below to confirm this new email address for your ${appName} account:`,
        confirmUrl,
        '',
        `This link and code expire in ${expiresMinutes} minutes and can only be used once.`,
        'If you did not request an email change, ignore this message and review your account security.',
      ].join('\n');

      const html = buildEmailLayout({
        appName,
        heading: 'Confirm your new email address',
        bodyHtml: `<p>${greeting}</p><p>You requested to update your ${escapeHtml(appName)} account email to this address. Your email will not change until you verify it below.</p>`,
        code,
        actionLabel: 'Confirm New Email',
        actionUrl: confirmUrl,
        footerNote: `This link and code expire in ${expiresMinutes} minutes. If you did not request this, ignore this email.`,
      });

      return sendEmail({ to, subject, text, html });
    },

    async sendPasswordResetEmail({ to, displayName, resetToken, expiresMinutes = 30 }) {
      const resetUrl = `${primaryFrontendUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
      const greeting = displayName ? `Hi ${escapeHtml(displayName)},` : 'Hello,';
      const subject = `Reset your password — ${appName}`;
      const text = [
        greeting,
        '',
        `We received a request to reset your ${appName} password. Open the link below to choose a new password:`,
        resetUrl,
        '',
        `This link expires in ${expiresMinutes} minutes and can only be used once.`,
        'If you did not request a password reset, you can safely ignore this email.',
      ].join('\n');

      const html = buildEmailLayout({
        appName,
        heading: 'Reset your password',
        bodyHtml: `<p>${greeting}</p><p>Click the button below to choose a new password for your ${escapeHtml(appName)} account.</p>`,
        actionLabel: 'Reset Password',
        actionUrl: resetUrl,
        footerNote: `This recovery link expires in ${expiresMinutes} minutes and can only be used once.`,
      });

      return sendEmail({ to, subject, text, html });
    },
  };
}
