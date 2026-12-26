import { STOCKS, REAL_ESTATE, ISLANDS, ALL_COLLECTION_ITEMS } from './data.js';
import { uid, getTotals, fmtCompact } from './engine.js';

const MP_CONFIG_KEY = 'empire_online_fb_url';

export function getFirebaseUrl() {
  try {
    return (localStorage.getItem(MP_CONFIG_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setFirebaseUrl(url) {
  const clean = (url || '').trim().replace(/\/+$/, '');
  try {
    if (clean) localStorage.setItem(MP_CONFIG_KEY, clean);
    else localStorage.removeItem(MP_CONFIG_KEY);
  } catch {
    // ignore
  }
  return clean;
}

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'EMP-';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function createInitialBots() {
  return [
    {
      id: 'bot_elena',
      name: 'Elena V.',
      isBot: true,
      cash: 42000,
      fortune: 145000,
      incomeHr: 6800,
      bizCount: 2,
      bankOpen: true,
      depositRate: 6.4,
      loanRate: 9.4,
      stocksOwned: { adnd: 500, toyoda: 800 },
      realEstate: [],
      islands: []
    },
    {
      id: 'bot_marcus',
      name: 'Marcus K.',
      isBot: true,
      cash: 115000,
      fortune: 380000,
      incomeHr: 19200,
      bizCount: 3,
      bankOpen: false,
      depositRate: 0,
      loanRate: 0,
      stocksOwned: { apextech: 400, renolt: 1200 },
      realEstate: [],
      islands: []
    },
    {
      id: 'bot_ravi',
      name: 'Ravi S.',
      isBot: true,
      cash: 28000,
      fortune: 92000,
      incomeHr: 4200,
      bizCount: 1,
      bankOpen: true,
      depositRate: 6.75,
      loanRate: 9.9,
      stocksOwned: { fort: 1500, heliosoil: 200 },
      realEstate: [],
      islands: []
    }
  ];
}

export function createInitialAuctions(market) {
  const sampleItem = ALL_COLLECTION_ITEMS.find(i => i.id === 'col_n1');
  const sampleIsl = ISLANDS[0];
  return [
    {
      id: uid('auc'),
      itemType: 'collectible',
      itemId: sampleItem.id,
      itemName: `${sampleItem.emoji} ${sampleItem.name}`,
      sellerId: 'bot_elena',
      sellerName: 'Elena V.',
      currentBid: Math.round(sampleItem.price * 0.8),
      highestBidderId: 'bot_marcus',
      highestBidderName: 'Marcus K.',
      endsAt: Date.now() + 1000 * 60 * 12
    },
    {
      id: uid('auc'),
      itemType: 'island',
      itemId: sampleIsl.id,
      itemName: `🏝️ ${sampleIsl.name}`,
      sellerId: 'system',
      sellerName: 'Room Market',
      currentBid: Math.round(sampleIsl.price * 0.75),
      highestBidderId: null,
      highestBidderName: 'No bids yet',
      endsAt: Date.now() + 1000 * 60 * 25
    }
  ];
}

export function tickBots(state, logEvent) {
  if (!state.room?.botsEnabled) return;
  const bots = state.room.bots || [];
  const market = state.market;
  for (const bot of bots) {
    // Passive growth scaled gently
    bot.incomeHr = Math.max(1800, bot.incomeHr * (1 + Math.random() * 0.008));
    bot.cash += (bot.incomeHr / 3600) * 4;
    bot.fortune = Math.max(bot.fortune + (bot.incomeHr / 3600) * 4.6, bot.cash * 1.45);

    // Occasional live stock trade moving the shared pool
    if (Math.random() < 0.08) {
      const s = STOCKS[Math.floor(Math.random() * STOCKS.length)];
      const m = market.stocks[s.id];
      if (m && m.available > 5000 && bot.cash > m.price * 25) {
        const qty = Math.min(250, Math.floor((bot.cash * 0.12) / m.price));
        if (qty > 0) {
          bot.cash -= qty * m.price;
          m.available = Math.max(0, m.available - qty);
          bot.stocksOwned[s.id] = (bot.stocksOwned[s.id] || 0) + qty;
          // Small price nudge
          m.price = Number((m.price * (1 + Math.min(0.012, qty / 50000))).toFixed(2));
        }
      }
    }

    // Occasional exclusive property purchase if enabled and affordable
    if (state.room.exclusiveAssets && Math.random() < 0.03) {
      const unowned = REAL_ESTATE.find(r => !market.owners[r.id] && bot.cash >= r.price * 1.15);
      if (unowned) {
        bot.cash -= unowned.price;
        bot.incomeHr += unowned.rentPerHour;
        bot.realEstate.push(unowned.id);
        market.owners[unowned.id] = {
          playerId: bot.id,
          playerName: bot.name,
          price: unowned.price
        };
        if (logEvent) logEvent(`${bot.name} bought ${unowned.name}!`);
      }
    }

    // Occasional auction bid
    if (Math.random() < 0.025 && state.auctions?.length) {
      const auc = state.auctions[0];
      if (auc && auc.endsAt > Date.now() && auc.highestBidderId !== bot.id && bot.cash > auc.currentBid * 1.15) {
        const bid = Math.round(auc.currentBid * 1.1);
        auc.currentBid = bid;
        auc.highestBidderId = bot.id;
        auc.highestBidderName = bot.name;
        if (logEvent) logEvent(`${bot.name} bid ${fmtCompact(bid)} on ${auc.itemName}`);
      }
    }
  }
}

// ---------- Firebase RTDB REST helpers (Zero-dependency Online Sync) ----------

async function fbRequest(path, method = 'GET', body = null) {
  const base = getFirebaseUrl();
  if (!base) return null;
  const url = `${base}/${path}.json`;
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== null) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function pushPlayerToOnline(state) {
  if (!getFirebaseUrl() || !state.room?.online || !state.room?.code) return false;
  const t = getTotals(state.player, state.market);
  const summary = {
    id: state.player.id,
    name: state.player.name,
    cash: Math.round(state.player.cash),
    fortune: Math.round(t.fortune),
    incomeHr: Math.round(t.totalIncomeHr),
    bizCount: state.player.businesses.length,
    bankOpen: state.player.businesses.some(b => !b.isMerger && b.id === 'bank'),
    depositRate: state.player.businesses.find(b => b.id === 'bank')?.depositRate ?? 6.3,
    loanRate: state.player.businesses.find(b => b.id === 'bank')?.loanRate ?? 9.6,
    updatedAt: Date.now()
  };
  await fbRequest(`rooms/${state.room.code}/players/${state.player.id}`, 'PUT', summary);
  return true;
}

export async function pushMarketToOnline(state) {
  if (!getFirebaseUrl() || !state.room?.online || !state.room?.code) return false;
  await fbRequest(`rooms/${state.room.code}/market`, 'PATCH', {
    stocks: state.market.stocks,
    cryptos: state.market.cryptos,
    owners: state.market.owners || {},
    activeEvent: state.market.activeEvent || null,
    updatedAt: Date.now()
  });
  return true;
}

export async function pushAuctionsToOnline(state) {
  if (!getFirebaseUrl() || !state.room?.online || !state.room?.code) return false;
  await fbRequest(`rooms/${state.room.code}/auctions`, 'PUT', state.auctions || []);
  return true;
}

export async function sendDealOnline(roomCode, deal) {
  if (!getFirebaseUrl() || !roomCode) return false;
  await fbRequest(`rooms/${roomCode}/deals/${deal.id}`, 'PUT', deal);
  return true;
}

export async function fetchRoomOnline(roomCode) {
  if (!getFirebaseUrl() || !roomCode) return null;
  return fbRequest(`rooms/${roomCode}`, 'GET');
}

export async function createOnlineRoom(roomCode, settings) {
  if (!getFirebaseUrl()) throw new Error('Firebase URL not configured');
  await fbRequest(`rooms/${roomCode}/meta`, 'PUT', {
    code: roomCode,
    startCash: settings.startCash,
    goalAmount: settings.goalAmount,
    exclusiveAssets: settings.exclusiveAssets,
    createdAt: Date.now()
  });
}

export function buildLeaderboard(state) {
  const t = getTotals(state.player, state.market);
  const entries = [
    {
      id: state.player.id,
      name: state.player.name,
      isYou: true,
      isBot: false,
      fortune: t.fortune,
      cash: state.player.cash,
      incomeHr: t.totalIncomeHr,
      bizCount: state.player.businesses.length,
      bankOpen: state.player.businesses.some(b => !b.isMerger && b.id === 'bank'),
      depositRate: state.player.businesses.find(b => b.id === 'bank')?.depositRate ?? 6.3,
      loanRate: state.player.businesses.find(b => b.id === 'bank')?.loanRate ?? 9.6
    }
  ];

  // Remote online players
  if (state.room?.remotePlayers) {
    for (const p of Object.values(state.room.remotePlayers)) {
      if (!p || p.id === state.player.id) continue;
      entries.push({ ...p, isYou: false, isBot: false });
    }
  }

  // Bots
  if (state.room?.botsEnabled && state.room?.bots) {
    for (const b of state.room.bots) {
      entries.push({ ...b, isYou: false, isBot: true });
    }
  }

  entries.sort((a, b) => (b.fortune || 0) - (a.fortune || 0));
  return entries;
}
