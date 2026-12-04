const SCALE = 10000n; // 4 decimal places matching PostgreSQL NUMERIC(14, 4)
const DECIMAL_PATTERN = /^-?\d+(?:\.\d+)?$/;

/**
 * Converts a number or decimal string into a BigInt scaled by 10,000 without float rounding.
 */
export function toScaledBigInt(value) {
  if (value === null || value === undefined) {
    throw new Error('Cannot convert null or undefined to scaled money value.');
  }

  const raw = typeof value === 'number' ? value.toString() : String(value).trim();
  if (!DECIMAL_PATTERN.test(raw)) {
    throw new Error(`Invalid decimal value: "${value}"`);
  }

  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  if (fracPart.length > 4) {
    throw new Error(`Decimal precision exceeds 4 places: "${value}"`);
  }

  const paddedFrac = fracPart.padEnd(4, '0');
  const combined = BigInt(wholePart) * SCALE + BigInt(paddedFrac);
  return isNegative ? -combined : combined;
}

/**
 * Formats a scaled BigInt (10^4) back into a canonical decimal string with 2 to 4 decimals.
 */
export function fromScaledBigInt(scaled, minDecimals = 2) {
  const isNegative = scaled < 0n;
  const abs = isNegative ? -scaled : scaled;
  const whole = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(4, '0');

  let trimmedFrac = frac.replace(/0+$/, '');
  if (trimmedFrac.length < minDecimals) {
    trimmedFrac = frac.slice(0, minDecimals);
  }

  const sign = isNegative && abs > 0n ? '-' : '';
  return trimmedFrac.length > 0 ? `${sign}${whole.toString()}.${trimmedFrac}` : `${sign}${whole.toString()}`;
}

export function addMoney(a, b) {
  return fromScaledBigInt(toScaledBigInt(a) + toScaledBigInt(b));
}

export function subtractMoney(a, b) {
  return fromScaledBigInt(toScaledBigInt(a) - toScaledBigInt(b));
}

export function compareMoney(a, b) {
  const diff = toScaledBigInt(a) - toScaledBigInt(b);
  if (diff > 0n) return 1;
  if (diff < 0n) return -1;
  return 0;
}

/**
 * Divides a scaled integer numerator by a positive integer count with half-up rounding.
 */
export function divideMoneyByCount(amount, count) {
  if (!Number.isInteger(count) || count <= 0) {
    return null;
  }
  const scaled = toScaledBigInt(amount);
  const isNegative = scaled < 0n;
  const abs = isNegative ? -scaled : scaled;
  const divisor = BigInt(count);
  const quotient = (abs + divisor / 2n) / divisor;
  return fromScaledBigInt(isNegative ? -quotient : quotient, 2);
}

/**
 * Computes ratio (e.g., Profit Factor = Gross Profit / Abs Gross Loss) with exact BigInt half-up rounding.
 * Returns null if denominator is zero (Section 17.4).
 */
export function calculateMoneyRatio(numerator, denominator, decimals = 2) {
  const num = toScaledBigInt(numerator);
  const den = toScaledBigInt(denominator);
  if (den === 0n) {
    return null;
  }

  const absNum = num < 0n ? -num : num;
  const absDen = den < 0n ? -den : den;
  const factor = 10n ** BigInt(decimals);
  const scaledQuotient = (absNum * factor + absDen / 2n) / absDen;
  const whole = scaledQuotient / factor;
  const frac = (scaledQuotient % factor).toString().padStart(decimals, '0');
  const sign = (num < 0n) !== (den < 0n) && scaledQuotient > 0n ? '-' : '';
  return decimals > 0 ? `${sign}${whole.toString()}.${frac}` : `${sign}${whole.toString()}`;
}

/**
 * Computes percentage (e.g., Win Rate = (wins / total) * 100) using exact integer math.
 */
export function calculatePercentage(part, total, decimals = 2) {
  if (!Number.isInteger(total) || total <= 0) {
    return null;
  }
  const factor = 10n ** BigInt(decimals);
  const numerator = BigInt(part) * 100n * factor;
  const divisor = BigInt(total);
  const scaled = (numerator + divisor / 2n) / divisor;
  const whole = scaled / factor;
  const frac = (scaled % factor).toString().padStart(decimals, '0');
  return decimals > 0 ? `${whole.toString()}.${frac}` : whole.toString();
}

export function normalizeDecimalInput(value, { allowNegative = false, allowZero = true, maxDecimals = 4 } = {}) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error('Numeric value must be finite.');
  }

  const raw = typeof value === 'number' ? value.toString() : String(value).trim();
  if (!DECIMAL_PATTERN.test(raw)) {
    throw new Error('Must be a valid decimal number.');
  }

  const [, fracPart = ''] = raw.replace(/^-/, '').split('.');
  if (fracPart.length > maxDecimals) {
    throw new Error(`Cannot exceed ${maxDecimals} decimal places.`);
  }

  if (maxDecimals <= 4) {
    const scaled = toScaledBigInt(raw);
    if (!allowNegative && scaled < 0n) {
      throw new Error('Value cannot be negative.');
    }
    if (!allowZero && scaled === 0n) {
      throw new Error('Value must be greater than zero.');
    }
    return fromScaledBigInt(scaled, 2);
  }

  // For prices up to 6 decimals (NUMERIC(12, 6)): validate sign and zero using 10^6 BigInt scale
  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [wholePart, pFrac = ''] = unsigned.split('.');
  const priceScale = 10n ** BigInt(maxDecimals);
  const scaledPrice = BigInt(wholePart) * priceScale + BigInt(pFrac.padEnd(maxDecimals, '0'));
  const signedPrice = isNegative ? -scaledPrice : scaledPrice;

  if (!allowNegative && signedPrice < 0n) {
    throw new Error('Value cannot be negative.');
  }
  if (!allowZero && signedPrice === 0n) {
    throw new Error('Value must be greater than zero.');
  }

  const trimmedFrac = pFrac.replace(/0+$/, '');
  return trimmedFrac.length > 0 ? `${isNegative ? '-' : ''}${wholePart}.${trimmedFrac}` : `${isNegative ? '-' : ''}${wholePart}`;
}
