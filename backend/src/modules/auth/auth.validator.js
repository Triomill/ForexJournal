import { AppError } from '../../utils/AppError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;
const ALLOWED_THEMES = new Set(['LIGHT', 'DARK', 'SYSTEM']);

function validationError(message, details = null) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    details,
  });
}

function validateEmail(rawEmail, label = 'Email') {
  if (typeof rawEmail !== 'string') {
    throw validationError(`${label} is required.`);
  }
  const email = rawEmail.trim().toLowerCase();
  if (!email || email.length > 255 || !EMAIL_REGEX.test(email)) {
    throw validationError(`Please provide a valid ${label.toLowerCase()} address.`);
  }
  return email;
}

function validatePasswordStrength(password, fieldName = 'Password') {
  if (typeof password !== 'string') {
    throw validationError(`${fieldName} is required.`);
  }
  if (password.length < 8 || password.length > 128) {
    throw validationError(`${fieldName} must be between 8 and 128 characters.`);
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    throw validationError(
      `${fieldName} must include at least one uppercase letter, one lowercase letter, and one number.`
    );
  }
  return password;
}

function sanitizeNamePart(raw, label) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.length > 60) {
    throw validationError(`${label} must be 60 characters or fewer.`);
  }
  return trimmed;
}

export function validateRegisterInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const email = validateEmail(body.email);
  const password = validatePasswordStrength(body.password, 'Password');

  if (body.confirmPassword !== undefined) {
    if (typeof body.confirmPassword !== 'string' || body.confirmPassword !== password) {
      throw validationError('Password confirmation does not match.');
    }
  }

  if (body.acceptedTerms !== undefined && body.acceptedTerms !== true) {
    throw validationError('You must accept the Terms of Service and Privacy Policy to create an account.');
  }

  const firstName = sanitizeNamePart(body.firstName, 'First name');
  const lastName = sanitizeNamePart(body.lastName, 'Last name');

  if (body.firstName !== undefined && firstName.length < 1) {
    throw validationError('First name is required.');
  }
  if (body.lastName !== undefined && lastName.length < 1) {
    throw validationError('Last name is required.');
  }

  let displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  if (!displayName && (firstName || lastName)) {
    displayName = [firstName, lastName].filter(Boolean).join(' ').trim();
  }
  if (!displayName || displayName.length < 2 || displayName.length > 100) {
    throw validationError('Please provide your name (at least 2 characters).');
  }

  let reportingCurrency = 'USD';
  if (body.reportingCurrency !== undefined) {
    if (typeof body.reportingCurrency !== 'string' || !CURRENCY_REGEX.test(body.reportingCurrency.trim().toUpperCase())) {
      throw validationError('Reporting currency must be a 3-letter ISO code (e.g., USD, EUR).');
    }
    reportingCurrency = body.reportingCurrency.trim().toUpperCase();
  }

  let timezone = 'UTC';
  if (body.timezone !== undefined) {
    if (typeof body.timezone !== 'string' || body.timezone.trim().length === 0 || body.timezone.trim().length > 64) {
      throw validationError('Timezone must be a valid string up to 64 characters.');
    }
    timezone = body.timezone.trim();
  }

  return {
    email,
    password,
    firstName: firstName || displayName.split(/\s+/)[0] || '',
    lastName: lastName || displayName.split(/\s+/).slice(1).join(' ') || '',
    displayName,
    reportingCurrency,
    timezone,
  };
}

export function validateLoginInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const email = validateEmail(body.email);

  if (typeof body.password !== 'string' || body.password.length === 0 || body.password.length > 128) {
    throw validationError('Password is required.');
  }

  return {
    email,
    password: body.password,
    rememberMe: body.rememberMe === undefined ? true : Boolean(body.rememberMe),
  };
}

export function validateVerifyEmailInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (typeof body.token === 'string' && body.token.trim().length >= 16) {
    return { token: body.token.trim(), email: null, code: null };
  }

  if (typeof body.email === 'string' && typeof body.code === 'string') {
    const email = validateEmail(body.email);
    const code = body.code.trim();
    if (!/^\d{6}$/.test(code)) {
      throw validationError('Verification code must be a 6-digit number.');
    }
    return { token: null, email, code };
  }

  throw validationError('Provide a valid verification token or your email and 6-digit verification code.');
}

export function validateEmailOnlyInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }
  return { email: validateEmail(body.email) };
}

