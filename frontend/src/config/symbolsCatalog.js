export const SYMBOL_CATEGORIES = [
  { id: 'ALL', label: 'All' },
  { id: 'FOREX', label: 'Forex' },
  { id: 'INDICES', label: 'Indices' },
  { id: 'CRYPTO', label: 'Crypto' },
  { id: 'STOCKS', label: 'Stocks' },
];

export const SYMBOLS_CATALOG = [
  // ================= FOREX (including Metals & Oil) =================
  {
    symbol: 'XAUUSD',
    name: 'Gold / U.S. Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'XAU',
    quote: 'USD',
    aliases: ['XAU/USD', 'GOLD', 'XAU'],
  },
  {
    symbol: 'XAGUSD',
    name: 'Silver / U.S. Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'XAG',
    quote: 'USD',
    aliases: ['XAG/USD', 'SILVER', 'XAG'],
  },
  {
    symbol: 'EURUSD',
    name: 'Euro / U.S. Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'EUR',
    quote: 'USD',
    aliases: ['EUR/USD', 'EURO', 'FIBER'],
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / U.S. Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'GBP',
    quote: 'USD',
    aliases: ['GBP/USD', 'CABLE', 'POUND'],
  },
  {
    symbol: 'USDJPY',
    name: 'U.S. Dollar / Japanese Yen',
    category: 'FOREX',
    tag: 'forex',
    base: 'USD',
    quote: 'JPY',
    aliases: ['USD/JPY', 'YEN', 'NINJA'],
  },
  {
    symbol: 'GBPJPY',
    name: 'British Pound / Japanese Yen',
    category: 'FOREX',
    tag: 'forex',
    base: 'GBP',
    quote: 'JPY',
    aliases: ['GBP/JPY', 'BEAST', 'DRAGON'],
  },
  {
    symbol: 'EURJPY',
    name: 'Euro / Japanese Yen',
    category: 'FOREX',
    tag: 'forex',
    base: 'EUR',
    quote: 'JPY',
    aliases: ['EUR/JPY'],
  },
  {
    symbol: 'AUDUSD',
    name: 'Australian Dollar / U.S. Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'AUD',
    quote: 'USD',
    aliases: ['AUD/USD', 'AUSSIE'],
  },
  {
    symbol: 'USDCAD',
    name: 'U.S. Dollar / Canadian Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'USD',
    quote: 'CAD',
    aliases: ['USD/CAD', 'LOONIE'],
  },
  {
    symbol: 'USDCHF',
    name: 'U.S. Dollar / Swiss Franc',
    category: 'FOREX',
    tag: 'forex',
    base: 'USD',
    quote: 'CHF',
    aliases: ['USD/CHF', 'SWISSY'],
  },
  {
    symbol: 'NZDUSD',
    name: 'New Zealand Dollar / U.S. Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'NZD',
    quote: 'USD',
    aliases: ['NZD/USD', 'KIWI'],
  },
  {
    symbol: 'EURGBP',
    name: 'Euro / British Pound',
    category: 'FOREX',
    tag: 'forex',
    base: 'EUR',
    quote: 'GBP',
    aliases: ['EUR/GBP'],
  },
  {
    symbol: 'AUDJPY',
    name: 'Australian Dollar / Japanese Yen',
    category: 'FOREX',
    tag: 'forex',
    base: 'AUD',
    quote: 'JPY',
    aliases: ['AUD/JPY'],
  },
  {
    symbol: 'CADJPY',
    name: 'Canadian Dollar / Japanese Yen',
    category: 'FOREX',
    tag: 'forex',
    base: 'CAD',
    quote: 'JPY',
    aliases: ['CAD/JPY'],
  },
  {
    symbol: 'EURAUD',
    name: 'Euro / Australian Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'EUR',
    quote: 'AUD',
    aliases: ['EUR/AUD'],
  },
  {
    symbol: 'GBPAUD',
    name: 'British Pound / Australian Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'GBP',
    quote: 'AUD',
    aliases: ['GBP/AUD'],
  },
  {
    symbol: 'EURCAD',
    name: 'Euro / Canadian Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'EUR',
    quote: 'CAD',
    aliases: ['EUR/CAD'],
  },
  {
    symbol: 'GBPCAD',
    name: 'British Pound / Canadian Dollar',
    category: 'FOREX',
    tag: 'forex',
    base: 'GBP',
    quote: 'CAD',
    aliases: ['GBP/CAD'],
  },
  {
    symbol: 'CHFJPY',
    name: 'Swiss Franc / Japanese Yen',
    category: 'FOREX',
    tag: 'forex',
    base: 'CHF',
    quote: 'JPY',
    aliases: ['CHF/JPY'],
  },
  {
    symbol: 'USOIL',
    name: 'WTI Crude Oil',
    category: 'FOREX',
    tag: 'forex',
    single: 'USOIL',
    aliases: ['WTI', 'XTIUSD', 'CRUDE', 'OIL', 'CL'],
  },

  // ================= INDICES =================
  {
    symbol: 'NAS100',
    name: 'Nasdaq 100 CFD',
    category: 'INDICES',
    tag: 'indices',
    single: 'NAS100',
    aliases: ['US100', 'USTEC', 'NDX', 'NASDAQ'],
  },
  {
    symbol: 'US30',
    name: 'Dow Jones 30 CFD',
    category: 'INDICES',
    tag: 'indices',
    single: 'US30',
    aliases: ['DJ30', 'DJI', 'DOW', 'WALLST'],
  },
  {
    symbol: 'SPX500',
    name: 'S&P 500 CFD',
    category: 'INDICES',
    tag: 'indices',
    single: 'SPX500',
    aliases: ['US500', 'SPX', 'SP500'],
  },
  {
    symbol: 'NQ',
    name: 'E-mini Nasdaq-100 Futures',
    category: 'INDICES',
    tag: 'indices',
    single: 'NQ',
    aliases: ['NQ1!', 'MNQ'],
  },
  {
    symbol: 'ES',
    name: 'E-mini S&P 500 Futures',
    category: 'INDICES',
    tag: 'indices',
    single: 'ES',
    aliases: ['ES1!', 'MES'],
  },
  {
    symbol: 'YM',
    name: 'Mini Dow Futures',
    category: 'INDICES',
    tag: 'indices',
    single: 'YM',
    aliases: ['YM1!', 'MYM'],
  },
  {
    symbol: 'GER40',
    name: 'DAX 40 Germany',
    category: 'INDICES',
    tag: 'indices',
    single: 'GER40',
    aliases: ['DAX', 'DE40', 'DAX40', 'GER30'],
  },
  {
    symbol: 'UK100',
    name: 'FTSE 100 UK',
    category: 'INDICES',
    tag: 'indices',
    single: 'UK100',
    aliases: ['FTSE', 'FTSE100'],
  },
  {
    symbol: 'JP225',
    name: 'Nikkei 225 Japan',
    category: 'INDICES',
    tag: 'indices',
    single: 'JP225',
    aliases: ['NIKKEI', 'N225'],
  },
  {
    symbol: 'DXY',
    name: 'U.S. Dollar Currency Index',
    category: 'INDICES',
    tag: 'indices',
    single: 'DXY',
    aliases: ['USDX', 'DOLLAR INDEX'],
  },

  // ================= CRYPTO =================
  {
    symbol: 'BTCUSDT',
    name: 'Bitcoin / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'BTC',
    aliases: ['BTC/USDT', 'BTC/USD', 'BTCUSD', 'BITCOIN', 'BTC'],
  },
  {
    symbol: 'ETHUSDT',
    name: 'Ethereum / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'ETH',
    aliases: ['ETH/USDT', 'ETH/USD', 'ETHUSD', 'ETHEREUM', 'ETH'],
  },
  {
    symbol: 'SOLUSDT',
    name: 'Solana / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'SOL',
    aliases: ['SOL/USDT', 'SOL/USD', 'SOLUSD', 'SOLANA', 'SOL'],
  },
  {
    symbol: 'XRPUSDT',
    name: 'XRP / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'XRP',
    aliases: ['XRP/USDT', 'XRP/USD', 'XRPUSD', 'RIPPLE', 'XRP'],
  },
  {
    symbol: 'BNBUSDT',
    name: 'BNB / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'BNB',
    aliases: ['BNB/USDT', 'BNB/USD', 'BNBUSD', 'BINANCE', 'BNB'],
  },
  {
    symbol: 'DOGEUSDT',
    name: 'Dogecoin / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'DOGE',
    aliases: ['DOGE/USDT', 'DOGEUSD', 'DOGECOIN', 'DOGE'],
  },
  {
    symbol: 'ADAUSDT',
    name: 'Cardano / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'ADA',
    aliases: ['ADA/USDT', 'ADAUSD', 'CARDANO', 'ADA'],
  },
  {
    symbol: 'AVAXUSDT',
    name: 'Avalanche / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'AVAX',
    aliases: ['AVAX/USDT', 'AVAXUSD', 'AVALANCHE', 'AVAX'],
  },
  {
    symbol: 'LINKUSDT',
    name: 'Chainlink / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'LINK',
    aliases: ['LINK/USDT', 'LINKUSD', 'CHAINLINK', 'LINK'],
  },
  {
    symbol: 'SUIUSDT',
    name: 'Sui / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'SUI',
    aliases: ['SUI/USDT', 'SUIUSD', 'SUI'],
  },
  {
    symbol: 'TONUSDT',
    name: 'Toncoin / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'TON',
    aliases: ['TON/USDT', 'TONUSD', 'TONCOIN', 'TON'],
  },
  {
    symbol: 'LTCUSDT',
    name: 'Litecoin / TetherUS',
    category: 'CRYPTO',
    tag: 'crypto',
    single: 'LTC',
    aliases: ['LTC/USDT', 'LTCUSD', 'LITECOIN', 'LTC'],
  },

  // ================= STOCKS =================
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'NVDA',
    aliases: ['NVIDIA'],
  },
  {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'AAPL',
    aliases: ['APPLE'],
  },
  {
    symbol: 'TSLA',
    name: 'Tesla, Inc.',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'TSLA',
    aliases: ['TESLA'],
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'MSFT',
    aliases: ['MICROSOFT'],
  },
  {
    symbol: 'AMZN',
    name: 'Amazon.com, Inc.',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'AMZN',
    aliases: ['AMAZON'],
  },
  {
    symbol: 'META',
    name: 'Meta Platforms, Inc.',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'META',
    aliases: ['FACEBOOK', 'FB'],
  },
  {
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'GOOGL',
    aliases: ['GOOGLE', 'ALPHABET', 'GOOG'],
  },
  {
    symbol: 'AMD',
    name: 'Advanced Micro Devices',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'AMD',
    aliases: ['ADVANCED MICRO DEVICES'],
  },
  {
    symbol: 'NFLX',
    name: 'Netflix, Inc.',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'NFLX',
    aliases: ['NETFLIX'],
  },
  {
    symbol: 'COIN',
    name: 'Coinbase Global',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'COIN',
    aliases: ['COINBASE'],
  },
  {
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'SPY',
    aliases: ['SPDR'],
  },
  {
    symbol: 'QQQ',
    name: 'Invesco QQQ Trust',
    category: 'STOCKS',
    tag: 'stocks',
    single: 'QQQ',
    aliases: ['INVESCO QQQ'],
  },
];

