import {
  BUSINESS_CATEGORIES,
  BUSINESS_MERGERS,
  STOCKS,
  CRYPTOS,
  REAL_ESTATE,
  ALL_VEHICLES,
  ISLANDS,
  ALL_COLLECTION_ITEMS,
  INSIGNIAS
} from './data.js?v=13';

const SAVE_KEY = 'empire_online_save_v1';

export function fmtMoney(n, decimals = 2) {
  if (!Number.isFinite(n)) return '$ 0.00';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${sign}$ ${(abs / 1e12).toFixed(2)} T`;
  if (abs >= 1e9) return `${sign}$ ${(abs / 1e9).toFixed(2)} B`;
  if (abs >= 1e6) return `${sign}$ ${(abs / 1e6).toFixed(2)} M`;
  return `${sign}$ ${abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

export function fmtCompact(n) {
  if (!Number.isFinite(n)) return '$0';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

export function fmtInt(n) {
  return Math.floor(n || 0).toLocaleString('en-US');
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createInitialPlayer(name = 'You', startCash = 0) {
  return {
    id: uid('p'),
    name,
    cardLast4: String(Math.floor(1000 + Math.random() * 9000)),
    cash: startCash,
    clickLevel: 1,
    clickProgress: 0,
    businesses: [], // { uid, id, stage, earned, loanRate, depositRate, vault, isMerger }
    stocks: {}, // { stockId: { qty, avgCost } }
    cryptos: {}, // { cryptoId: { qty, avgCost } }
    realEstate: [], // array of property ids
    cars: [],
    aircraft: [],
    yachts: [],
    islands: [],
    collectibles: [], // array of item ids
    bankDeposits: [], // { toPlayerId, toPlayerName, amount, rate, createdAt }
    bankLoans: [], // { fromPlayerId, fromPlayerName, amount, rate, createdAt }
    stats: {
      earnedClicker: 0,
      earnedBusiness: 0,
      earnedRent: 0,
      earnedDividends: 0,
      earnedTrading: 0,
      earnedCrypto: 0,
      earnedJewelry: 0
    },
    lastTick: Date.now()
  };
}

export function getClickPayout() {
  return 10;
}

export function getClickLevelTarget(level) {
  return Math.floor(1000 * Math.pow(2.15, level - 1));
}

export function getBizCat(id) {
  return BUSINESS_CATEGORIES.find(b => b.id === id);
}

export function getMergerDef(id) {
  return BUSINESS_MERGERS.find(m => m.id === id);
}

export function getBizIncomePerHour(biz) {
  if (biz.isMerger) {
    const m = getMergerDef(biz.id);
    return m ? m.incomePerHour * (1 + (biz.stage - 1) * 0.25) : 0;
  }
  const cat = getBizCat(biz.id);
  if (!cat) return 0;
  let inc = cat.baseIncome * Math.pow(cat.incomeMult, biz.stage - 1);
  if (cat.isBank) {
    const loan = biz.loanRate ?? 9.6;
    const dep = biz.depositRate ?? 6.3;
    const spread = Math.max(0.2, loan - dep);
    // Sweet spot around 9.6 / 6.3
    const efficiency = Math.min(1.8, Math.max(0.35, (spread / 3.3) * (1.25 - Math.abs(dep - 6.3) * 0.08)));
    inc *= efficiency;
  }
  return inc;
}

export function getBizUpgradeCost(biz) {
  if (biz.isMerger) {
    const m = getMergerDef(biz.id);
    return m ? Math.floor(m.openCost * 0.45 * Math.pow(1.55, biz.stage - 1)) : 0;
  }
  const cat = getBizCat(biz.id);
  if (!cat) return 0;
  return Math.floor(cat.upgradeBase * Math.pow(cat.upgradeMult, biz.stage - 1));
}

export function getTotals(player, market) {
  let bizValue = 0;
  let bizIncomeHr = 0;
  for (const b of player.businesses) {
    const cat = b.isMerger ? getMergerDef(b.id) : getBizCat(b.id);
    const base = b.isMerger ? (cat?.openCost || 0) : (cat?.cost || 0);
    bizValue += base * Math.pow(1.38, b.stage - 1) + (b.vault || 0);
    bizIncomeHr += getBizIncomePerHour(b);
  }

  let stockValue = 0;
  let stockCost = 0;
  let dividendHr = 0;
  for (const [sid, pos] of Object.entries(player.stocks || {})) {
    if (!pos || pos.qty <= 0) continue;
    const def = STOCKS.find(s => s.id === sid);
    const price = market?.stocks?.[sid]?.price ?? def?.price ?? 0;
    const val = pos.qty * price;
    stockValue += val;
    stockCost += pos.qty * pos.avgCost;
    // Dividend period = 3 hours
    dividendHr += (val * ((def?.dividendPct || 0) / 100)) / 3;
  }

  let cryptoValue = 0;
  let cryptoCost = 0;
  for (const [cid, pos] of Object.entries(player.cryptos || {})) {
    if (!pos || pos.qty <= 0) continue;
    const def = CRYPTOS.find(c => c.id === cid);
    const price = market?.cryptos?.[cid]?.price ?? def?.price ?? 0;
    cryptoValue += pos.qty * price;
    cryptoCost += pos.qty * pos.avgCost;
  }

  let reValue = 0;
  let rentHr = 0;
  for (const pid of player.realEstate || []) {
    const prop = REAL_ESTATE.find(r => r.id === pid);
    if (prop) {
      reValue += prop.price;
      rentHr += prop.rentPerHour;
    }
  }

  let transportValue = 0;
  for (const vid of [...(player.cars || []), ...(player.aircraft || []), ...(player.yachts || [])]) {
    const v = ALL_VEHICLES.find(x => x.id === vid);
    if (v) transportValue += v.price;
  }

  let islandsValue = 0;
  for (const iid of player.islands || []) {
    const isl = ISLANDS.find(x => x.id === iid);
    if (isl) islandsValue += isl.price;
  }

  let collectionsValue = 0;
  for (const colId of player.collectibles || []) {
    const it = ALL_COLLECTION_ITEMS.find(x => x.id === colId);
    if (it) collectionsValue += it.price;
  }

  const bankDepValue = (player.bankDeposits || []).reduce((s, d) => s + (d.amount || 0), 0);
  const bankLoanValue = (player.bankLoans || []).reduce((s, l) => s + (l.amount || 0), 0);

  const fortune =
    player.cash +
    bankDepValue -
    bankLoanValue +
    bizValue +
    stockValue +
    reValue +
    transportValue +
    collectionsValue +
    cryptoValue +
    islandsValue;

  const totalIncomeHr = bizIncomeHr + rentHr + dividendHr;

  return {
    balance: player.cash + bankDepValue - bankLoanValue,
    bizValue,
    bizIncomeHr,
    stockValue,
    stockCost,
    dividendHr,
    cryptoValue,
    cryptoCost,
    reValue,
    rentHr,
    transportValue,
    collectionsValue,
    islandsValue,
    fortune,
    totalIncomeHr
  };
}

export function checkMergerReq(player, market, req) {
  const totals = getTotals(player, market);
  let cur = 0;
  if (req.type === 'bizStage') {
    const best = player.businesses
      .filter(b => !b.isMerger && b.id === req.bizId)
      .reduce((m, b) => Math.max(m, b.stage), 0);
    cur = best;
  } else if (req.type === 'bizEarned') {
    cur = player.businesses
      .filter(b => !b.isMerger && b.id === req.bizId)
      .reduce((s, b) => s + (b.earned || 0), 0);
  } else if (req.type === 'reValue') {
    cur = totals.reValue;
  } else if (req.type === 'islands') {
    cur = (player.islands || []).length;
  } else if (req.type === 'cryptoValue') {
    cur = totals.cryptoValue;
  } else if (req.type === 'stockValue') {
    cur = totals.stockValue;
  } else if (req.type === 'bankVault') {
    cur = player.businesses
      .filter(b => !b.isMerger && b.id === 'bank')
      .reduce((m, b) => Math.max(m, b.vault || 0), 0);
  }
  return { cur, target: req.target, done: cur >= req.target };
}

export function getUnlockedInsignias(player, market) {
  const t = getTotals(player, market);
  const ownedStocks = Object.values(player.stocks || {}).filter(p => p.qty > 0).length;
  const mergerCount = player.businesses.filter(b => b.isMerger).length;
  const map = {
    richman: t.fortune >= 1e6,
    investor: ownedStocks >= 10 && t.stockValue >= 1e7,
    empire: (player.stats.earnedBusiness || 0) >= 1e8,
    monopoly: t.fortune >= 5e8 && mergerCount >= 1,
    owner: t.fortune >= 5e10
  };
  return INSIGNIAS.map(ins => ({ ...ins, unlocked: !!map[ins.id] }));
}

export function createInitialMarket() {
  const stocks = {};
  for (const s of STOCKS) {
    const history = [];
    let p = s.price * 0.94;
    for (let i = 0; i < 24; i++) {
      p = Math.max(1, p * (1 + (Math.random() - 0.47) * s.volatility * 1.4));
      history.push(Number(p.toFixed(2)));
    }
    stocks[s.id] = {
      price: Number(history[history.length - 1].toFixed(2)),
      prevPrice: Number(history[history.length - 2].toFixed(2)),
      available: s.totalShares,
      history
    };
  }
  const cryptos = {};
  for (const c of CRYPTOS) {
    const history = [];
    let p = c.price * 0.96;
    for (let i = 0; i < 24; i++) {
      p = Math.max(0.01, p * (1 + (Math.random() - 0.49) * c.volatility * 1.6));
      history.push(Number(p.toFixed(c.price < 2 ? 4 : 2)));
    }
    cryptos[c.id] = {
      price: history[history.length - 1],
      prevPrice: history[history.length - 2],
      history
    };
  }
  return {
    stocks,
    cryptos,
    owners: {}, // { propOrIslandId: { playerId, playerName, price } }
    activeEvent: null, // { id, label, expiresAt }
    updatedAt: Date.now()
  };
}

export function tickMarket(market, activeEvent) {
  for (const s of STOCKS) {
    const m = market.stocks[s.id];
    if (!m) continue;
    let drift = (Math.random() - 0.495) * s.volatility;
    if (activeEvent) {
      if (activeEvent.target === 'stocks') drift += (activeEvent.mult - 1) * 0.25;
      if (activeEvent.target === 'tech' && (s.sector === 'Tech' || s.sector === 'EV' || s.sector === 'Space')) drift += 0.018;
      if (activeEvent.target === 'energy' && s.sector === 'Energy') drift += 0.022;
    }
    const next = Math.max(0.5, Number((m.price * (1 + drift)).toFixed(2)));
    m.prevPrice = m.price;
    m.price = next;
    m.history.push(next);
    if (m.history.length > 36) m.history.shift();
  }
  for (const c of CRYPTOS) {
    const m = market.cryptos[c.id];
    if (!m) continue;
    let drift = (Math.random() - 0.498) * c.volatility;
    if (activeEvent && activeEvent.target === 'crypto') {
      drift += (activeEvent.mult - 1) * 0.3;
    }
    const dp = c.price < 2 ? 4 : 2;
    const next = Math.max(0.01, Number((m.price * (1 + drift)).toFixed(dp)));
    m.prevPrice = m.price;
    m.price = next;
    m.history.push(next);
    if (m.history.length > 36) m.history.shift();
  }
  market.updatedAt = Date.now();
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizePlayer(raw, fallbackName = 'You') {
  const base = createInitialPlayer(fallbackName, 0);
  if (!raw || typeof raw !== 'object') return base;
  const arr = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  return {
    ...base,
    ...raw,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : fallbackName,
    cardLast4: raw.cardLast4 || base.cardLast4,
    cash: Number.isFinite(Number(raw.cash)) ? Number(raw.cash) : 0,
    clickLevel: Number(raw.clickLevel) || 1,
    clickProgress: Number(raw.clickProgress) || 0,
    businesses: arr(raw.businesses).filter(Boolean),
    stocks: obj(raw.stocks),
    cryptos: obj(raw.cryptos),
    realEstate: arr(raw.realEstate).filter(Boolean),
    cars: arr(raw.cars).filter(Boolean),
    aircraft: arr(raw.aircraft).filter(Boolean),
    yachts: arr(raw.yachts).filter(Boolean),
    islands: arr(raw.islands).filter(Boolean),
    collectibles: arr(raw.collectibles).filter(Boolean),
    bankDeposits: arr(raw.bankDeposits).filter(Boolean),
    bankLoans: arr(raw.bankLoans).filter(Boolean),
    stats: { ...base.stats, ...obj(raw.stats) },
    lastTick: Number(raw.lastTick) || Date.now()
  };
}

export function loadLocalState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