export function validateProfileUpdateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};

  if (body.firstName !== undefined) {
    updates.firstName = sanitizeNamePart(body.firstName, 'First name');
  }

  if (body.lastName !== undefined) {
    updates.lastName = sanitizeNamePart(body.lastName, 'Last name');
  }

  if (body.displayName !== undefined) {
    if (typeof body.displayName !== 'string') {
      throw validationError('Display name must be a string.');
    }
    const displayName = body.displayName.trim();
    if (displayName.length < 2 || displayName.length > 100) {
      throw validationError('Display name must be between 2 and 100 characters.');
    }
    updates.displayName = displayName;
  }

  if (body.email !== undefined) {
    updates.email = validateEmail(body.email);
  }

  if (body.reportingCurrency !== undefined) {
    if (typeof body.reportingCurrency !== 'string') {
      throw validationError('Reporting currency must be a 3-letter ISO code.');
    }
    const currency = body.reportingCurrency.trim().toUpperCase();
    if (!CURRENCY_REGEX.test(currency)) {
      throw validationError('Reporting currency must be a 3-letter ISO code (e.g., USD, EUR).');
    }
    updates.reportingCurrency = currency;
  }

  if (body.theme !== undefined) {
    if (typeof body.theme !== 'string') {
      throw validationError('Theme must be LIGHT, DARK, or SYSTEM.');
    }
    const theme = body.theme.trim().toUpperCase();
    if (!ALLOWED_THEMES.has(theme)) {
      throw validationError('Theme must be LIGHT, DARK, or SYSTEM.');
    }
    updates.theme = theme;
  }

  if (body.timezone !== undefined) {
    if (typeof body.timezone !== 'string' || body.timezone.trim().length === 0 || body.timezone.trim().length > 64) {
      throw validationError('Timezone must be a non-empty string up to 64 characters.');
    }
    updates.timezone = body.timezone.trim();
  }

  if (body.preferences !== undefined) {
    if (!body.preferences || typeof body.preferences !== 'object' || Array.isArray(body.preferences)) {
      throw validationError('Preferences must be a JSON object.');
    }
    const sanitizedPrefs = {};
    for (const [k, v] of Object.entries(body.preferences)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      sanitizedPrefs[k] = v;
    }
    const serialized = JSON.stringify(sanitizedPrefs);
    if (serialized.length > 65536) {
      throw validationError('Preferences payload is too large.');
    }
    updates.preferences = sanitizedPrefs;
  }

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid profile field must be provided.');
  }

  return updates;
}

export function validateChangePasswordInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (typeof body.currentPassword !== 'string' || body.currentPassword.length === 0 || body.currentPassword.length > 128) {
    throw validationError('Current password is required.');
  }

  const newPassword = validatePasswordStrength(body.newPassword, 'New password');

  if (body.currentPassword === newPassword) {
    throw validationError('New password must be different from your current password.');
  }

  return {
    currentPassword: body.currentPassword,
    newPassword,
  };
}

export function validateSetPasswordInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const newPassword = validatePasswordStrength(body.newPassword, 'Password');
  if (body.confirmPassword !== undefined && body.confirmPassword !== newPassword) {
    throw validationError('Password confirmation does not match.');
  }

  return { newPassword };
}

export function validateEmailChangeRequestInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const newEmail = validateEmail(body.newEmail, 'New email');
  const currentPassword =
    typeof body.currentPassword === 'string' && body.currentPassword.length > 0
      ? body.currentPassword
      : null;

  return { newEmail, currentPassword };
}

export function validateEmailChangeConfirmInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (typeof body.token === 'string' && body.token.trim().length >= 16) {
    return { token: body.token.trim(), code: null };
  }

  if (typeof body.code === 'string') {
    const code = body.code.trim();
    if (!/^\d{6}$/.test(code)) {
      throw validationError('Verification code must be a 6-digit number.');
    }
    return { token: null, code };
  }

  throw validationError('Provide a valid email verification token or 6-digit verification code.');
}

export function validateDeleteAccountInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const confirmation = typeof body.confirmation === 'string' ? body.confirmation.trim() : '';
  if (confirmation !== 'DELETE') {
    throw validationError('Type DELETE to confirm permanent account deletion.');
  }

  return {
    confirmation,
    currentPassword:
      typeof body.currentPassword === 'string' && body.currentPassword.length > 0
        ? body.currentPassword
        : null,
    confirmEmail:
      typeof body.confirmEmail === 'string' && body.confirmEmail.trim().length > 0
        ? body.confirmEmail.trim().toLowerCase()
        : null,
  };
}

export function validateForgotPasswordInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  return {
    email: validateEmail(body.email),
  };
}

export function validateResetPasswordInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (typeof body.token !== 'string' || body.token.trim().length < 16) {
    throw validationError('A valid password reset token is required.');
  }

  const newPassword = validatePasswordStrength(body.newPassword, 'New password');

  return {
    token: body.token.trim(),
    newPassword,
  };
}