const KNOWN_CURRENCIES = new Set([
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CHF',
  'AUD',
  'CAD',
  'NZD',
  'XAU',
  'XAG',
]);

export function normalizeSymbolKey(raw = '') {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\s/_-]+/g, '');
}

export function findSymbolMeta(rawSymbol = '') {
  const rawUpper = String(rawSymbol || '').trim().toUpperCase();
  if (!rawUpper) return null;
  const normalized = normalizeSymbolKey(rawUpper);

  const exact = SYMBOLS_CATALOG.find(
    (item) =>
      normalizeSymbolKey(item.symbol) === normalized ||
      (item.aliases && item.aliases.some((a) => normalizeSymbolKey(a) === normalized))
  );
  if (exact) return exact;

  if (rawUpper.includes('/')) {
    const [b, q] = rawUpper.split('/');
    if (b && q && KNOWN_CURRENCIES.has(b) && KNOWN_CURRENCIES.has(q)) {
      return {
        symbol: rawUpper,
        name: `${b} / ${q}`,
        category: 'FOREX',
        tag: 'forex',
        base: b,
        quote: q,
      };
    }
  } else if (normalized.length === 6) {
    const b = normalized.slice(0, 3);
    const q = normalized.slice(3, 6);
    if (KNOWN_CURRENCIES.has(b) && KNOWN_CURRENCIES.has(q)) {
      return {
        symbol: normalized,
        name: `${b} / ${q}`,
        category: 'FOREX',
        tag: 'forex',
        base: b,
        quote: q,
      };
    }
  }

  return {
    symbol: rawUpper,
    name: rawUpper,
    category: 'CUSTOM',
    tag: 'custom',
    single: rawUpper,
  };
}

export function filterSymbolsCatalog(query = '', category = 'ALL') {
  const qRaw = String(query || '').trim().toUpperCase();
  const qNorm = normalizeSymbolKey(qRaw);

  return SYMBOLS_CATALOG.filter((item) => {
    if (category && category !== 'ALL' && item.category !== category) {
      return false;
    }
    if (!qRaw) return true;
    const symNorm = normalizeSymbolKey(item.symbol);
    if (symNorm.includes(qNorm) || item.symbol.includes(qRaw)) return true;
    if (item.name.toUpperCase().includes(qRaw)) return true;
    if (item.aliases?.some((a) => normalizeSymbolKey(a).includes(qNorm) || a.includes(qRaw))) {
      return true;
    }
    return false;
  });
}
