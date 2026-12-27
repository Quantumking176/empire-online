import { STOCKS, REAL_ESTATE, ISLANDS, ALL_COLLECTION_ITEMS } from './data.js?v=13';
import { uid, getTotals, fmtCompact } from './engine.js?v=13';

const MP_CONFIG_KEY = 'empire_online_fb_url';
export const DEFAULT_FIREBASE_URL = 'https://business-empire001-default-rtdb.asia-southeast1.firebasedatabase.app';

export function getFirebaseUrl() {
  try {
    const saved = (localStorage.getItem(MP_CONFIG_KEY) || '').trim().replace(/\/+$/, '');
    return saved || DEFAULT_FIREBASE_URL;
  } catch {
    return DEFAULT_FIREBASE_URL;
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
  return [];
}

export function createInitialAuctions(market) {
  const sampleIsl = ISLANDS[0];
  return [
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
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
  if (controller) opts.signal = controller.signal;
  try {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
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

export async function pushMarketToOnline(state, includeOwners = false) {
  if (!getFirebaseUrl() || !state.room?.online || !state.room?.code) return false;
  const payload = {
    stocks: state.market.stocks,
    cryptos: state.market.cryptos,
    activeEvent: state.market.activeEvent || null,
    updatedAt: Date.now()
  };
  if (includeOwners) payload.owners = state.market.owners || {};
  await fbRequest(`rooms/${state.room.code}/market`, 'PATCH', payload);
  return true;
}

export async function claimOwnerOnline(roomCode, assetId, ownerInfo) {
  if (!getFirebaseUrl() || !roomCode || !assetId || !ownerInfo) return false;
  await fbRequest(`rooms/${roomCode}/market/owners/${assetId}`, 'PUT', ownerInfo);
  await fbRequest(`rooms/${roomCode}/market/updatedAt`, 'PUT', Date.now());
  return true;
}

export async function deleteOwnerOnline(roomCode, assetId) {
  if (!getFirebaseUrl() || !roomCode || !assetId) return false;
  await fbRequest(`rooms/${roomCode}/market/owners/${assetId}`, 'DELETE');
  await fbRequest(`rooms/${roomCode}/market/updatedAt`, 'PUT', Date.now());
  return true;
}

export async function removePlayerFromOnline(roomCode, playerId) {
  if (!getFirebaseUrl() || !roomCode || !playerId) return false;
  await fbRequest(`rooms/${roomCode}/players/${playerId}`, 'DELETE');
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

export async function sendInboxMessageOnline(roomCode, targetPlayerId, msg) {
  if (!getFirebaseUrl() || !roomCode || !targetPlayerId) return false;
  await fbRequest(`rooms/${roomCode}/inbox/${targetPlayerId}/${msg.id}`, 'PUT', msg);
  return true;
}

export async function fetchInboxOnline(roomCode, playerId) {
  if (!getFirebaseUrl() || !roomCode || !playerId) return null;
  return fbRequest(`rooms/${roomCode}/inbox/${playerId}`, 'GET');
}

export async function deleteInboxMessageOnline(roomCode, playerId, msgId) {
  if (!getFirebaseUrl() || !roomCode || !playerId || !msgId) return false;
  await fbRequest(`rooms/${roomCode}/inbox/${playerId}/${msgId}`, 'DELETE');
  return true;
}

export async function pushTrophyOnline(roomCode, trophyKey, data) {
  if (!getFirebaseUrl() || !roomCode || !trophyKey) return false;
  // Check if already claimed first so first-to-unlock wins cleanly
  const existing = await fbRequest(`rooms/${roomCode}/trophies/${trophyKey}`, 'GET');
  if (existing && existing.playerId) return existing;
  await fbRequest(`rooms/${roomCode}/trophies/${trophyKey}`, 'PUT', data);
  return data;
}

export async function pushChatOnline(roomCode, msg) {
  if (!getFirebaseUrl() || !roomCode || !msg) return false;
  await fbRequest(`rooms/${roomCode}/chat/${msg.id}`, 'PUT', msg);
  return true;
}

export async function pushFeedOnline(roomCode, text) {
  if (!getFirebaseUrl() || !roomCode || !text) return false;
  const id = uid('fd');
  await fbRequest(`rooms/${roomCode}/feed/${id}`, 'PUT', { id, text, at: Date.now() });
  return true;
}

export async function createOnlineRoom(roomCode, settings) {
  if (!getFirebaseUrl()) throw new Error('Firebase URL not configured');
  await fbRequest(`rooms/${roomCode}/meta`, 'PUT', {
    code: roomCode,
    startCash: settings.startCash ?? 0,
    goalAmount: settings.goalAmount || 0,
    timerEndsAt: settings.timerMinutes ? Date.now() + settings.timerMinutes * 60000 : 0,
    exclusiveAssets: settings.exclusiveAssets !== false,
    winnerId: null,
    winnerName: null,
    createdAt: Date.now()
  });
}

export async function setRoomWinnerOnline(roomCode, playerId, playerName) {
  if (!getFirebaseUrl() || !roomCode) return false;
  await fbRequest(`rooms/${roomCode}/meta`, 'PATCH', {
    winnerId: playerId,
    winnerName: playerName,
    wonAt: Date.now()
  });
  return true;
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

  // Remote online players only (no bots)
  if (state.room?.remotePlayers) {
    for (const p of Object.values(state.room.remotePlayers)) {
      if (!p || p.id === state.player.id || p.isBot) continue;
      entries.push({ ...p, isYou: false, isBot: false });
    }
  }

  entries.sort((a, b) => (b.fortune || 0) - (a.fortune || 0));
  return entries;
}
