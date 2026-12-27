import {
  BUSINESS_CATEGORIES,
  BUSINESS_MERGERS,
  STOCKS,
  CRYPTOS,
  REAL_ESTATE,
  CARS,
  AIRCRAFT,
  YACHTS,
  ISLANDS,
  COLLECTIONS,
  MARKET_EVENTS,
  ALL_COLLECTION_ITEMS
} from './data.js?v=13';
import {
  fmtMoney,
  fmtCompact,
  fmtInt,
  uid,
  escapeHtml,
  normalizePlayer,
  createInitialPlayer,
  createInitialMarket,
  getClickPayout,
  getBizCat,
  getMergerDef,
  getBizIncomePerHour,
  getBizUpgradeCost,
  getTotals,
  checkMergerReq,
  getUnlockedInsignias,
  tickMarket,
  loadLocalState,
  saveLocalState
} from './engine.js?v=13';
import {
  getFirebaseUrl,
  generateRoomCode,
  createInitialAuctions,
  pushPlayerToOnline,
  pushMarketToOnline,
  claimOwnerOnline,
  deleteOwnerOnline,
  removePlayerFromOnline,
  pushAuctionsToOnline,
  sendInboxMessageOnline,
  fetchInboxOnline,
  deleteInboxMessageOnline,
  pushTrophyOnline,
  pushFeedOnline,
  pushChatOnline,
  fetchRoomOnline,
  createOnlineRoom,
  setRoomWinnerOnline,
  buildLeaderboard
} from './multiplayer.js?v=13';
import {
  getFirebaseApiKey,
  setFirebaseApiKey,
  getAuthSession,
  signUpWithEmail,
  signInWithEmail,
  startGoogleRedirectLogin,
  handleGoogleRedirectCallback,
  exchangeGoogleIdToken,
  consumeNativeGoogleToken,
  signOutAccount,
  saveCloudProgress,
  loadCloudProgress
} from './auth.js?v=13';

const APP_VERSION = '13';

// ======================== STATE ========================
let state = loadLocalState();
if (!state || !state.player || !state.market) {
  const m = createInitialMarket();
  state = {
    player: createInitialPlayer('You', 0),
    market: m,
    auctions: createInitialAuctions(m),
    room: {
      code: 'LOCAL',
      online: false,
      startCash: 0,
      goalAmount: 0,
      exclusiveAssets: true,
      botsEnabled: false,
      bots: [],
      remotePlayers: {}
    },
    feed: ['Welcome to Business Empire! Tap the Room pill to create or join an online room with friends.'],
    chat: [],
    inbox: []
  };
  saveLocalState(state);
} else {
  // Normalize & migrate older saves: disable bots, remove bot auctions, ensure required structures exist
  state.player = normalizePlayer(state.player);
  state.market.owners = state.market.owners || {};
  state.room = state.room || { code: 'LOCAL', online: false, startCash: 0, goalAmount: 0, exclusiveAssets: true, remotePlayers: {} };
  state.room.botsEnabled = false;
  state.room.bots = [];
  state.room.remotePlayers = state.room.remotePlayers || {};
  state.room.trophies = state.room.trophies || {};
  state.chat = Array.isArray(state.chat) ? state.chat : [];
  state.inbox = Array.isArray(state.inbox) ? state.inbox : [];
  state.feed = Array.isArray(state.feed) ? state.feed : ['Welcome to Business Empire!'];
  if (Array.isArray(state.auctions)) {
    state.auctions = state.auctions.filter(a => !String(a.sellerId || '').startsWith('bot_'));
  } else {
    state.auctions = createInitialAuctions(state.market);
  }
  saveLocalState(state);
}

// Check URL invite code (?room=EMP-XXXX)
const urlParams = new URLSearchParams(window.location.search);
const inviteRoom = urlParams.get('room');

let ui = {
  tab: 'earnings', // earnings | business | investing | multiplayer | items | profile
  investSub: 'shares', // shares | realestate | crypto
  mpSub: 'leaderboard', // leaderboard | deals | room
  subView: null, // null | startBiz | mergers | stockMarket | stockDetail | reMarket | myProps | cryptoExchange | cryptoDetail | carShop | aircraftShop | yachtShop | garage | hangar | harbor | islands | collectionDetail | insignia
  selectedId: null,
  stockFilter: 'highest_div',
  cryptoFilter: 'hot',
  reSort: 'cheap',
  storageSort: 'expensive'
};

// ======================== DOM HELPERS ========================
const $ = sel => document.querySelector(sel);
const mainEl = $('#main-content');
const topBarEl = $('#top-bar');
const modalOverlay = $('#modal-overlay');
const modalBody = $('#modal-body');
const toastContainer = $('#toast-container');

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 250);
  }, 2800);
}

function addFeed(msg, syncOnline = false) {
  state.feed = [msg, ...(state.feed || [])].slice(0, 20);
  if (syncOnline && state.room?.online && state.room?.code) {
    pushFeedOnline(state.room.code, msg).catch(() => {});
  }
}

async function copyText(text, label = 'Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    toast(label, 'success');
  } catch {
    toast(`Copy manually: ${text}`);
  }
}

function getPendingOffers() {
  return (state.inbox || []).filter(m => m && (m.type === 'buy_offer'));
}

function claimTrophyIfFirst(key, label) {
  state.room.trophies = state.room.trophies || {};
  if (state.room.trophies[key]) return;
  const entry = { key, label, playerId: state.player.id, playerName: state.player.name, at: Date.now() };
  if (state.room.online && state.room.code) {
    pushTrophyOnline(state.room.code, key, entry).then(res => {
      if (res) {
        state.room.trophies[key] = res;
        if (res.playerId === state.player.id) {
          addFeed(`🏆 FIRST IN ROOM: ${state.player.name} unlocked ${label}!`, true);
          toast(`🏆 First in room: ${label}!`, 'success');
        }
        saveLocalState(state);
      }
    }).catch(() => {});
  } else {
    state.room.trophies[key] = entry;
    addFeed(`🏆 Unlocked ${label}!`);
  }
}

function checkTrophiesAndRace() {
  const ins = getUnlockedInsignias(state.player, state.market);
  for (const x of ins) {
    if (x.unlocked) claimTrophyIfFirst(`ins_${x.id}`, x.name);
  }
  for (const b of state.player.businesses) {
    if (b.isMerger) {
      const m = getMergerDef(b.id);
      if (m) claimTrophyIfFirst(`mrg_${m.id}`, `${m.name} Merger`);
    }
  }
  // Timed Season / Race check
  const goal = state.room.goalAmount || 0;
  const timerEnds = state.room.timerEndsAt || 0;
  if (!state.room.winnerId && goal > 0) {
    const t = getTotals(state.player, state.market);
    if (t.fortune >= goal) {
      state.room.winnerId = state.player.id;
      state.room.winnerName = state.player.name;
      addFeed(`🎉 ${state.player.name} WON THE RACE to ${fmtCompact(goal)}!`, true);
      toast(`🎉 YOU WON the race to ${fmtCompact(goal)}!`, 'success');
      if (state.room.online) setRoomWinnerOnline(state.room.code, state.player.id, state.player.name).catch(() => {});
      saveLocalState(state);
    }
  }
  if (!state.room.winnerId && timerEnds > 0 && Date.now() >= timerEnds) {
    const lb = buildLeaderboard(state);
    if (lb.length > 0) {
      const top = lb[0];
      state.room.winnerId = top.id;
      state.room.winnerName = top.name;
      addFeed(`🏁 TIME UP! ${top.name} won with ${fmtCompact(top.fortune)}!`, true);
      toast(`🏁 Race finished! Winner: ${top.name}`, 'success');
      if (state.room.online) setRoomWinnerOnline(state.room.code, top.id, top.name).catch(() => {});
      saveLocalState(state);
    }
  }
}

async function processOnlineInbox() {
  if (!state.room.online || !getFirebaseUrl()) return;
  try {
    const data = await fetchInboxOnline(state.room.code, state.player.id);
    if (!data) return;
    state.inbox = state.inbox || [];
    for (const [msgId, msg] of Object.entries(data)) {
      if (!msg) continue;
      if (msg.type === 'wire') {
        state.player.cash += Number(msg.amount || 0);
        addFeed(`💸 Received ${fmtCompact(msg.amount)} from ${msg.fromName}!`);
        toast(`💸 Received ${fmtCompact(msg.amount)} from ${msg.fromName}!`, 'success');
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'bank_deposit_in') {
        const bank = state.player.businesses.find(b => !b.isMerger && b.id === 'bank');
        if (bank) bank.vault = (bank.vault || 0) + Number(msg.amount || 0);
        toast(`🏦 ${msg.fromName} deposited ${fmtCompact(msg.amount)} in your bank!`, 'success');
        addFeed(`🏦 ${msg.fromName} deposited ${fmtCompact(msg.amount)} in ${state.player.name}'s bank!`);
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'bank_withdraw_in') {
        const bank = state.player.businesses.find(b => !b.isMerger && b.id === 'bank');
        if (bank) bank.vault = Math.max(0, (bank.vault || 0) - Number(msg.amount || 0));
        toast(`🏦 ${msg.fromName} withdrew ${fmtCompact(msg.amount)} from your bank.`);
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'bank_loan_in') {
        toast(`🏦 ${msg.fromName} borrowed ${fmtCompact(msg.amount)} from your bank!`);
        addFeed(`🏦 ${msg.fromName} borrowed ${fmtCompact(msg.amount)} from ${state.player.name}'s bank!`);
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'bank_repay_in') {
        const bank = state.player.businesses.find(b => !b.isMerger && b.id === 'bank');
        if (bank) bank.vault = (bank.vault || 0) + Number(msg.interest || 0);
        toast(`🏦 ${msg.fromName} repaid ${fmtCompact(msg.amount)} loan!`, 'success');
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'auction_refund') {
        state.player.cash += Number(msg.amount || 0);
        toast(`🔨 Outbid on ${msg.itemName}! Refunded ${fmtCompact(msg.amount)}.`);
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'auction_payout') {
        state.player.cash += Number(msg.amount || 0);
        toast(`🔨 Auction sold! +${fmtCompact(msg.amount)} for ${msg.itemName}`, 'success');
        addFeed(`🔨 ${msg.itemName} sold for ${fmtCompact(msg.amount)}!`);
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'offer_accepted') {
        if (msg.itemType === 're' && !state.player.realEstate.includes(msg.itemId)) state.player.realEstate.push(msg.itemId);
        if (msg.itemType === 'island' && !state.player.islands.includes(msg.itemId)) state.player.islands.push(msg.itemId);
        state.market.owners[msg.itemId] = { playerId: state.player.id, playerName: state.player.name, price: msg.amount };
        toast(`🤝 ${msg.fromName} accepted your offer for ${msg.itemName}!`, 'success');
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'offer_declined') {
        state.player.cash += Number(msg.amount || 0);
        toast(`Offer declined for ${msg.itemName}. Refunded ${fmtCompact(msg.amount)}.`);
        await deleteInboxMessageOnline(state.room.code, state.player.id, msgId);
      } else if (msg.type === 'buy_offer') {
        if (!state.inbox.some(x => x.id === msg.id)) {
          state.inbox.push(msg);
          toast(`📩 New offer: ${fmtCompact(msg.amount)} for ${msg.itemName}!`);
        }
      }
    }
    saveLocalState(state);
    if (state.room.online) pushPlayerToOnline(state).catch(() => {});
    updateTopBar();
  } catch {
    // ignore transient network errors
  }
}

function settleExpiredAuctions() {
  const now = Date.now();
  const kept = [];
  let changed = false;
  for (const a of state.auctions || []) {
    if (a.endsAt > now) {
      kept.push(a);
      continue;
    }
    changed = true;
    if (a.highestBidderId === state.player.id) {
      // Cash was already escrowed when placing the bid (except legacy bids)
      const needsPay = !a.escrowed;
      if (!needsPay || state.player.cash >= a.currentBid) {
        if (needsPay) state.player.cash -= a.currentBid;
        if (a.itemType === 'collectible' && !state.player.collectibles.includes(a.itemId)) state.player.collectibles.push(a.itemId);
        if (a.itemType === 're' && !state.player.realEstate.includes(a.itemId)) state.player.realEstate.push(a.itemId);
        if (a.itemType === 'island' && !state.player.islands.includes(a.itemId)) state.player.islands.push(a.itemId);
        if (a.itemType === 're' || a.itemType === 'island') {
          const ownerInfo = { playerId: state.player.id, playerName: state.player.name, price: a.currentBid };
          state.market.owners[a.itemId] = ownerInfo;
          if (state.room.online) claimOwnerOnline(state.room.code, a.itemId, ownerInfo).catch(() => {});
        }
        toast(`🏆 You won auction: ${a.itemName}!`, 'success');
        addFeed(`🏆 ${state.player.name} won ${a.itemName} for ${fmtCompact(a.currentBid)}!`, true);
        if (state.room.online && a.sellerId && a.sellerId !== 'system' && a.sellerId !== state.player.id) {
          sendInboxMessageOnline(state.room.code, a.sellerId, {
            id: uid('msg'), type: 'auction_payout', amount: a.currentBid, itemName: a.itemName, fromName: state.player.name
          }).catch(() => {});
        }
      }
    } else if (a.sellerId === state.player.id && !a.highestBidderId) {
      // Unsold: return item to seller
      if (a.itemType === 'collectible' && !state.player.collectibles.includes(a.itemId)) state.player.collectibles.push(a.itemId);
      if (a.itemType === 're' && !state.player.realEstate.includes(a.itemId)) state.player.realEstate.push(a.itemId);
      if (a.itemType === 'island' && !state.player.islands.includes(a.itemId)) state.player.islands.push(a.itemId);
      toast(`Auction expired unsold: ${a.itemName}`);
    }
  }
  if (changed) {
    state.auctions = kept;
    saveLocalState(state);
    if (state.room.online) pushAuctionsToOnline(state).catch(() => {});
  }
}

function openModal(html) {
  modalBody.innerHTML = html;
  modalOverlay.classList.remove('hidden');
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalBody.innerHTML = '';
}

modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) closeModal();
});

function updateTopBar() {
  const pill = $('#room-pill-label');
  const dot = $('#mp-status-dot');
  const mpBadge = $('#mp-nav-badge');
  topBarEl.classList.toggle('earnings-mode', ui.tab === 'earnings' && !ui.subView);
  if (pill && dot) {
    if (state.room.online && state.room.code && state.room.code !== 'LOCAL') {
      pill.textContent = `${state.room.code} • Online`;
      dot.classList.add('online');
    } else {
      pill.textContent = 'Offline • Tap to Join';
      dot.classList.remove('online');
    }
  }
  const offers = getPendingOffers().length;
  if (mpBadge) mpBadge.classList.toggle('hidden', offers === 0);
  const itemsBtn = $('#btn-items-top');
  if (itemsBtn) itemsBtn.classList.toggle('active', ui.tab === 'items');

  const eb = $('#event-banner');
  if (state.room.winnerName) {
    eb.innerHTML = `<span>🏆 WINNER: <strong>${escapeHtml(state.room.winnerName)}</strong></span><span>${state.room.goalAmount ? fmtCompact(state.room.goalAmount) + ' Race' : 'Season Over'}</span>`;
    eb.classList.remove('hidden');
  } else if (state.market.activeEvent && state.market.activeEvent.expiresAt > Date.now()) {
    const secs = Math.max(0, Math.ceil((state.market.activeEvent.expiresAt - Date.now()) / 1000));
    eb.innerHTML = `<span>${escapeHtml(state.market.activeEvent.label)}</span><span class="mono">${secs}s</span>`;
    eb.classList.remove('hidden');
  } else if (state.room.timerEndsAt && state.room.timerEndsAt > Date.now()) {
    const mins = Math.max(1, Math.ceil((state.room.timerEndsAt - Date.now()) / 60000));
    eb.innerHTML = `<span>🏁 Race Mode${state.room.goalAmount ? ` • Goal ${fmtCompact(state.room.goalAmount)}` : ''}</span><span class="mono">${mins}m left</span>`;
    eb.classList.remove('hidden');
  } else {
    state.market.activeEvent = null;
    eb.classList.add('hidden');
  }
}

async function acceptOfferAction(o) {
  state.player.cash += Number(o.amount || 0);
  if (o.itemType === 're') state.player.realEstate = state.player.realEstate.filter(x => x !== o.itemId);
  if (o.itemType === 'island') state.player.islands = state.player.islands.filter(x => x !== o.itemId);
  const newOwner = { playerId: o.fromId, playerName: o.fromName, price: o.amount };
  state.market.owners[o.itemId] = newOwner;
  state.inbox = (state.inbox || []).filter(x => x.id !== o.id);
  if (state.room.online) {
    await sendInboxMessageOnline(state.room.code, o.fromId, {
      id: uid('msg'), type: 'offer_accepted', amount: o.amount, itemType: o.itemType, itemId: o.itemId, itemName: o.itemName, fromName: state.player.name
    }).catch(() => {});
    await deleteInboxMessageOnline(state.room.code, state.player.id, o.id).catch(() => {});
    await claimOwnerOnline(state.room.code, o.itemId, newOwner).catch(() => {});
    pushPlayerToOnline(state).catch(() => {});
  }
  addFeed(`🤝 ${state.player.name} sold ${o.itemName} to ${o.fromName} for ${fmtCompact(o.amount)}!`, true);
  saveLocalState(state);
  toast(`Accepted offer! +${fmtCompact(o.amount)}`, 'success');
}

async function declineOfferAction(o) {
  state.inbox = (state.inbox || []).filter(x => x.id !== o.id);
  if (state.room.online) {
    await sendInboxMessageOnline(state.room.code, o.fromId, {
      id: uid('msg'), type: 'offer_declined', amount: o.amount, itemName: o.itemName, fromName: state.player.name
    }).catch(() => {});
    await deleteInboxMessageOnline(state.room.code, state.player.id, o.id).catch(() => {});
  }
  saveLocalState(state);
  toast('Offer declined');
}

async function placeBidAction(aucId) {
  const a = state.auctions.find(x => x.id === aucId);
  if (!a) return;
  if (a.sellerId === state.player.id) return toast('Cannot bid on your own listing', 'error');
  const nextBid = Math.round(a.currentBid * 1.1);
  if (state.player.cash < nextBid) return toast('Insufficient cash', 'error');

  // Escrow the new bid; refund previous escrowed bidder
  const prevBidderId = a.highestBidderId;
  const prevBidAmt = a.currentBid;
  const wasEscrowed = Boolean(a.escrowed);

  state.player.cash -= nextBid;
  if (wasEscrowed && prevBidderId) {
    if (prevBidderId === state.player.id) {
      state.player.cash += prevBidAmt;
    } else if (state.room.online) {
      await sendInboxMessageOnline(state.room.code, prevBidderId, {
        id: uid('msg'), type: 'auction_refund', amount: prevBidAmt, itemName: a.itemName, fromName: state.player.name
      }).catch(() => {});
    }
  }

  a.currentBid = nextBid;
  a.highestBidderId = state.player.id;
  a.highestBidderName = state.player.name;
  a.escrowed = true;
  addFeed(`🔨 ${state.player.name} bid ${fmtCompact(nextBid)} on ${a.itemName}`, true);
  saveLocalState(state);
  if (state.room.online) pushAuctionsToOnline(state).catch(() => {});
  toast(`You are winning ${a.itemName}!`, 'success');
}

function setTab(tab) {
  ui.tab = tab;
  ui.subView = null;
  ui.selectedId = null;
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  render();
}

function drawLineChart(canvas, history, color = '#2979ff') {
  if (!canvas || !history || history.length < 2) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, rect.width || 300);
  const h = Math.max(110, rect.height || 140);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const min = Math.min(...history) * 0.992;
  const max = Math.max(...history) * 1.008;
  const range = Math.max(0.0001, max - min);
  const padL = 8, padR = 8, padT = 10, padB = 18;
  const cw = w - padL - padR;
  const ch = h - padT - padB;

  // Grid lines
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 2; i++) {
    const y = padT + (ch / 2) * i;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
  }

  // Area fill
  const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
  grad.addColorStop(0, color + '33');
  grad.addColorStop(1, color + '04');

  ctx.beginPath();
  history.forEach((val, i) => {
    const x = padL + (i / (history.length - 1)) * cw;
    const y = padT + ch - ((val - min) / range) * ch;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(padL + cw, padT + ch);
  ctx.lineTo(padL, padT + ch);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Stroke line
  ctx.beginPath();
  history.forEach((val, i) => {
    const x = padL + (i / (history.length - 1)) * cw;
    const y = padT + ch - ((val - min) / range) * ch;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Min / max labels
  ctx.fillStyle = '#6c7785';
  ctx.font = '600 10px -apple-system, sans-serif';
  ctx.fillText(fmtCompact(max), padL, 9);
  ctx.fillText(fmtCompact(min), padL, h - 4);
}

// ======================== RENDER ROUTER ========================
function render() {
  updateTopBar();
  mainEl.classList.toggle('no-pad', ui.tab === 'earnings' && !ui.subView);

  if (ui.subView) {
    renderSubView();
    return;
  }

  if (ui.tab === 'earnings') renderEarnings();
  else if (ui.tab === 'business') renderBusiness();
  else if (ui.tab === 'investing') renderInvesting();
  else if (ui.tab === 'multiplayer') renderMultiplayer();
  else if (ui.tab === 'items') renderItems();
  else if (ui.tab === 'profile') renderProfile();
}

// ======================== 1. EARNINGS TAB ========================
function renderEarnings() {
  const p = state.player;
  const t = getTotals(p, state.market);
  const payout = getClickPayout();

  mainEl.innerHTML = `
    <div class="earnings-hero">
      <div class="debit-card">
        <div class="debit-card-top">
          <span>**** ${p.cardLast4}</span>
          <span>12/28</span>
        </div>
        <div class="debit-card-label">Balance:</div>
        <div class="debit-card-balance mono" id="live-balance">${fmtMoney(p.cash)}</div>
        <div class="debit-card-income">
          <span id="live-hr-income">+ ${fmtCompact(t.totalIncomeHr)} / hr passive</span>
          <span>${escapeHtml(p.name)}</span>
        </div>
      </div>

      <div class="clicker-level-card">
        <div class="clicker-rate-row" style="margin-bottom:0">
          <span class="clicker-rate mono">${fmtMoney(payout)}</span>
          <span class="clicker-rate-sub">per click</span>
        </div>
      </div>
    </div>

    <div class="click-zone" id="click-zone" role="button" aria-label="Tap to earn money">
      <svg class="click-hand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"></path>
        <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"></path>
        <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"></path>
        <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"></path>
      </svg>
      <div class="click-hint">Click in this area to earn money</div>
    </div>
  `;

  const zone = $('#click-zone');
  zone.addEventListener('pointerdown', e => {
    const earned = getClickPayout();
    state.player.cash += earned;
    state.player.stats.earnedClicker += earned;

    const rect = zone.getBoundingClientRect();
    const fx = document.createElement('div');
    fx.className = 'click-float mono';
    fx.textContent = `+${fmtMoney(earned)}`;
    fx.style.left = `${e.clientX - rect.left}px`;
    fx.style.top = `${e.clientY - rect.top}px`;
    zone.appendChild(fx);
    setTimeout(() => fx.remove(), 750);

    const bal = $('#live-balance');
    if (bal) bal.textContent = fmtMoney(state.player.cash);
    saveLocalState(state);
  });
}

// ======================== 2. BUSINESS TAB ========================
function renderBusiness() {
  const t = getTotals(state.player, state.market);
  const owned = state.player.businesses;
  const maxSlots = 10;

  mainEl.innerHTML = `
    <div class="page-pad">
      <h1 class="page-title">Business</h1>
      <div class="stat-banner-card">
        <div class="stat-banner-val mono">${fmtMoney(t.bizIncomeHr)}</div>
        <div class="stat-banner-sub">Total income per hour</div>
      </div>

      <div class="btn-row">
        <button class="btn btn-primary" id="btn-start-biz" type="button">Start a business</button>
        <button class="btn btn-secondary" id="btn-mergers" type="button">Business mergers</button>
      </div>

      <div class="section-header">
        <h3>My companies</h3>
        <span class="section-count">${owned.length}/${maxSlots}</span>
      </div>

      ${owned.length === 0
        ? `<div class="empty-state">You don't own any businesses yet. Tap <strong>Start a business</strong> to launch your empire!</div>`
        : owned.map(b => {
            const def = b.isMerger ? getMergerDef(b.id) : getBizCat(b.id);
            const inc = getBizIncomePerHour(b);
            return `
              <button class="owned-biz-card" data-open-biz="${b.uid}" type="button">
                <div class="biz-icon-circle" style="background:${def.color}">${def.icon}</div>
                <div class="owned-biz-info">
                  <div class="owned-biz-title">
                    <span>${def.name}</span>
                    <span class="stage-badge">Lv ${b.stage}</span>
                  </div>
                  <div class="owned-biz-sub">Earned: ${fmtCompact(b.earned || 0)}${def.isBank ? ` • Vault ${fmtCompact(b.vault || 0)}` : ''}</div>
                </div>
                <div class="owned-biz-income mono">
                  +${fmtCompact(inc)}<br/><span style="font-size:11px;color:#6c7785;font-weight:600">/ hour</span>
                </div>
              </button>
            `;
          }).join('')
      }
    </div>
  `;

  $('#btn-start-biz').onclick = () => { ui.subView = 'startBiz'; render(); };
  $('#btn-mergers').onclick = () => { ui.subView = 'mergers'; render(); };
  mainEl.querySelectorAll('[data-open-biz]').forEach(el => {
    el.onclick = () => openBizManageModal(el.dataset.openBiz);
  });
}

function openBizManageModal(bizUid) {
  const biz = state.player.businesses.find(b => b.uid === bizUid);
  if (!biz) return;
  const def = biz.isMerger ? getMergerDef(biz.id) : getBizCat(biz.id);
  const inc = getBizIncomePerHour(biz);
  const upCost = getBizUpgradeCost(biz);
  const maxStage = biz.isMerger ? 10 : def.maxStage;
  const canUp = biz.stage < maxStage && state.player.cash >= upCost;

  openModal(`
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
      <div class="biz-icon-circle" style="background:${def.color}">${def.icon}</div>
      <div>
        <h3 class="modal-title" style="margin:0">${def.name}</h3>
        <div style="font-size:13px;color:var(--text-muted)">Stage ${biz.stage}/${maxStage}</div>
      </div>
    </div>

    <div class="info-box">
      <div class="info-row"><span>Hourly Income</span><strong class="mono" style="color:var(--green)">${fmtMoney(inc)} / hr</strong></div>
      <div class="info-row"><span>All-Time Earned</span><strong class="mono">${fmtMoney(biz.earned || 0)}</strong></div>
      ${def.isBank ? `<div class="info-row"><span>Vault Reserve</span><strong class="mono">${fmtMoney(biz.vault || 0)}</strong></div>` : ''}
    </div>

    ${def.isBank ? `
      <div class="info-box" style="background:var(--blue-soft)">
        <div style="font-weight:800;margin-bottom:8px;">🏦 Bank Interest Rates (Shared with Friends!)</div>
        <label class="field-label">Deposit Rate: <span id="lbl-dep-rate" class="mono">${(biz.depositRate ?? 6.3).toFixed(2)}%</span></label>
        <input class="range-input" id="inp-dep-rate" type="range" min="3" max="9" step="0.1" value="${biz.depositRate ?? 6.3}" />
        <label class="field-label">Loan Rate: <span id="lbl-loan-rate" class="mono">${(biz.loanRate ?? 9.6).toFixed(2)}%</span></label>
        <input class="range-input" id="inp-loan-rate" type="range" min="6" max="15" step="0.1" value="${biz.loanRate ?? 9.6}" />
        <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">Pro tip: 6.30% deposit / 9.60% loan maximizes bank spread!</div>
        <button class="btn btn-primary btn-sm btn-full" id="btn-save-rates" style="margin-top:10px" type="button">Apply Rates</button>
      </div>
    ` : ''}

    <button class="btn btn-primary btn-full" id="btn-up-biz" ${canUp ? '' : 'disabled'} type="button">
      ${biz.stage >= maxStage ? 'Max Stage Reached' : `Upgrade to Lv ${biz.stage + 1} (${fmtCompact(upCost)})`}
    </button>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;">
      <button class="btn btn-danger" id="btn-sell-biz" type="button">Sell (60%)</button>
      <button class="btn btn-soft" id="btn-close-m" type="button">Close</button>
    </div>
  `);

  $('#btn-close-m').onclick = closeModal;
  if (def.isBank) {
    $('#inp-dep-rate').oninput = e => { $('#lbl-dep-rate').textContent = `${Number(e.target.value).toFixed(2)}%`; };
    $('#inp-loan-rate').oninput = e => { $('#lbl-loan-rate').textContent = `${Number(e.target.value).toFixed(2)}%`; };
    $('#btn-save-rates').onclick = () => {
      biz.depositRate = Number($('#inp-dep-rate').value);
      biz.loanRate = Number($('#inp-loan-rate').value);
      saveLocalState(state);
      if (state.room.online) pushPlayerToOnline(state).catch(() => {});
      toast('Bank interest rates updated!', 'success');
      openBizManageModal(bizUid);
    };
  }
  $('#btn-up-biz').onclick = () => {
    if (state.player.cash < upCost) return toast('Not enough balance', 'error');
    state.player.cash -= upCost;
    biz.stage += 1;
    saveLocalState(state);
    if (state.room.online) pushPlayerToOnline(state).catch(() => {});
    toast(`${def.name} upgraded to Lv ${biz.stage}!`, 'success');
    render();
    openBizManageModal(bizUid);
  };
  $('#btn-sell-biz').onclick = () => {
    const base = biz.isMerger ? def.openCost : def.cost;
    const refund = Math.floor(base * Math.pow(1.38, biz.stage - 1) * 0.6);
    state.player.cash += refund;
    state.player.businesses = state.player.businesses.filter(b => b.uid !== bizUid);
    saveLocalState(state);
    if (state.room.online) pushPlayerToOnline(state).catch(() => {});
    closeModal();
    toast(`Sold ${def.name} for ${fmtCompact(refund)}`, 'success');
    render();
  };
}

// ======================== 3. INVESTING TAB ========================
function renderInvesting() {
  const t = getTotals(state.player, state.market);
  const subTabs = `
    <div class="segmented-tabs">
      <button class="seg-tab ${ui.investSub === 'shares' ? 'active' : ''}" data-isub="shares" type="button">Shares</button>
      <button class="seg-tab ${ui.investSub === 'realestate' ? 'active' : ''}" data-isub="realestate" type="button">Real Estate</button>
      <button class="seg-tab ${ui.investSub === 'crypto' ? 'active' : ''}" data-isub="crypto" type="button">Cryptocurrency</button>
    </div>
  `;

  if (ui.investSub === 'shares') {
    const diff = t.stockValue - t.stockCost;
    const diffPct = t.stockCost > 0 ? (diff / t.stockCost) * 100 : 0;
    const stable = STOCKS.reduce((a, b) => (b.dividendPct > a.dividendPct ? b : a), STOCKS[0]);
    const growth = STOCKS.find(s => s.tag === 'growth') || STOCKS[1];

    mainEl.innerHTML = `
      <div class="page-pad">
        <h1 class="page-title">Investing</h1>
        ${subTabs}

        <div class="portfolio-blue-card">
          <div class="portfolio-blue-head">
            <span>💼 My stock portfolio</span>
            <span>›</span>
          </div>
          <div class="portfolio-inner-label">Value of stock portfolio</div>
          <div class="portfolio-inner-val mono">${fmtMoney(t.stockValue)}</div>
          <div class="portfolio-inner-delta mono">${diff >= 0 ? '+' : ''}${fmtCompact(diff)} (${diffPct.toFixed(2)}%) for all time</div>
          <div class="portfolio-yield-row">
            <div class="portfolio-inner-label">Estimated yield per hour</div>
            <div class="portfolio-inner-val mono" style="font-size:24px">${fmtMoney(t.dividendHr)}</div>
          </div>
        </div>

        <button class="stock-market-cta" id="btn-open-stock-market" type="button">
          <div>
            <h3>Stock market</h3>
            <p>Shared live pool • Buy moves price!</p>
          </div>
          <span style="font-size:26px">›</span>
        </button>

        <div style="font-size:18px;font-weight:800;margin-bottom:4px;">⚖️ Stable income</div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Shares with the highest dividends</div>
        <div class="highlight-card">
          <div class="highlight-left">
            <div class="asset-avatar" style="background:${stable.color}">${stable.ticker.slice(0, 3)}</div>
            <div>
              <div class="asset-name">${stable.name}</div>
              <div class="asset-sub" style="color:var(--blue);font-weight:700">${stable.dividendPct.toFixed(2)}% yield</div>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" data-view-stock="${stable.id}" type="button">Buy</button>
        </div>

        <div style="font-size:18px;font-weight:800;margin-bottom:4px;">🔥 Growth potential</div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Stocks that could rise fast</div>
        <div class="highlight-card">
          <div class="highlight-left">
            <div class="asset-avatar" style="background:${growth.color}">${growth.ticker.slice(0, 3)}</div>
            <div>
              <div class="asset-name">${growth.name}</div>
              <div class="asset-sub" style="color:#f59e0b;font-weight:700">${growth.sector}</div>
            </div>
          </div>
          <button class="btn btn-orange btn-sm" data-view-stock="${growth.id}" type="button">Buy</button>
        </div>
      </div>
    `;
    $('#btn-open-stock-market').onclick = () => { ui.subView = 'stockMarket'; render(); };
    mainEl.querySelectorAll('[data-view-stock]').forEach(el => {
      el.onclick = () => { ui.subView = 'stockDetail'; ui.selectedId = el.dataset.viewStock; render(); };
    });
  } else if (ui.investSub === 'realestate') {
    mainEl.innerHTML = `
      <div class="page-pad">
        <h1 class="page-title">Investing</h1>
        ${subTabs}

        <div class="stat-banner-card" style="text-align:center;background:linear-gradient(180deg,#ffffff,#cfe4f7);">
          <div class="stat-banner-val mono">${fmtMoney(t.rentHr)}</div>
          <div class="stat-banner-sub" style="color:var(--text-muted)">Rental income per hour</div>
        </div>

        <button class="re-hero-banner market" id="btn-re-market" type="button">
          <h3>Real estate market</h3>
          <p>Buy exclusive properties & earn hourly rent!</p>
        </button>

        <button class="re-hero-banner owned" id="btn-my-props" type="button">
          <h3>My property (${(state.player.realEstate || []).length})</h3>
          <p>List of your owned properties</p>
        </button>
      </div>
    `;
    $('#btn-re-market').onclick = () => { ui.subView = 'reMarket'; render(); };
    $('#btn-my-props').onclick = () => { ui.subView = 'myProps'; render(); };
  } else {
    const diff = t.cryptoValue - t.cryptoCost;
    const diffPct = t.cryptoCost > 0 ? (diff / t.cryptoCost) * 100 : 0;
    const ownedCoins = Object.entries(state.player.cryptos || {}).filter(([, p]) => p.qty > 0);
    mainEl.innerHTML = `
      <div class="page-pad">
        <h1 class="page-title">Investing</h1>
        ${subTabs}

        <div class="crypto-hero-card">
          <div style="font-size:13px;opacity:0.8;margin-bottom:4px;">Total cryptocurrency value</div>
          <div class="crypto-hero-row">
            <div>
              <div class="stat-banner-val mono" style="font-size:28px">${fmtMoney(t.cryptoValue)}</div>
              <div style="font-size:12px;color:${diff >= 0 ? '#4ade80' : '#fca5a5'};font-weight:700">
                ${diff >= 0 ? '▲' : '▼'} ${fmtCompact(diff)} (${diffPct.toFixed(2)}%)
              </div>
            </div>
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;padding:10px 22px;" id="btn-open-crypto" type="button">Buy</button>
          </div>
        </div>

        <h3 style="margin:6px 0 8px;font-size:20px;font-weight:800;">Coins</h3>
        ${ownedCoins.length === 0
          ? `<div class="empty-state">You don't own cryptocurrency yet.</div>`
          : ownedCoins.map(([cid, pos]) => {
              const def = CRYPTOS.find(c => c.id === cid);
              const price = state.market.cryptos[cid]?.price || def.price;
              const val = pos.qty * price;
              const ch = ((price - pos.avgCost) / pos.avgCost) * 100;
              return `
                <button class="asset-row" data-view-crypto="${cid}" type="button">
                  <div class="asset-avatar" style="background:${def.color}">${def.symbol.slice(0, 3)}</div>
                  <div class="asset-mid">
                    <div class="asset-name">${def.name}</div>
                    <div class="asset-sub">${pos.qty.toFixed(4)} ${def.symbol}</div>
                  </div>
                  <div class="asset-right">
                    <div class="asset-price mono">${fmtCompact(val)}</div>
                    <div class="${ch >= 0 ? 'delta-pos' : 'delta-neg'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</div>
                  </div>
                </button>
              `;
            }).join('')
        }
      </div>
    `;
    $('#btn-open-crypto').onclick = () => { ui.subView = 'cryptoExchange'; render(); };
    mainEl.querySelectorAll('[data-view-crypto]').forEach(el => {
      el.onclick = () => { ui.subView = 'cryptoDetail'; ui.selectedId = el.dataset.viewCrypto; render(); };
    });
  }

  mainEl.querySelectorAll('[data-isub]').forEach(btn => {
    btn.onclick = () => { ui.investSub = btn.dataset.isub; render(); };
  });
}

// ======================== 4. ITEMS TAB ========================
function renderItems() {
  const p = state.player;
  const ins = getUnlockedInsignias(p, state.market);
  const insCount = ins.filter(x => x.unlocked).length;

  mainEl.innerHTML = `
    <div class="page-pad">
      <h1 class="page-title">Items</h1>

      <div class="storage-grid">
        <button class="storage-tile garage" id="btn-garage" type="button">
          Garage<span class="cnt">${p.cars.length} cars</span>
        </button>
        <button class="storage-tile hangar" id="btn-hangar" type="button">
          Hangar<span class="cnt">${p.aircraft.length} aircraft</span>
        </button>
        <button class="storage-tile harbor" id="btn-harbor" type="button">
          Harbor<span class="cnt">${p.yachts.length} yachts</span>
        </button>
      </div>

      <div class="shop-strip">
        <div class="shop-strip-icons">
          <button id="btn-shop-car-ic" type="button" style="font-size:28px">🚘</button>
          <button id="btn-shop-air-ic" type="button" style="font-size:28px">✈️</button>
          <button id="btn-shop-yt-ic" type="button" style="font-size:28px">🛥️</button>
        </div>
        <div class="shop-strip-labels">
          <button class="shop-strip-btn" id="btn-shop-car" type="button">Car Showroom</button>
          <button class="shop-strip-btn" id="btn-shop-air" type="button">Aircraft Shop</button>
          <button class="shop-strip-btn" id="btn-shop-yt" type="button">Yacht Shop</button>
        </div>
      </div>

      <h3 style="margin:6px 0 12px;font-size:22px;font-weight:800;">Collections</h3>
      <div class="collections-grid">
        ${COLLECTIONS.filter(c => c.id !== 'nft').map(c => {
          const owned = c.items.filter(it => p.collectibles.includes(it.id)).length;
          return `
            <button class="collection-card" data-open-col="${c.id}" type="button">
              <div class="collection-emoji">${c.emoji}</div>
              <div class="collection-title">${c.name}</div>
              <div class="collection-sub">${owned} of ${c.items.length}</div>
            </button>
          `;
        }).join('')}
      </div>

      <button class="wide-item-card" id="btn-insignia" type="button">
        <div style="font-size:38px">🏅</div>
        <div>
          <div style="font-size:18px;font-weight:800">Insignia</div>
          <div style="font-size:13px;color:var(--text-muted)">${insCount} of ${ins.length} unlocked</div>
        </div>
      </button>

      <button class="wide-item-card" data-open-col="nft" type="button">
        <div style="font-size:38px">🖼️</div>
        <div>
          <div style="font-size:18px;font-weight:800">NFT</div>
          <div style="font-size:13px;color:var(--text-muted)">${COLLECTIONS.find(c => c.id === 'nft').items.filter(i => p.collectibles.includes(i.id)).length} of ${COLLECTIONS.find(c => c.id === 'nft').items.length}</div>
        </div>
      </button>

      <button class="islands-banner" id="btn-islands" type="button">
        <div class="islands-banner-top">🏝️</div>
        <div class="islands-banner-bottom">Islands (${p.islands.length}/${ISLANDS.length})</div>
      </button>
    </div>
  `;

  $('#btn-garage').onclick = () => { ui.subView = 'garage'; render(); };
  $('#btn-hangar').onclick = () => { ui.subView = 'hangar'; render(); };
  $('#btn-harbor').onclick = () => { ui.subView = 'harbor'; render(); };
  $('#btn-shop-car').onclick = $('#btn-shop-car-ic').onclick = () => { ui.subView = 'carShop'; render(); };
  $('#btn-shop-air').onclick = $('#btn-shop-air-ic').onclick = () => { ui.subView = 'aircraftShop'; render(); };
  $('#btn-shop-yt').onclick = $('#btn-shop-yt-ic').onclick = () => { ui.subView = 'yachtShop'; render(); };
  $('#btn-insignia').onclick = () => { ui.subView = 'insignia'; render(); };
  $('#btn-islands').onclick = () => { ui.subView = 'islands'; render(); };
  mainEl.querySelectorAll('[data-open-col]').forEach(el => {
    el.onclick = () => { ui.subView = 'collectionDetail'; ui.selectedId = el.dataset.openCol; render(); };
  });
}

// ======================== 4B. MULTIPLAYER TAB ========================
function renderMultiplayer() {
  const lb = buildLeaderboard(state);
  const goal = state.room.goalAmount || 0;
  const trophies = Object.values(state.room.trophies || {});
  const auctions = (state.auctions || []).filter(a => a.endsAt > Date.now());
  const offers = getPendingOffers();
  const chat = (state.chat || []).slice(-30);
  const inviteLink = state.room.online ? `${location.origin}${location.pathname}?room=${state.room.code}` : '';

  const subTabs = `
    <div class="segmented-tabs">
      <button class="seg-tab ${ui.mpSub === 'leaderboard' ? 'active' : ''}" data-mpsub="leaderboard" type="button">Leaderboard</button>
      <button class="seg-tab ${ui.mpSub === 'deals' ? 'active' : ''}" data-mpsub="deals" type="button">Deals${offers.length ? ` (${offers.length})` : ''}</button>
      <button class="seg-tab ${ui.mpSub === 'room' ? 'active' : ''}" data-mpsub="room" type="button">Room & Chat</button>
    </div>
  `;

  if (ui.mpSub === 'leaderboard') {
    mainEl.innerHTML = `
      <div class="page-pad">
        <h1 class="page-title">Friends</h1>
        ${subTabs}

        ${goal > 0 ? `
          <div class="info-box" style="background:var(--blue-soft)">
            <div style="display:flex;justify-content:space-between;font-weight:800;font-size:12px;margin-bottom:5px">
              <span>🏁 Race to ${fmtCompact(goal)}</span>
              <span class="mono">${state.room.winnerName ? `Winner: ${state.room.winnerName}` : `${Math.min(100, ((lb[0]?.fortune || 0) / goal) * 100).toFixed(1)}%`}</span>
            </div>
            <div class="progress-track light"><div class="progress-fill blue" style="width:${Math.min(100, ((lb[0]?.fortune || 0) / goal) * 100)}%"></div></div>
          </div>
        ` : ''}

        ${!state.room.online ? `
          <div class="info-box" style="text-align:center">
            <div style="font-weight:800;margin-bottom:6px">Not in an online room yet</div>
            <button class="btn btn-primary btn-sm" id="btn-go-room-tab" type="button">Create / Join Room</button>
          </div>
        ` : ''}

        <div class="section-header" style="margin-top:6px">
          <h3>🏆 Forbs List</h3>
          <span class="section-count">${lb.length} player${lb.length === 1 ? '' : 's'}</span>
        </div>

        ${lb.map((pl, idx) => `
          <div class="player-row">
            <div class="player-rank ${idx === 0 ? 'top1' : idx === 1 ? 'top2' : idx === 2 ? 'top3' : ''}">${idx + 1}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:15px;font-weight:800">
                ${escapeHtml(pl.name)}
                ${pl.isYou ? '<span class="tag-you">YOU</span>' : ''}
              </div>
              <div style="font-size:12px;color:var(--text-muted)">+${fmtCompact(pl.incomeHr)}/hr • ${pl.bizCount || 0} biz${pl.bankOpen ? ' • 🏦 Bank' : ''}</div>
            </div>
            <div style="text-align:right">
              <div class="mono" style="font-size:15px;font-weight:800">${fmtCompact(pl.fortune)}</div>
              ${!pl.isYou ? `<button class="btn btn-secondary btn-sm" style="margin-top:4px;padding:4px 8px;font-size:11px" data-mp-interact="${pl.id}" type="button">Interact</button>` : ''}
            </div>
          </div>
        `).join('')}

        ${trophies.length > 0 ? `
          <div class="divider"></div>
          <div style="font-weight:800;font-size:15px;margin-bottom:8px">🥇 Room Firsts (Trophies)</div>
          <div class="info-box">
            ${trophies.map(tr => `<div class="info-row" style="font-size:13px"><span>${escapeHtml(tr.label)}</span><strong>${escapeHtml(tr.playerName)}</strong></div>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
    const goRoom = $('#btn-go-room-tab');
    if (goRoom) goRoom.onclick = () => { ui.mpSub = 'room'; render(); };
    mainEl.querySelectorAll('[data-mp-interact]').forEach(b => {
      b.onclick = () => {
        const target = lb.find(x => x.id === b.dataset.mpInteract);
        if (target) openPlayerInteractModal(target);
      };
    });
  } else if (ui.mpSub === 'deals') {
    mainEl.innerHTML = `
      <div class="page-pad">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h1 class="page-title">Deals</h1>
          <button class="btn btn-primary btn-sm" id="mp-list-auc" type="button">+ List Item</button>
        </div>
        ${subTabs}

        ${offers.length > 0 ? `
          <div style="font-weight:800;font-size:15px;margin-bottom:8px">📩 Incoming Offers</div>
          ${offers.map(o => `
            <div class="info-box" style="background:var(--blue-soft)">
              <div style="font-size:13px;margin-bottom:8px"><strong>${escapeHtml(o.fromName)}</strong> offered <strong class="mono">${fmtCompact(o.amount)}</strong> for <strong>${escapeHtml(o.itemName)}</strong></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <button class="btn btn-success btn-sm" data-mp-acc="${o.id}" type="button">Accept</button>
                <button class="btn btn-danger btn-sm" data-mp-dec="${o.id}" type="button">Decline</button>
              </div>
            </div>
          `).join('')}
        ` : ''}

        <div style="font-weight:800;font-size:15px;margin:6px 0 8px">🔨 Live Auctions</div>
        ${auctions.map(a => {
          const mins = Math.max(1, Math.ceil((a.endsAt - Date.now()) / 60000));
          const nextBid = Math.round(a.currentBid * 1.1);
          const isMine = a.sellerId === state.player.id;
          return `
            <div class="info-box">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <strong>${escapeHtml(a.itemName)}</strong>
                <span class="pill-badge blue">${mins}m left</span>
              </div>
              <div class="info-row"><span>Seller</span><span>${escapeHtml(a.sellerName)}</span></div>
              <div class="info-row"><span>Top Bid</span><strong class="mono">${fmtCompact(a.currentBid)}</strong></div>
              <div class="info-row"><span>Leader</span><span>${escapeHtml(a.highestBidderName)}</span></div>
              <button class="btn btn-primary btn-sm btn-full" style="margin-top:8px" data-mp-bid="${a.id}" ${(isMine || state.player.cash < nextBid) ? 'disabled' : ''} type="button">
                ${isMine ? 'Your Listing' : `Bid ${fmtCompact(nextBid)}`}
              </button>
            </div>
          `;
        }).join('') || '<div class="empty-state">No live auctions yet. Tap <strong>+ List Item</strong> to start one!</div>'}
      </div>
    `;
    $('#mp-list-auc').onclick = openListAuctionModal;
    mainEl.querySelectorAll('[data-mp-bid]').forEach(b => {
      b.onclick = async () => { await placeBidAction(b.dataset.mpBid); render(); };
    });
    mainEl.querySelectorAll('[data-mp-acc]').forEach(b => {
      b.onclick = async () => {
        const o = offers.find(x => x.id === b.dataset.mpAcc);
        if (o) { await acceptOfferAction(o); render(); }
      };
    });
    mainEl.querySelectorAll('[data-mp-dec]').forEach(b => {
      b.onclick = async () => {
        const o = offers.find(x => x.id === b.dataset.mpDec);
        if (o) { await declineOfferAction(o); render(); }
      };
    });
  } else {
    mainEl.innerHTML = `
      <div class="page-pad">
        <h1 class="page-title">Room & Chat</h1>
        ${subTabs}

        ${inviteLink ? `
          <div class="info-box" style="background:var(--green-soft)">
            <div style="font-weight:800;font-size:14px">Active Room: ${state.room.code}</div>
            <div style="font-size:11px;word-break:break-all;margin:4px 0 8px">${inviteLink}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button class="btn btn-primary btn-sm" id="mp-copy-link" type="button">Copy Invite Link</button>
              <button class="btn btn-soft btn-sm" id="mp-copy-code" type="button">Copy Code</button>
            </div>
          </div>
        ` : `
          <div class="info-box">
            <div style="font-weight:800;margin-bottom:6px">Create or Join an Online Room</div>
            <div class="btn-row" style="margin-bottom:0">
              <button class="btn btn-success btn-sm" id="mp-open-setup-create" type="button">Room Controls</button>
              <button class="btn btn-primary btn-sm" id="mp-open-setup-join" type="button">Join Code</button>
            </div>
          </div>
        `}

        <div style="font-weight:800;font-size:15px;margin:10px 0 6px">💬 Live Room Chat</div>
        <div class="chat-box" id="chat-box">
          ${chat.length === 0
            ? `<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:18px 0">No messages yet. Say hi to your friends!</div>`
            : chat.map(m => `
                <div class="chat-msg ${m.playerId === state.player.id ? 'mine' : ''}">
                  <div class="chat-msg-meta">${escapeHtml(m.playerName)}</div>
                  <div>${escapeHtml(m.text)}</div>
                </div>
              `).join('')
          }
        </div>
        <div style="display:flex;gap:8px;margin-bottom:14px">
          <input class="text-input" id="inp-chat-msg" placeholder="Message room..." maxlength="160" />
          <button class="btn btn-primary btn-sm" id="btn-send-chat" type="button">Send</button>
        </div>

        <button class="btn btn-secondary btn-full btn-sm" id="mp-btn-settings" type="button">Room Settings / Change Name</button>

        <div class="divider"></div>
        <div style="font-weight:800;font-size:15px;margin-bottom:6px">📰 Activity Feed</div>
        ${(state.feed || []).slice(0, 8).map(f => `<div style="font-size:12px;color:var(--text-muted);padding:4px 0;border-bottom:1px solid #f1f5f9">${escapeHtml(f)}</div>`).join('')}
        <div style="text-align:center;font-size:11px;color:var(--text-soft);margin-top:12px">Business Empire v${APP_VERSION}</div>
      </div>
    `;
    const cb = $('#chat-box');
    if (cb) cb.scrollTop = cb.scrollHeight;
    const cl = $('#mp-copy-link');
    if (cl) cl.onclick = () => copyText(inviteLink, 'Invite link copied!');
    const cc = $('#mp-copy-code');
    if (cc) cc.onclick = () => copyText(state.room.code, `Copied ${state.room.code}!`);
    const sc = $('#mp-open-setup-create');
    if (sc) sc.onclick = openRoomModal;
    const sj = $('#mp-open-setup-join');
    if (sj) sj.onclick = openRoomModal;
    $('#mp-btn-settings').onclick = openRoomModal;

    const sendChat = async () => {
      const inp = $('#inp-chat-msg');
      const txt = inp.value.trim().replace(/[<>]/g, '');
      if (!txt) return;
      const msg = { id: uid('ch'), playerId: state.player.id, playerName: state.player.name, text: txt, at: Date.now() };
      state.chat = [...(state.chat || []), msg].slice(-40);
      inp.value = '';
      if (state.room.online) await pushChatOnline(state.room.code, msg).catch(() => {});
      saveLocalState(state);
      render();
    };
    $('#btn-send-chat').onclick = sendChat;
    $('#inp-chat-msg').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
  }

  mainEl.querySelectorAll('[data-mpsub]').forEach(btn => {
    btn.onclick = () => { ui.mpSub = btn.dataset.mpsub; render(); };
  });
}

function openAccountModal() {
  const session = getAuthSession();
  const apiKey = getFirebaseApiKey();
  openModal(`
    <h3 class="modal-title">☁️ Account & Cloud Save</h3>
    <p class="modal-sub">Keep your Business Empire progress synced across phones and reinstalls.</p>

    ${session ? `
      <div class="info-box" style="background:var(--green-soft)">
        <div style="font-weight:800;font-size:15px">${escapeHtml(session.displayName)}</div>
        <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(session.email)} • ${session.provider === 'google' ? 'Google' : 'Email'}</div>
      </div>
      <div class="btn-row" style="margin-bottom:10px">
        <button class="btn btn-primary btn-sm" id="btn-cloud-save-now" type="button">Save to Cloud</button>
        <button class="btn btn-secondary btn-sm" id="btn-cloud-load-now" type="button">Load Cloud Save</button>
      </div>
      <button class="btn btn-danger btn-full btn-sm" id="btn-cloud-signout" type="button">Sign Out</button>
    ` : `
      ${!apiKey ? `
        <div class="info-box" style="background:#fef3c7">
          <div style="font-weight:800;font-size:12px;margin-bottom:4px">One-time Setup: Firebase Web API Key</div>
          <div style="font-size:11px;color:#78350f;margin-bottom:6px">Find it in Firebase Console → Project Settings → General → Web API Key.</div>
          <div style="display:flex;gap:8px">
            <input class="text-input" id="inp-fb-apikey" placeholder="AIzaSy..." style="font-size:12px;padding:8px" />
            <button class="btn btn-primary btn-sm" id="btn-save-apikey" type="button">Save</button>
          </div>
        </div>
      ` : ''}

      <button class="btn btn-primary btn-full" id="btn-google-signin" ${apiKey ? '' : 'disabled'} type="button" style="margin-bottom:10px;background:#fff;color:#1c2430;border:1.5px solid #d5dce4">
        <span style="font-weight:900;color:#4285f4;margin-right:6px">G</span> Sign in with Google
      </button>

      <div class="divider"></div>
      <div style="font-weight:800;font-size:13px;margin-bottom:6px">Or Email & Password (Best for APK)</div>
      <input class="text-input" id="inp-auth-email" type="email" placeholder="you@example.com" style="margin-bottom:8px" />
      <input class="text-input" id="inp-auth-pass" type="password" placeholder="Password (min 6 chars)" style="margin-bottom:10px" />
      <div class="btn-row" style="margin-bottom:0">
        <button class="btn btn-success btn-sm" id="btn-email-signin" ${apiKey ? '' : 'disabled'} type="button">Sign In</button>
        <button class="btn btn-secondary btn-sm" id="btn-email-signup" ${apiKey ? '' : 'disabled'} type="button">Create Account</button>
      </div>
    `}

    <button class="btn btn-soft btn-full" id="btn-close-acct" style="margin-top:12px" type="button">Close</button>
  `);

  $('#btn-close-acct').onclick = closeModal;
  const saveKeyBtn = $('#btn-save-apikey');
  if (saveKeyBtn) {
    saveKeyBtn.onclick = () => {
      const k = $('#inp-fb-apikey').value.trim();
      if (!k) return;
      setFirebaseApiKey(k);
      toast('API Key saved!', 'success');
      openAccountModal();
    };
  }
  const gBtn = $('#btn-google-signin');
  if (gBtn) {
    gBtn.onclick = () => {
      startGoogleRedirectLogin();
    };
  }
  const inBtn = $('#btn-email-signin');
  if (inBtn) {
    inBtn.onclick = async () => {
      try {
        const s = await signInWithEmail($('#inp-auth-email').value.trim(), $('#inp-auth-pass').value);
        const cloud = await loadCloudProgress(s).catch(() => null);
        if (cloud?.player) {
          state.player = normalizePlayer(cloud.player, s.displayName || state.player.name);
          toast('Cloud save loaded!', 'success');
        } else {
          await saveCloudProgress(s, state.player);
          toast('Signed in & synced!', 'success');
        }
        saveLocalState(state);
        render();
        openAccountModal();
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  }
  const upBtn = $('#btn-email-signup');
  if (upBtn) {
    upBtn.onclick = async () => {
      try {
        const s = await signUpWithEmail($('#inp-auth-email').value.trim(), $('#inp-auth-pass').value);
        await saveCloudProgress(s, state.player);
        toast('Account created & saved to cloud!', 'success');
        openAccountModal();
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  }
  const sNow = $('#btn-cloud-save-now');
  if (sNow) {
    sNow.onclick = async () => {
      try {
        await saveCloudProgress(session, state.player);
        toast('Progress saved to cloud!', 'success');
      } catch (e) { toast(e.message, 'error'); }
    };
  }
  const lNow = $('#btn-cloud-load-now');
  if (lNow) {
    lNow.onclick = async () => {
      try {
        const cloud = await loadCloudProgress(session);
        if (cloud?.player) {
          state.player = normalizePlayer(cloud.player, session.displayName || state.player.name);
          saveLocalState(state);
          toast('Cloud save restored!', 'success');
          closeModal();
          render();
        } else {
          toast('No cloud save found yet.');
        }
      } catch (e) { toast(e.message, 'error'); }
    };
  }
  const outBtn = $('#btn-cloud-signout');
  if (outBtn) {
    outBtn.onclick = () => {
      signOutAccount();
      toast('Signed out.');
      render();
      openAccountModal();
    };
  }
}

// ======================== 5. PROFILE TAB ========================
function renderProfile() {
  const p = state.player;
  const t = getTotals(p, state.market);
  const lb = buildLeaderboard(state);
  const myRank = lb.findIndex(x => x.isYou) + 1;

  const segments = [
    { label: 'Balance', val: Math.max(0, t.balance), color: '#2b7a9e' },
    { label: 'Businesses', val: t.bizValue, color: '#f87171' },
    { label: 'Stocks', val: t.stockValue, color: '#f59e0b' },
    { label: 'Real estate', val: t.reValue, color: '#a855f7' },
    { label: 'Transport', val: t.transportValue, color: '#16a34a' },
    { label: 'Collections', val: t.collectionsValue, color: '#6366f1' },
    { label: 'Cryptoassets', val: t.cryptoValue, color: '#14b8a6' },
    { label: 'Islands', val: t.islandsValue, color: '#1e3a8a' }
  ];
  const sum = Math.max(1, segments.reduce((s, x) => s + x.val, 0));

  mainEl.innerHTML = `
    <div class="page-pad">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h1 class="page-title" style="margin:0">Profile</h1>
        <button class="room-pill" id="btn-edit-profile" type="button">👤 ${escapeHtml(p.name)}</button>
      </div>

      <div class="stat-banner-val mono" style="font-size:32px">${fmtMoney(t.fortune)}</div>
      <div style="font-size:13px;color:var(--text-muted)">Fortune</div>

      <div class="fortune-bar-track">
        ${segments.map(s => `<div style="width:${(s.val / sum) * 100}%;background:${s.color}"></div>`).join('')}
      </div>

      <div class="fortune-grid">
        ${segments.map(s => `
          <div class="fortune-tile" style="border-left-color:${s.color}">
            <div class="fortune-tile-label">${s.label}</div>
            <div class="fortune-tile-val mono">${fmtCompact(s.val)}</div>
          </div>
        `).join('')}
      </div>

      <button class="forbs-card" id="btn-open-account" type="button" style="background:linear-gradient(120deg,#ecfdf5,#d1fae5);margin-bottom:10px">
        <div>
          <h3 style="font-size:17px">${getAuthSession() ? `☁️ ${escapeHtml(getAuthSession().displayName)}` : '☁️ Cloud Save & Login'}</h3>
          <p>${getAuthSession() ? 'Synced to cloud automatically' : 'Sign in with Google or Email'}</p>
        </div>
        <span class="pill-badge ${getAuthSession() ? 'green' : 'blue'}">${getAuthSession() ? 'Synced' : 'Sign In'}</span>
      </button>

      <button class="forbs-card" id="btn-open-forbs" type="button">
        <div>
          <h3>Forbs list</h3>
          <p>Live rankings in your room</p>
        </div>
        <div class="forbs-rank-badge">#${myRank}</div>
      </button>

      <div class="stats-gradient-card">
        <h3>Statistics</h3>
        <div class="stats-line"><span>Number of businesses</span><span>${p.businesses.length}</span></div>
        <div class="stats-line"><span>Real estate</span><span>${p.realEstate.length} of ${REAL_ESTATE.length}</span></div>
        <div class="stats-line"><span>Bought out companies</span><span>${Object.entries(p.stocks).filter(([id, pos]) => { const s = STOCKS.find(x => x.id === id); return s && pos.qty >= s.totalShares; }).length} of ${STOCKS.length}</span></div>
        <div class="stats-line"><span>Cars</span><span>${p.cars.length}</span></div>
        <div class="stats-line"><span>Aircraft</span><span>${p.aircraft.length}</span></div>
        <div class="stats-line"><span>Yachts</span><span>${p.yachts.length}</span></div>
        <div class="stats-line"><span>Collectibles</span><span>${p.collectibles.length}</span></div>
        <div class="stats-line"><span>Islands</span><span>${p.islands.length}</span></div>

        <h4>Earned</h4>
        <div class="stats-line mono"><span>In the clicker</span><span>${fmtMoney(p.stats.earnedClicker)}</span></div>
        <div class="stats-line mono"><span>In business</span><span>${fmtMoney(p.stats.earnedBusiness)}</span></div>
        <div class="stats-line mono"><span>On rent</span><span>${fmtMoney(p.stats.earnedRent)}</span></div>
        <div class="stats-line mono"><span>On dividends</span><span>${fmtMoney(p.stats.earnedDividends)}</span></div>
        <div class="stats-line mono"><span>On trading</span><span>${fmtMoney(p.stats.earnedTrading)}</span></div>
        <div class="stats-line mono"><span>On crypto trading</span><span>${fmtMoney(p.stats.earnedCrypto)}</span></div>
      </div>

      <button class="btn btn-secondary btn-full" id="btn-check-updates" style="margin-bottom:10px" type="button">Check for Updates (v${APP_VERSION})</button>
      <button class="btn btn-danger btn-full" id="btn-reset-save" type="button">Reset Local Progress</button>
    </div>
  `;

  $('#btn-edit-profile').onclick = openRoomModal;
  $('#btn-open-account').onclick = openAccountModal;
  $('#btn-open-forbs').onclick = openForbsModal;
  $('#btn-check-updates').onclick = () => checkForUpdates(true);
  $('#btn-reset-save').onclick = () => {
    openModal(`
      <h3 class="modal-title">Reset Progress?</h3>
      <p class="modal-sub">This clears your local cash, businesses, stocks, and items.</p>
      <div class="btn-row" style="margin-bottom:0">
        <button class="btn btn-danger" id="confirm-reset" type="button">Reset</button>
        <button class="btn btn-soft" id="cancel-reset" type="button">Cancel</button>
      </div>
    `);
    $('#cancel-reset').onclick = closeModal;
    $('#confirm-reset').onclick = () => {
      const m = createInitialMarket();
      if (state.room.online && state.room.code) {
        removePlayerFromOnline(state.room.code, state.player.id).catch(() => {});
      }
      state = {
        player: createInitialPlayer(state.player.name, 0),
        market: m,
        auctions: createInitialAuctions(m),
        room: { code: 'LOCAL', online: false, startCash: 0, goalAmount: 0, exclusiveAssets: true, botsEnabled: false, bots: [], remotePlayers: {}, trophies: {} },
        feed: ['Fresh start! Good luck!'],
        chat: [],
        inbox: []
      };
      saveLocalState(state);
      closeModal();
      toast('Game reset!', 'success');
      setTab('earnings');
    };
  };
}

// ======================== SUB-VIEWS ========================
function renderSubHeader(title, onBack) {
  return `
    <div class="sub-header">
      <button class="back-btn" id="btn-sub-back" type="button" aria-label="Back">←</button>
      <h2>${title}</h2>
    </div>
  `;
}

function bindBack(onBack) {
  const b = $('#btn-sub-back');
  if (b) b.onclick = onBack || (() => { ui.subView = null; ui.selectedId = null; render(); });
}

function renderSubView() {
  switch (ui.subView) {
    case 'startBiz': return renderStartBiz();
    case 'mergers': return renderMergers();
    case 'stockMarket': return renderStockMarket();
    case 'stockDetail': return renderStockDetail(ui.selectedId);
    case 'reMarket': return renderReMarket();
    case 'myProps': return renderMyProps();
    case 'cryptoExchange': return renderCryptoExchange();
    case 'cryptoDetail': return renderCryptoDetail(ui.selectedId);
    case 'carShop': return renderVehicleShop('Car Showroom', CARS, 'cars', '');
    case 'aircraftShop': return renderVehicleShop('Aircraft Shop', AIRCRAFT, 'aircraft', 'aircraft');
    case 'yachtShop': return renderVehicleShop('Yacht Shop', YACHTS, 'yachts', 'yacht');
    case 'garage': return renderStorageView('Garage', state.player.cars, CARS, 'Visit a car dealership to purchase a car.');
    case 'hangar': return renderStorageView('Hangar', state.player.aircraft, AIRCRAFT, 'Visit the aircraft shop to buy an aircraft.');
    case 'harbor': return renderStorageView('Harbor', state.player.yachts, YACHTS, 'Visit the yacht shop to buy a yacht.');
    case 'islands': return renderIslandsView();
    case 'collectionDetail': return renderCollectionDetail(ui.selectedId);
    case 'insignia': return renderInsigniaView();
    default: ui.subView = null; render();
  }
}

function renderStartBiz() {
  mainEl.innerHTML = `
    ${renderSubHeader('Choose a business')}
    <div class="page-pad" style="padding-top:8px">
      <div class="biz-grid">
        ${BUSINESS_CATEGORIES.map(c => `
          <button class="biz-cat-card" data-buy-biz="${c.id}" type="button">
            <div class="biz-icon-circle" style="background:${c.color}">${c.icon}</div>
            <div>
              <div class="biz-cat-name">${c.name}</div>
              <div class="biz-cat-price mono">From ${fmtCompact(c.cost)}</div>
            </div>
          </button>
        `).join('')}
      </div>
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-buy-biz]').forEach(btn => {
    btn.onclick = () => {
      const cat = getBizCat(btn.dataset.buyBiz);
      if (!cat) return;
      openModal(`
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
          <div class="biz-icon-circle" style="background:${cat.color}">${cat.icon}</div>
          <div>
            <h3 class="modal-title" style="margin:0">${cat.name}</h3>
            <div style="font-size:12px;color:var(--text-muted)">${cat.desc}</div>
          </div>
        </div>
        <div class="info-box">
          <div class="info-row"><span>Opening Cost</span><strong class="mono">${fmtMoney(cat.cost)}</strong></div>
          <div class="info-row"><span>Base Income</span><strong class="mono" style="color:var(--green)">${fmtMoney(cat.baseIncome)} / hr</strong></div>
          <div class="info-row"><span>Slots Used</span><strong>${state.player.businesses.length}/10</strong></div>
        </div>
        <button class="btn btn-primary btn-full" id="confirm-open-biz" ${(state.player.cash >= cat.cost && state.player.businesses.length < 10) ? '' : 'disabled'} type="button">
          ${state.player.businesses.length >= 10 ? 'All 10 slots full' : `Open for ${fmtCompact(cat.cost)}`}
        </button>
      `);
      $('#confirm-open-biz').onclick = () => {
        if (state.player.cash < cat.cost || state.player.businesses.length >= 10) return;
        state.player.cash -= cat.cost;
        state.player.businesses.push({
          uid: uid('biz'),
          id: cat.id,
          stage: 1,
          earned: 0,
          vault: cat.isBank ? cat.cost : 0,
          depositRate: cat.isBank ? 6.3 : undefined,
          loanRate: cat.isBank ? 9.6 : undefined,
          isMerger: false
        });
        addFeed(`${state.player.name} launched a ${cat.name}!`, true);
        saveLocalState(state);
        if (state.room.online) pushPlayerToOnline(state).catch(() => {});
        closeModal();
        toast(`${cat.name} launched!`, 'success');
        ui.subView = null;
        render();
      };
    };
  });
}

function renderMergers() {
  mainEl.innerHTML = `
    ${renderSubHeader('Business mergers')}
    <div class="page-pad" style="padding-top:8px">
      ${BUSINESS_MERGERS.map(m => {
        const checks = m.reqs.map(r => ({ ...r, ...checkMergerReq(state.player, state.market, r) }));
        const allDone = checks.every(c => c.done) && state.player.cash >= m.openCost;
        const already = state.player.businesses.some(b => b.isMerger && b.id === m.id);
        return `
          <div class="merger-card">
            <div class="merger-head">
              <div class="biz-icon-circle" style="background:${m.color}">${m.icon}</div>
              <div>
                <h3>${m.name}</h3>
                <div style="font-size:12px;color:var(--text-muted)">${m.effect}</div>
              </div>
            </div>
            ${checks.map(c => {
              const pct = Math.min(100, (c.cur / c.target) * 100);
              return `
                <div class="merger-req">
                  <div class="merger-req-top">
                    <span>${c.label}</span>
                    <span class="${c.done ? 'check' : 'mono'}">${c.done ? '✓ Done' : `${fmtCompact(c.cur)} / ${fmtCompact(c.target)}`}</span>
                  </div>
                  <div class="progress-track light"><div class="progress-fill blue" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join('')}
            <div class="info-row" style="font-size:13px;margin:10px 0;">
              <span>Investment to open</span><strong class="mono">${fmtCompact(m.openCost)}</strong>
            </div>
            <button class="btn btn-primary btn-full btn-sm" data-launch-merger="${m.id}" ${(allDone && !already) ? '' : 'disabled'} type="button">
              ${already ? 'Already Launched' : `Launch Merger`}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-launch-merger]').forEach(btn => {
    btn.onclick = () => {
      const m = getMergerDef(btn.dataset.launchMerger);
      if (!m || state.player.cash < m.openCost) return;
      state.player.cash -= m.openCost;
      state.player.businesses.push({ uid: uid('mrg'), id: m.id, stage: 1, earned: 0, isMerger: true });
      addFeed(`🏆 ${state.player.name} completed the ${m.name} merger!`, true);
      saveLocalState(state);
      if (state.room.online) pushPlayerToOnline(state).catch(() => {});
      toast(`${m.name} launched!`, 'success');
      render();
    };
  });
}

function renderStockMarket() {
  let list = STOCKS.map(s => ({ ...s, m: state.market.stocks[s.id] }));
  if (ui.stockFilter === 'highest_div') list.sort((a, b) => b.dividendPct - a.dividendPct);
  else if (ui.stockFilter === 'lowest_div') list.sort((a, b) => a.dividendPct - b.dividendPct);
  else if (ui.stockFilter === 'cheap') list.sort((a, b) => a.m.price - b.m.price);
  else if (ui.stockFilter === 'expensive') list.sort((a, b) => b.m.price - a.m.price);

  mainEl.innerHTML = `
    ${renderSubHeader('Stock market')}
    <div class="chip-row">
      <button class="chip ${ui.stockFilter === 'highest_div' ? 'active' : ''}" data-sf="highest_div" type="button">Highest dividend</button>
      <button class="chip ${ui.stockFilter === 'lowest_div' ? 'active' : ''}" data-sf="lowest_div" type="button">Lowest dividend</button>
      <button class="chip ${ui.stockFilter === 'cheap' ? 'active' : ''}" data-sf="cheap" type="button">Cheap first</button>
      <button class="chip ${ui.stockFilter === 'expensive' ? 'active' : ''}" data-sf="expensive" type="button">Expensive first</button>
    </div>
    <div class="asset-list">
      ${list.map(s => {
        const diff = s.m.price - s.m.prevPrice;
        const pct = s.m.prevPrice ? (diff / s.m.prevPrice) * 100 : 0;
        const owned = state.player.stocks[s.id]?.qty || 0;
        return `
          <button class="asset-row" data-open-stock="${s.id}" type="button">
            <div class="asset-avatar" style="background:${s.color}">${s.ticker.slice(0, 3)}</div>
            <div class="asset-mid">
              <div class="asset-name">${s.name}</div>
              <div class="asset-sub">${owned > 0 ? `Owned: ${fmtInt(owned)} • ` : ''}Div ${s.dividendPct.toFixed(2)}% • ${fmtCompact(s.m.available).replace('$','')} left</div>
            </div>
            <div class="asset-right">
              <div class="asset-price mono">${fmtMoney(s.m.price)}</div>
              <div class="${diff >= 0 ? 'delta-pos' : 'delta-neg'}">${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-sf]').forEach(c => {
    c.onclick = () => { ui.stockFilter = c.dataset.sf; render(); };
  });
  mainEl.querySelectorAll('[data-open-stock]').forEach(el => {
    el.onclick = () => { ui.subView = 'stockDetail'; ui.selectedId = el.dataset.openStock; render(); };
  });
}

function renderStockDetail(sid) {
  const s = STOCKS.find(x => x.id === sid);
  const m = state.market.stocks[sid];
  if (!s || !m) { ui.subView = 'stockMarket'; render(); return; }
  const diff = m.price - m.prevPrice;
  const pct = m.prevPrice ? (diff / m.prevPrice) * 100 : 0;
  const pos = state.player.stocks[sid] || { qty: 0, avgCost: 0 };

  mainEl.innerHTML = `
    ${renderSubHeader(s.name, () => { ui.subView = 'stockMarket'; render(); })}
    <div class="page-pad" style="padding-top:6px">
      <div style="text-align:center;margin-bottom:8px;">
        <div class="asset-avatar" style="background:${s.color};width:56px;height:56px;margin:0 auto 8px;font-size:16px">${s.ticker.slice(0, 3)}</div>
        <div class="pill-badge blue">${s.sector} • Shared Market</div>
      </div>

      <div class="chart-box">
        <canvas id="stock-chart" class="chart-canvas"></canvas>
      </div>

      <div class="btn-row">
        <button class="btn btn-primary" id="btn-buy-stock" type="button">Buy shares</button>
        <button class="btn btn-secondary" id="btn-sell-stock" ${pos.qty > 0 ? '' : 'disabled'} type="button">Sell (${fmtInt(pos.qty)})</button>
      </div>

      <h3 style="margin:6px 0 10px;font-size:20px;font-weight:800;">Details</h3>
      <div class="info-box">
        <div class="info-row"><span>Share price</span><strong class="mono">${fmtMoney(m.price)}</strong></div>
        <div class="info-row"><span>Recent change</span><strong class="${diff >= 0 ? 'delta-pos' : 'delta-neg'}">${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%</strong></div>
        <div class="info-row"><span>Dividend yield (3h)</span><strong>${s.dividendPct.toFixed(2)}%</strong></div>
        <div class="info-row"><span>Company capitalization</span><strong class="mono">${fmtCompact(m.price * s.totalShares)}</strong></div>
        <div class="info-row"><span>Available in room</span><strong class="mono">${fmtInt(m.available)}</strong></div>
        ${pos.qty > 0 ? `<div class="info-row"><span>Your shares</span><strong class="mono">${fmtInt(pos.qty)} (${fmtCompact(pos.qty * m.price)})</strong></div>` : ''}
      </div>
    </div>
  `;
  bindBack(() => { ui.subView = 'stockMarket'; render(); });
  requestAnimationFrame(() => drawLineChart($('#stock-chart'), m.history, diff >= 0 ? '#16a34a' : '#2979ff'));

  $('#btn-buy-stock').onclick = () => openTradeModal('stock', 'buy', sid);
  $('#btn-sell-stock').onclick = () => openTradeModal('stock', 'sell', sid);
}

function renderCryptoExchange() {
  let list = CRYPTOS.map(c => ({ ...c, m: state.market.cryptos[c.id] }));
  if (ui.cryptoFilter === 'gainers') list.sort((a, b) => (a.m.prevPrice ? (b.m.price - b.m.prevPrice) / Math.max(0.0001, b.m.prevPrice) - (a.m.price - a.m.prevPrice) / a.m.prevPrice : 0));
  else if (ui.cryptoFilter === 'losers') list.sort((a, b) => (a.m.prevPrice ? (a.m.price - a.m.prevPrice) / a.m.prevPrice - (b.m.price - b.m.prevPrice) / Math.max(0.0001, b.m.prevPrice) : 0));
  else if (ui.cryptoFilter === 'cap') list.sort((a, b) => b.m.price * b.supply - a.m.price * a.supply);

  mainEl.innerHTML = `
    ${renderSubHeader('Cryptoexchange')}
    <div class="chip-row">
      <button class="chip ${ui.cryptoFilter === 'hot' ? 'active' : ''}" data-cf="hot" type="button">Hot</button>
      <button class="chip ${ui.cryptoFilter === 'gainers' ? 'active' : ''}" data-cf="gainers" type="button">Gainers</button>
      <button class="chip ${ui.cryptoFilter === 'losers' ? 'active' : ''}" data-cf="losers" type="button">Losers</button>
      <button class="chip ${ui.cryptoFilter === 'cap' ? 'active' : ''}" data-cf="cap" type="button">Highest Cap</button>
    </div>
    <div class="asset-list">
      ${list.map(c => {
        const diff = c.m.price - c.m.prevPrice;
        const pct = c.m.prevPrice ? (diff / c.m.prevPrice) * 100 : 0;
        const owned = state.player.cryptos[c.id]?.qty || 0;
        return `
          <button class="asset-row" data-open-crypto="${c.id}" type="button">
            <div class="asset-avatar" style="background:${c.color}">${c.symbol.slice(0, 3)}</div>
            <div class="asset-mid">
              <div class="asset-name">${c.name}</div>
              <div class="asset-sub">${owned > 0 ? `Owned: ${owned.toFixed(4)} ${c.symbol}` : 'Available'}</div>
            </div>
            <div class="asset-right">
              <div class="asset-price mono">${fmtMoney(c.m.price, c.price < 2 ? 4 : 2)}</div>
              <div class="${diff >= 0 ? 'delta-pos' : 'delta-neg'}">${diff >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%</div>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-cf]').forEach(ch => {
    ch.onclick = () => { ui.cryptoFilter = ch.dataset.cf; render(); };
  });
  mainEl.querySelectorAll('[data-open-crypto]').forEach(el => {
    el.onclick = () => { ui.subView = 'cryptoDetail'; ui.selectedId = el.dataset.openCrypto; render(); };
  });
}

function renderCryptoDetail(cid) {
  const c = CRYPTOS.find(x => x.id === cid);
  const m = state.market.cryptos[cid];
  if (!c || !m) { ui.subView = 'cryptoExchange'; render(); return; }
  const diff = m.price - m.prevPrice;
  const pct = m.prevPrice ? (diff / m.prevPrice) * 100 : 0;
  const pos = state.player.cryptos[cid] || { qty: 0, avgCost: 0 };

  mainEl.innerHTML = `
    ${renderSubHeader(c.name, () => { ui.subView = 'cryptoExchange'; render(); })}
    <div class="page-pad" style="padding-top:6px">
      <div style="text-align:center;margin-bottom:8px;">
        <div class="asset-avatar" style="background:${c.color};width:56px;height:56px;margin:0 auto 8px;font-size:15px">${c.symbol}</div>
        <div class="stat-banner-val mono" style="font-size:28px">${fmtMoney(m.price, c.price < 2 ? 4 : 2)}</div>
        <div class="${diff >= 0 ? 'delta-pos' : 'delta-neg'}">${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
      </div>

      <div class="chart-box">
        <canvas id="crypto-chart" class="chart-canvas"></canvas>
      </div>

      <div class="btn-row">
        <button class="btn btn-primary" id="btn-buy-crypto" type="button">Buy ${c.symbol}</button>
        <button class="btn btn-secondary" id="btn-sell-crypto" ${pos.qty > 0 ? '' : 'disabled'} type="button">Sell</button>
      </div>

      <div class="info-box">
        <div class="info-row"><span>Your balance</span><strong class="mono">${pos.qty.toFixed(4)} ${c.symbol}</strong></div>
        <div class="info-row"><span>Position value</span><strong class="mono">${fmtMoney(pos.qty * m.price)}</strong></div>
        <div class="info-row"><span>Total supply</span><strong class="mono">${fmtInt(c.supply)}</strong></div>
      </div>
    </div>
  `;
  bindBack(() => { ui.subView = 'cryptoExchange'; render(); });
  requestAnimationFrame(() => drawLineChart($('#crypto-chart'), m.history, diff >= 0 ? '#16a34a' : '#e53935'));
  $('#btn-buy-crypto').onclick = () => openTradeModal('crypto', 'buy', cid);
  $('#btn-sell-crypto').onclick = () => openTradeModal('crypto', 'sell', cid);
}

function openTradeModal(kind, side, id) {
  const def = kind === 'stock' ? STOCKS.find(x => x.id === id) : CRYPTOS.find(x => x.id === id);
  const m = kind === 'stock' ? state.market.stocks[id] : state.market.cryptos[id];
  const price = m.price;
  const pos = (kind === 'stock' ? state.player.stocks[id] : state.player.cryptos[id]) || { qty: 0, avgCost: 0 };
  const maxBuyAmt = kind === 'stock'
    ? Math.min(state.player.cash, m.available * price)
    : state.player.cash;
  const maxQty = side === 'buy'
    ? (kind === 'stock' ? Math.floor(maxBuyAmt / price) : maxBuyAmt / price)
    : pos.qty;

  openModal(`
    <h3 class="modal-title">${side === 'buy' ? 'Buy' : 'Sell'} ${def.name}</h3>
    <p class="modal-sub">Live price: <strong class="mono">${fmtMoney(price, price < 2 ? 4 : 2)}</strong> • Cash: <strong class="mono">${fmtCompact(state.player.cash)}</strong></p>

    <label class="field-label">Quantity (${kind === 'stock' ? 'shares' : def.symbol})</label>
    <input class="text-input mono" id="trade-qty" type="number" step="${kind === 'stock' ? '1' : 'any'}" min="0" value="${side === 'sell' ? maxQty : maxQty <= 0 ? 0 : Math.max(kind === 'stock' ? 1 : 0.01, Number((maxQty * 0.25).toFixed(kind === 'stock' ? 0 : 4)))}" />

    <div class="quick-amt-row">
      <button class="chip" data-pct="0.1" type="button">10%</button>
      <button class="chip" data-pct="0.25" type="button">25%</button>
      <button class="chip" data-pct="0.5" type="button">50%</button>
      <button class="chip" data-pct="1" type="button">MAX</button>
    </div>

    <div class="info-box">
      <div class="info-row"><span>Order Total</span><strong class="mono" id="trade-total">$0.00</strong></div>
    </div>

    <button class="btn ${side === 'buy' ? 'btn-primary' : 'btn-danger'} btn-full" id="confirm-trade" type="button">
      Confirm ${side === 'buy' ? 'Purchase' : 'Sale'}
    </button>
  `);

  const inp = $('#trade-qty');
  const upd = () => {
    const q = Math.max(0, Number(inp.value) || 0);
    $('#trade-total').textContent = fmtMoney(q * price);
  };
  upd();
  inp.oninput = upd;
  modalBody.querySelectorAll('[data-pct]').forEach(b => {
    b.onclick = () => {
      const val = maxQty * Number(b.dataset.pct);
      inp.value = kind === 'stock' ? Math.floor(val) : Number(val.toFixed(6));
      upd();
    };
  });

  $('#confirm-trade').onclick = () => {
    const q = Math.max(0, Number(inp.value) || 0);
    if (q <= 0) return;
    if (side === 'buy') {
      const qty = kind === 'stock' ? Math.floor(q) : q;
      const cost = qty * price;
      if (qty <= 0 || cost > state.player.cash + 0.01) return toast('Insufficient cash', 'error');
      if (kind === 'stock' && qty > m.available) return toast('Not enough shares left in room', 'error');

      state.player.cash -= cost;
      const map = kind === 'stock' ? state.player.stocks : state.player.cryptos;
      const prev = map[id] || { qty: 0, avgCost: price };
      const newQty = prev.qty + qty;
      map[id] = { qty: newQty, avgCost: (prev.qty * prev.avgCost + cost) / newQty };

      if (kind === 'stock') {
        m.available -= qty;
        // Player trade moves price up slightly
        m.prevPrice = m.price;
        m.price = Number((m.price * (1 + Math.min(0.035, qty / (def.totalShares * 0.02)))).toFixed(2));
        m.history.push(m.price);
        if (m.history.length > 36) m.history.shift();
      }
      toast(`Bought ${kind === 'stock' ? fmtInt(qty) : qty.toFixed(4)} ${def.name}!`, 'success');
    } else {
      const qty = Math.min(pos.qty, kind === 'stock' ? Math.floor(q) : q);
      if (qty <= 0) return;
      const proceeds = qty * price;
      const profit = proceeds - qty * pos.avgCost;
      state.player.cash += proceeds;
      if (kind === 'stock') {
        state.player.stats.earnedTrading += Math.max(0, profit);
        m.available = Math.min(def.totalShares, m.available + qty);
        m.prevPrice = m.price;
        m.price = Math.max(0.5, Number((m.price * (1 - Math.min(0.03, qty / (def.totalShares * 0.025)))).toFixed(2)));
        m.history.push(m.price);
        if (m.history.length > 36) m.history.shift();
      } else {
        state.player.stats.earnedCrypto += Math.max(0, profit);
      }
      const map = kind === 'stock' ? state.player.stocks : state.player.cryptos;
      const rem = pos.qty - qty;
      if (rem <= 1e-8) delete map[id];
      else map[id] = { qty: rem, avgCost: pos.avgCost };
      toast(`Sold for ${fmtCompact(proceeds)}!`, 'success');
    }
    saveLocalState(state);
    if (state.room.online) pushMarketToOnline(state).catch(() => {});
    closeModal();
    render();
  };
}

function renderReMarket() {
  let list = [...REAL_ESTATE];
  if (ui.reSort === 'cheap') list.sort((a, b) => a.price - b.price);
  else list.sort((a, b) => b.price - a.price);

  mainEl.innerHTML = `
    ${renderSubHeader('Real estate market')}
    <div style="padding:0 16px 8px;font-size:13px;color:var(--text-muted)">Balance: <strong class="mono">${fmtMoney(state.player.cash)}</strong></div>
    <div class="chip-row">
      <button class="chip ${ui.reSort === 'expensive' ? 'active' : ''}" data-rs="expensive" type="button">Expensive first</button>
      <button class="chip ${ui.reSort === 'cheap' ? 'active' : ''}" data-rs="cheap" type="button">Cheap first</button>
    </div>
    <div class="page-pad" style="padding-top:6px">
      ${list.map(r => {
        const owner = state.market.owners?.[r.id];
        const mine = state.player.realEstate.includes(r.id);
        const rivalOwned = state.room.exclusiveAssets && owner && owner.playerId !== state.player.id;
        return `
          <div class="re-card">
            <div class="re-card-visual" style="background:${r.grad}">
              <span>${r.tier} • +${fmtCompact(r.rentPerHour)}/hr</span>
              ${mine ? `<span class="owner-chip mine">Owned by You</span>` : rivalOwned ? `<span class="owner-chip">Owner: ${escapeHtml(owner.playerName)}</span>` : ''}
            </div>
            <div class="re-card-body">
              <div>
                <div class="re-price mono">${fmtCompact(r.price)}</div>
                <div class="re-loc">📍 ${r.name}</div>
              </div>
              ${mine
                ? `<button class="btn btn-soft btn-sm" disabled type="button">Owned</button>`
                : rivalOwned
                  ? `<button class="btn btn-orange btn-sm" data-buyout-re="${r.id}" type="button">Buyout</button>`
                  : `<button class="btn btn-primary btn-sm" data-buy-re="${r.id}" ${state.player.cash >= r.price ? '' : 'disabled'} type="button">Buy</button>`
              }
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-rs]').forEach(c => { c.onclick = () => { ui.reSort = c.dataset.rs; render(); }; });
  mainEl.querySelectorAll('[data-buy-re]').forEach(b => {
    b.onclick = () => {
      const r = REAL_ESTATE.find(x => x.id === b.dataset.buyRe);
      if (!r || state.player.cash < r.price) return;
      state.player.cash -= r.price;
      state.player.realEstate.push(r.id);
      const ownerInfo = { playerId: state.player.id, playerName: state.player.name, price: r.price };
      state.market.owners[r.id] = ownerInfo;
      addFeed(`${state.player.name} acquired ${r.name}!`, true);
      saveLocalState(state);
      if (state.room.online) {
        claimOwnerOnline(state.room.code, r.id, ownerInfo).catch(() => {});
        pushPlayerToOnline(state).catch(() => {});
      }
      toast(`Purchased ${r.name}!`, 'success');
      render();
    };
  });
  mainEl.querySelectorAll('[data-buyout-re]').forEach(b => {
    b.onclick = () => {
      const r = REAL_ESTATE.find(x => x.id === b.dataset.buyoutRe);
      const owner = state.market.owners[r.id];
      const buyoutPrice = Math.round(r.price * 1.35);
      openModal(`
        <h3 class="modal-title">${r.name}</h3>
        <p class="modal-sub">Currently owned by <strong>${escapeHtml(owner.playerName)}</strong>.</p>
        <div class="info-box">
          <div class="info-row"><span>Instant Buyout (+35%)</span><strong class="mono">${fmtMoney(buyoutPrice)}</strong></div>
          <div class="info-row"><span>Rent Income</span><strong class="mono" style="color:var(--green)">+${fmtCompact(r.rentPerHour)}/hr</strong></div>
        </div>
        <button class="btn btn-orange btn-full" id="confirm-buyout" ${state.player.cash >= buyoutPrice ? '' : 'disabled'} type="button">Instant Buyout (${fmtCompact(buyoutPrice)})</button>

        <div class="divider"></div>
        <div style="font-weight:800;font-size:13px;margin-bottom:4px">🤝 Or Send Private Offer</div>
        <div style="display:flex;gap:8px">
          <input class="text-input mono" id="inp-offer-amt" type="number" min="1" value="${Math.round(r.price * 1.1)}" />
          <button class="btn btn-primary btn-sm" id="btn-send-offer" type="button">Send Offer</button>
        </div>
      `);
      $('#confirm-buyout').onclick = () => {
        if (state.player.cash < buyoutPrice) return;
        state.player.cash -= buyoutPrice;
        state.player.realEstate.push(r.id);
        const ownerInfo = { playerId: state.player.id, playerName: state.player.name, price: buyoutPrice };
        state.market.owners[r.id] = ownerInfo;
        addFeed(`⚡ ${state.player.name} bought out ${r.name} from ${owner.playerName}!`, true);
        saveLocalState(state);
        if (state.room.online) {
          claimOwnerOnline(state.room.code, r.id, ownerInfo).catch(() => {});
          sendInboxMessageOnline(state.room.code, owner.playerId, {
            id: uid('msg'), type: 'wire', amount: buyoutPrice, fromId: state.player.id, fromName: `${state.player.name} (Buyout: ${r.name})`, at: Date.now()
          }).catch(() => {});
          pushPlayerToOnline(state).catch(() => {});
        }
        closeModal();
        toast(`Took over ${r.name}!`, 'success');
        render();
      };
      $('#btn-send-offer').onclick = async () => {
        const amt = Math.max(0, Number($('#inp-offer-amt').value) || 0);
        if (amt <= 0 || state.player.cash < amt) return toast('Insufficient cash', 'error');
        state.player.cash -= amt;
        if (state.room.online) {
          await sendInboxMessageOnline(state.room.code, owner.playerId, {
            id: uid('msg'), type: 'buy_offer', itemType: 're', itemId: r.id, itemName: r.name,
            amount: amt, fromId: state.player.id, fromName: state.player.name, at: Date.now()
          }).catch(() => {});
        }
        saveLocalState(state);
        closeModal();
        toast(`Sent ${fmtCompact(amt)} offer to ${owner.playerName}!`, 'success');
      };
    };
  });
}

function renderMyProps() {
  const mine = REAL_ESTATE.filter(r => state.player.realEstate.includes(r.id));
  mainEl.innerHTML = `
    ${renderSubHeader('My property')}
    <div class="page-pad" style="padding-top:6px">
      ${mine.length === 0
        ? `<div class="empty-state center">No properties yet. Visit the Real Estate market to start earning rent!</div>`
        : mine.map(r => `
            <div class="re-card">
              <div class="re-card-visual" style="background:${r.grad};height:88px">
                <span>${r.tier}</span>
                <span class="owner-chip mine">+${fmtCompact(r.rentPerHour)}/hr</span>
              </div>
              <div class="re-card-body">
                <div>
                  <div class="re-price mono">${fmtCompact(r.price)}</div>
                  <div class="re-loc">📍 ${r.name}</div>
                </div>
                <button class="btn btn-danger btn-sm" data-sell-re="${r.id}" type="button">Sell</button>
              </div>
            </div>
          `).join('')
      }
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-sell-re]').forEach(b => {
    b.onclick = () => {
      const r = REAL_ESTATE.find(x => x.id === b.dataset.sellRe);
      if (!r) return;
      state.player.cash += Math.round(r.price * 0.85);
      state.player.realEstate = state.player.realEstate.filter(id => id !== r.id);
      if (state.market.owners[r.id]?.playerId === state.player.id) {
        delete state.market.owners[r.id];
        if (state.room.online) deleteOwnerOnline(state.room.code, r.id).catch(() => {});
      }
      saveLocalState(state);
      if (state.room.online) pushPlayerToOnline(state).catch(() => {});
      toast(`Sold ${r.name}`, 'success');
      render();
    };
  });
}

function renderVehicleShop(title, items, field, cardClass) {
  mainEl.innerHTML = `
    ${renderSubHeader(title)}
    <div style="padding:0 16px 10px;font-size:13px;color:var(--text-muted)">Balance: <strong class="mono">${fmtMoney(state.player.cash)}</strong></div>
    <div class="page-pad" style="padding-top:4px">
      ${items.map(v => {
        const owned = state.player[field].includes(v.id);
        return `
          <div class="shop-item-card ${cardClass}">
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="font-size:34px">${v.icon}</div>
              <div>
                <div style="font-size:17px;font-weight:800">${v.name}</div>
                <div style="font-size:12px;opacity:0.85">${v.tier} • <span class="mono">${fmtCompact(v.price)}</span></div>
              </div>
            </div>
            <button class="btn ${owned ? 'btn-soft' : 'btn-primary'} btn-sm" data-buy-v="${v.id}" ${(owned || state.player.cash < v.price) ? 'disabled' : ''} type="button">
              ${owned ? 'Owned' : 'Buy'}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-buy-v]').forEach(b => {
    b.onclick = () => {
      const v = items.find(x => x.id === b.dataset.buyV);
      if (!v || state.player.cash < v.price) return;
      state.player.cash -= v.price;
      state.player[field].push(v.id);
      saveLocalState(state);
      toast(`Purchased ${v.name}!`, 'success');
      render();
    };
  });
}

function renderStorageView(title, ownedIds, catalog, emptyMsg) {
  const owned = catalog.filter(x => ownedIds.includes(x.id));
  mainEl.innerHTML = `
    ${renderSubHeader(title)}
    <div class="page-pad" style="padding-top:8px">
      ${owned.length === 0
        ? `<div class="empty-state center"><div style="font-size:42px;margin-bottom:10px">⭕</div><strong>${title} empty</strong><p>${emptyMsg}</p></div>`
        : owned.map(v => `
            <div class="shop-item-card">
              <div style="display:flex;align-items:center;gap:12px;">
                <div style="font-size:34px">${v.icon}</div>
                <div>
                  <div style="font-size:16px;font-weight:800">${v.name}</div>
                  <div style="font-size:12px;color:var(--text-muted)">${v.tier} • Value ${fmtCompact(v.price)}</div>
                </div>
              </div>
              <span class="pill-badge green">Owned</span>
            </div>
          `).join('')
      }
    </div>
  `;
  bindBack();
}

function renderIslandsView() {
  mainEl.innerHTML = `
    ${renderSubHeader('Islands')}
    <div style="padding:0 16px 10px;font-size:13px;color:var(--text-muted)">Balance: <strong class="mono">${fmtMoney(state.player.cash)}</strong></div>
    <div class="page-pad" style="padding-top:4px">
      ${ISLANDS.map(isl => {
        const owned = state.player.islands.includes(isl.id);
        const owner = state.market.owners?.[isl.id];
        const rival = state.room.exclusiveAssets && owner && owner.playerId !== state.player.id;
        return `
          <div class="shop-item-card island">
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="font-size:36px">${isl.icon}</div>
              <div>
                <div style="font-size:17px;font-weight:800">${isl.name}</div>
                <div style="font-size:12px;opacity:0.9">${isl.location} • <span class="mono">${fmtCompact(isl.price)}</span></div>
                ${rival ? `<div style="font-size:11px;margin-top:2px;font-weight:700">Owner: ${escapeHtml(owner.playerName)}</div>` : ''}
              </div>
            </div>
            <button class="btn ${owned ? 'btn-soft' : 'btn-primary'} btn-sm" style="${!owned ? 'background:#fff;color:#065f46' : ''}" ${rival ? `data-buyout-isl="${isl.id}"` : `data-buy-isl="${isl.id}" ${(owned || state.player.cash < isl.price) ? 'disabled' : ''}`} type="button">
              ${owned ? 'Owned' : rival ? 'Offer' : 'Buy'}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-buy-isl]').forEach(b => {
    b.onclick = () => {
      const isl = ISLANDS.find(x => x.id === b.dataset.buyIsl);
      if (!isl || state.player.cash < isl.price) return;
      state.player.cash -= isl.price;
      state.player.islands.push(isl.id);
      const ownerInfo = { playerId: state.player.id, playerName: state.player.name, price: isl.price };
      state.market.owners[isl.id] = ownerInfo;
      addFeed(`🏝️ ${state.player.name} purchased ${isl.name}!`, true);
      saveLocalState(state);
      if (state.room.online) {
        claimOwnerOnline(state.room.code, isl.id, ownerInfo).catch(() => {});
        pushPlayerToOnline(state).catch(() => {});
      }
      toast(`Welcome to ${isl.name}!`, 'success');
      render();
    };
  });
  mainEl.querySelectorAll('[data-buyout-isl]').forEach(b => {
    b.onclick = () => {
      const isl = ISLANDS.find(x => x.id === b.dataset.buyoutIsl);
      const owner = state.market.owners[isl.id];
      const buyoutPrice = Math.round(isl.price * 1.35);
      openModal(`
        <h3 class="modal-title">🏝️ ${isl.name}</h3>
        <p class="modal-sub">Currently owned by <strong>${escapeHtml(owner.playerName)}</strong>.</p>
        <div class="info-box">
          <div class="info-row"><span>Instant Buyout (+35%)</span><strong class="mono">${fmtMoney(buyoutPrice)}</strong></div>
        </div>
        <button class="btn btn-orange btn-full" id="confirm-isl-buyout" ${state.player.cash >= buyoutPrice ? '' : 'disabled'} type="button">Instant Buyout (${fmtCompact(buyoutPrice)})</button>
        <div class="divider"></div>
        <div style="font-weight:800;font-size:13px;margin-bottom:4px">🤝 Or Send Private Offer</div>
        <div style="display:flex;gap:8px">
          <input class="text-input mono" id="inp-isl-offer" type="number" min="1" value="${Math.round(isl.price * 1.1)}" />
          <button class="btn btn-primary btn-sm" id="btn-send-isl-offer" type="button">Send Offer</button>
        </div>
      `);
      $('#confirm-isl-buyout').onclick = () => {
        if (state.player.cash < buyoutPrice) return;
        state.player.cash -= buyoutPrice;
        state.player.islands.push(isl.id);
        const ownerInfo = { playerId: state.player.id, playerName: state.player.name, price: buyoutPrice };
        state.market.owners[isl.id] = ownerInfo;
        addFeed(`⚡ ${state.player.name} bought out island ${isl.name} from ${owner.playerName}!`, true);
        saveLocalState(state);
        if (state.room.online) {
          claimOwnerOnline(state.room.code, isl.id, ownerInfo).catch(() => {});
          sendInboxMessageOnline(state.room.code, owner.playerId, {
            id: uid('msg'), type: 'wire', amount: buyoutPrice, fromId: state.player.id, fromName: `${state.player.name} (Buyout: ${isl.name})`, at: Date.now()
          }).catch(() => {});
          pushPlayerToOnline(state).catch(() => {});
        }
        closeModal();
        toast(`You now own ${isl.name}!`, 'success');
        render();
      };
      $('#btn-send-isl-offer').onclick = async () => {
        const amt = Math.max(0, Number($('#inp-isl-offer').value) || 0);
        if (amt <= 0 || state.player.cash < amt) return toast('Insufficient cash', 'error');
        state.player.cash -= amt;
        if (state.room.online) {
          await sendInboxMessageOnline(state.room.code, owner.playerId, {
            id: uid('msg'), type: 'buy_offer', itemType: 'island', itemId: isl.id, itemName: isl.name,
            amount: amt, fromId: state.player.id, fromName: state.player.name, at: Date.now()
          }).catch(() => {});
        }
        saveLocalState(state);
        closeModal();
        toast(`Sent ${fmtCompact(amt)} offer to ${owner.playerName}!`, 'success');
      };
    };
  });
}

function renderCollectionDetail(catId) {
  const col = COLLECTIONS.find(c => c.id === catId);
  if (!col) return;
  mainEl.innerHTML = `
    ${renderSubHeader(col.name)}
    <div style="padding:0 16px 10px;font-size:13px;color:var(--text-muted)">Balance: <strong class="mono">${fmtMoney(state.player.cash)}</strong></div>
    <div class="page-pad" style="padding-top:4px">
      ${col.items.map(it => {
        const owned = state.player.collectibles.includes(it.id);
        return `
          <div class="shop-item-card">
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="font-size:32px">${col.emoji}</div>
              <div>
                <div style="font-size:15px;font-weight:800">${it.name}</div>
                <div style="font-size:12px;color:var(--text-muted)" class="mono">${fmtCompact(it.price)}</div>
              </div>
            </div>
            <button class="btn ${owned ? 'btn-soft' : 'btn-primary'} btn-sm" data-buy-col="${it.id}" ${(owned || state.player.cash < it.price) ? 'disabled' : ''} type="button">
              ${owned ? 'Owned' : 'Buy'}
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;
  bindBack();
  mainEl.querySelectorAll('[data-buy-col]').forEach(b => {
    b.onclick = () => {
      const it = col.items.find(x => x.id === b.dataset.buyCol);
      if (!it || state.player.cash < it.price) return;
      state.player.cash -= it.price;
      state.player.collectibles.push(it.id);
      saveLocalState(state);
      toast(`Collected ${it.name}!`, 'success');
      render();
    };
  });
}

function renderInsigniaView() {
  const ins = getUnlockedInsignias(state.player, state.market);
  mainEl.innerHTML = `
    ${renderSubHeader('Insignia')}
    <div class="page-pad" style="padding-top:8px">
      ${ins.map(x => `
        <div class="wide-item-card" style="opacity:${x.unlocked ? '1' : '0.65'}">
          <div class="biz-icon-circle" style="background:${x.color};width:56px;height:56px;font-size:26px">${x.icon}</div>
          <div style="flex:1">
            <div style="font-size:18px;font-weight:800">${x.name}</div>
            <div style="font-size:12px;color:var(--text-muted)">${x.req}</div>
          </div>
          <span class="pill-badge ${x.unlocked ? 'green' : ''}">${x.unlocked ? 'Unlocked' : 'Locked'}</span>
        </div>
      `).join('')}
    </div>
  `;
  bindBack();
}

// ======================== MULTIPLAYER MODALS ========================
function openForbsModal() {
  const lb = buildLeaderboard(state);
  const goal = state.room.goalAmount || 0;
  const trophies = Object.values(state.room.trophies || {});
  openModal(`
    <h3 class="modal-title">🏆 Live Forbs List</h3>
    <p class="modal-sub">${state.room.online ? `Room ${state.room.code} • Live Online` : 'Join or create an online room to compete with friends!'}</p>

    ${goal > 0 ? `
      <div class="info-box" style="background:var(--blue-soft)">
        <div style="display:flex;justify-content:space-between;font-weight:800;font-size:12px;margin-bottom:5px">
          <span>🏁 Race to ${fmtCompact(goal)}</span>
          <span class="mono">${state.room.winnerName ? `Winner: ${state.room.winnerName}` : `${Math.min(100, ((lb[0]?.fortune || 0) / goal) * 100).toFixed(1)}%`}</span>
        </div>
        <div class="progress-track light"><div class="progress-fill blue" style="width:${Math.min(100, ((lb[0]?.fortune || 0) / goal) * 100)}%"></div></div>
      </div>
    ` : ''}

    ${lb.map((pl, idx) => `
      <div class="player-row">
        <div class="player-rank ${idx === 0 ? 'top1' : idx === 1 ? 'top2' : idx === 2 ? 'top3' : ''}">${idx + 1}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:15px;font-weight:800">
            ${escapeHtml(pl.name)}
            ${pl.isYou ? '<span class="tag-you">YOU</span>' : ''}
          </div>
          <div style="font-size:12px;color:var(--text-muted)">+${fmtCompact(pl.incomeHr)}/hr • ${pl.bizCount || 0} biz</div>
        </div>
        <div style="text-align:right">
          <div class="mono" style="font-size:15px;font-weight:800">${fmtCompact(pl.fortune)}</div>
          ${!pl.isYou ? `<button class="btn btn-secondary btn-sm" style="margin-top:4px;padding:4px 8px;font-size:11px" data-interact="${pl.id}" type="button">Interact</button>` : ''}
        </div>
      </div>
    `).join('')}

    ${trophies.length > 0 ? `
      <div class="divider"></div>
      <div style="font-weight:800;font-size:13px;margin-bottom:6px">🥇 Room Firsts (Trophies)</div>
      ${trophies.map(tr => `<div class="info-row" style="font-size:12px"><span>${escapeHtml(tr.label)}</span><strong>${escapeHtml(tr.playerName)}</strong></div>`).join('')}
    ` : ''}

    <button class="btn btn-soft btn-full" id="close-forbs" style="margin-top:12px" type="button">Close</button>
  `);
  $('#close-forbs').onclick = closeModal;
  modalBody.querySelectorAll('[data-interact]').forEach(b => {
    b.onclick = () => {
      const target = lb.find(x => x.id === b.dataset.interact);
      if (target) openPlayerInteractModal(target);
    };
  });
}

function openPlayerInteractModal(target) {
  const myDeps = (state.player.bankDeposits || []).filter(d => d.toPlayerId === target.id);
  const myLoans = (state.player.bankLoans || []).filter(l => l.fromPlayerId === target.id);
  openModal(`
    <h3 class="modal-title">${escapeHtml(target.name)}</h3>
    <p class="modal-sub">Fortune: <strong class="mono">${fmtCompact(target.fortune)}</strong> • Income: <strong class="mono">${fmtCompact(target.incomeHr)}/hr</strong></p>

    <div class="info-box">
      <div style="font-weight:800;margin-bottom:6px">💸 Wire Cash (Live Online)</div>
      <div style="display:flex;gap:8px;">
        <input class="text-input mono" id="wire-amt" type="number" min="1" value="1000" />
        <button class="btn btn-primary btn-sm" id="btn-send-wire" type="button">Send</button>
      </div>
    </div>

    ${target.bankOpen ? `
      <div class="info-box" style="background:var(--blue-soft)">
        <div style="font-weight:800;margin-bottom:6px">🏦 ${escapeHtml(target.name)}'s Bank</div>
        <div class="info-row"><span>Deposit APY</span><strong class="mono">${target.depositRate.toFixed(2)}%</strong></div>
        <div class="info-row"><span>Loan APR</span><strong class="mono">${target.loanRate.toFixed(2)}%</strong></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
          <button class="btn btn-primary btn-sm" id="btn-dep-bank" type="button">Deposit $5K</button>
          <button class="btn btn-secondary btn-sm" id="btn-loan-bank" type="button">Borrow $10K</button>
        </div>
        ${myDeps.length > 0 ? `<button class="btn btn-success btn-sm btn-full" id="btn-withdraw-dep" style="margin-top:8px" type="button">Withdraw ${fmtCompact(myDeps.reduce((s, d) => s + d.amount, 0))}</button>` : ''}
        ${myLoans.length > 0 ? `<button class="btn btn-danger btn-sm btn-full" id="btn-repay-loan" style="margin-top:8px" type="button">Repay Loan ${fmtCompact(myLoans.reduce((s, l) => s + l.amount, 0))}</button>` : ''}
      </div>
    ` : ''}

    <button class="btn btn-soft btn-full" id="btn-back-forbs" type="button">Back to Leaderboard</button>
  `);
  $('#btn-back-forbs').onclick = openForbsModal;
  $('#btn-send-wire').onclick = async () => {
    const amt = Math.max(0, Number($('#wire-amt').value) || 0);
    if (amt <= 0 || state.player.cash < amt) return toast('Insufficient cash', 'error');
    state.player.cash -= amt;
    if (state.room.online) {
      await sendInboxMessageOnline(state.room.code, target.id, {
        id: uid('msg'), type: 'wire', amount: amt, fromId: state.player.id, fromName: state.player.name, at: Date.now()
      }).catch(() => {});
    }
    addFeed(`💸 ${state.player.name} wired ${fmtCompact(amt)} to ${target.name}`, true);
    saveLocalState(state);
    toast(`Sent ${fmtCompact(amt)} to ${target.name}!`, 'success');
    openPlayerInteractModal(target);
  };
  if (target.bankOpen) {
    $('#btn-dep-bank').onclick = async () => {
      if (state.player.cash < 5000) return toast('Need $5,000 cash', 'error');
      state.player.cash -= 5000;
      state.player.bankDeposits.push({ toPlayerId: target.id, toPlayerName: target.name, amount: 5000, rate: target.depositRate, createdAt: Date.now() });
      if (state.room.online) {
        await sendInboxMessageOnline(state.room.code, target.id, {
          id: uid('msg'), type: 'bank_deposit_in', amount: 5000, fromName: state.player.name, at: Date.now()
        }).catch(() => {});
      }
      saveLocalState(state);
      toast(`Deposited $5,000 at ${target.depositRate.toFixed(2)}%`, 'success');
      openPlayerInteractModal(target);
    };
    $('#btn-loan-bank').onclick = async () => {
      state.player.cash += 10000;
      state.player.bankLoans.push({ fromPlayerId: target.id, fromPlayerName: target.name, amount: 10000, rate: target.loanRate, createdAt: Date.now() });
      if (state.room.online) {
        await sendInboxMessageOnline(state.room.code, target.id, {
          id: uid('msg'), type: 'bank_loan_in', amount: 10000, fromName: state.player.name, at: Date.now()
        }).catch(() => {});
      }
      saveLocalState(state);
      toast(`Borrowed $10,000 from ${target.name}'s bank`, 'success');
      openPlayerInteractModal(target);
    };
    const wBtn = $('#btn-withdraw-dep');
    if (wBtn) wBtn.onclick = async () => {
      const total = myDeps.reduce((s, d) => s + d.amount, 0);
      state.player.cash += total;
      state.player.bankDeposits = state.player.bankDeposits.filter(d => d.toPlayerId !== target.id);
      if (state.room.online) {
        await sendInboxMessageOnline(state.room.code, target.id, {
          id: uid('msg'), type: 'bank_withdraw_in', amount: total, fromName: state.player.name, at: Date.now()
        }).catch(() => {});
      }
      saveLocalState(state);
      toast(`Withdrew ${fmtCompact(total)}!`, 'success');
      openPlayerInteractModal(target);
    };
    const rBtn = $('#btn-repay-loan');
    if (rBtn) rBtn.onclick = async () => {
      const total = myLoans.reduce((s, l) => s + l.amount, 0);
      const principal = myLoans.reduce((s, l) => s + (l.principal || l.amount), 0);
      if (state.player.cash < total) return toast('Not enough cash to repay', 'error');
      state.player.cash -= total;
      state.player.bankLoans = state.player.bankLoans.filter(l => l.fromPlayerId !== target.id);
      if (state.room.online) {
        await sendInboxMessageOnline(state.room.code, target.id, {
          id: uid('msg'), type: 'bank_repay_in', amount: total, interest: Math.max(0, total - principal), fromName: state.player.name, at: Date.now()
        }).catch(() => {});
      }
      saveLocalState(state);
      toast(`Repaid ${fmtCompact(total)} loan!`, 'success');
      openPlayerInteractModal(target);
    };
  }
}

function openListAuctionModal() {
  const options = [];
  for (const cid of state.player.collectibles || []) {
    const it = ALL_COLLECTION_ITEMS.find(x => x.id === cid);
    if (it) options.push({ key: `collectible:${it.id}`, label: `${it.emoji} ${it.name}`, basePrice: it.price });
  }
  for (const rid of state.player.realEstate || []) {
    const r = REAL_ESTATE.find(x => x.id === rid);
    if (r) options.push({ key: `re:${r.id}`, label: `🏠 ${r.name}`, basePrice: r.price });
  }
  for (const iid of state.player.islands || []) {
    const isl = ISLANDS.find(x => x.id === iid);
    if (isl) options.push({ key: `island:${isl.id}`, label: `🏝️ ${isl.name}`, basePrice: isl.price });
  }
  openModal(`
    <h3 class="modal-title">🔨 List My Item on Auction</h3>
    ${options.length === 0
      ? `<div class="empty-state">Buy a collectible, property, or island first to auction it.</div>`
      : `
        <label class="field-label">Select Item</label>
        <select class="text-input" id="auc-item-sel">
          ${options.map(o => `<option value="${o.key}" data-price="${o.basePrice}" data-label="${o.label}">${o.label}</option>`).join('')}
        </select>
        <label class="field-label">Starting Bid ($)</label>
        <input class="text-input mono" id="auc-start-bid" type="number" min="100" value="${options[0].basePrice}" />
        <label class="field-label">Duration</label>
        <select class="text-input" id="auc-dur">
          <option value="5">5 minutes</option>
          <option value="15" selected>15 minutes</option>
          <option value="30">30 minutes</option>
        </select>
        <button class="btn btn-primary btn-full" id="btn-confirm-list-auc" style="margin-top:12px" type="button">Start Auction</button>
      `
    }
    <button class="btn btn-soft btn-full" id="btn-back-deals" style="margin-top:8px" type="button">Back</button>
  `);
  $('#btn-back-deals').onclick = openDealsHubModal;
  const sel = $('#auc-item-sel');
  if (sel) {
    sel.onchange = () => {
      const opt = sel.options[sel.selectedIndex];
      $('#auc-start-bid').value = opt.dataset.price || 1000;
    };
    $('#btn-confirm-list-auc').onclick = () => {
      const opt = sel.options[sel.selectedIndex];
      const [itemType, itemId] = opt.value.split(':');
      const startBid = Math.max(100, Number($('#auc-start-bid').value) || 100);
      const mins = Number($('#auc-dur').value) || 15;
      if (itemType === 'collectible') state.player.collectibles = state.player.collectibles.filter(x => x !== itemId);
      if (itemType === 're') state.player.realEstate = state.player.realEstate.filter(x => x !== itemId);
      if (itemType === 'island') state.player.islands = state.player.islands.filter(x => x !== itemId);

      const newAuc = {
        id: uid('auc'),
        itemType,
        itemId,
        itemName: opt.dataset.label,
        sellerId: state.player.id,
        sellerName: state.player.name,
        currentBid: startBid,
        highestBidderId: null,
        highestBidderName: 'No bids yet',
        endsAt: Date.now() + mins * 60000
      };
      state.auctions = [newAuc, ...(state.auctions || [])];
      addFeed(`🔨 ${state.player.name} listed ${newAuc.itemName} starting at ${fmtCompact(startBid)}!`, true);
      saveLocalState(state);
      if (state.room.online) pushAuctionsToOnline(state).catch(() => {});
      toast('Auction listed!', 'success');
      openDealsHubModal();
    };
  }
}

function openDealsHubModal() {
  const auctions = (state.auctions || []).filter(a => a.endsAt > Date.now());
  const offers = getPendingOffers();
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <h3 class="modal-title" style="margin:0">🔄 Deals & Auctions</h3>
      <button class="btn btn-primary btn-sm" id="btn-list-my-auc" type="button">+ List Item</button>
    </div>
    <p class="modal-sub">Incoming offers, timed auctions & live room feed.</p>

    ${offers.length > 0 ? `
      <div style="font-weight:800;font-size:13px;margin-bottom:6px">📩 Incoming Offers</div>
      ${offers.map(o => `
        <div class="info-box" style="background:var(--blue-soft)">
          <div style="font-size:13px;margin-bottom:6px"><strong>${escapeHtml(o.fromName)}</strong> offered <strong class="mono">${fmtCompact(o.amount)}</strong> for <strong>${escapeHtml(o.itemName)}</strong></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <button class="btn btn-success btn-sm" data-acc-offer="${o.id}" type="button">Accept</button>
            <button class="btn btn-danger btn-sm" data-dec-offer="${o.id}" type="button">Decline</button>
          </div>
        </div>
      `).join('')}
      <div class="divider"></div>
    ` : ''}

    ${auctions.map(a => {
      const mins = Math.max(1, Math.ceil((a.endsAt - Date.now()) / 60000));
      const nextBid = Math.round(a.currentBid * 1.1);
      const isMine = a.sellerId === state.player.id;
      return `
        <div class="info-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong>${escapeHtml(a.itemName)}</strong>
            <span class="pill-badge blue">${mins}m left</span>
          </div>
          <div class="info-row"><span>Seller</span><span>${escapeHtml(a.sellerName)}</span></div>
          <div class="info-row"><span>Top Bid</span><strong class="mono">${fmtCompact(a.currentBid)}</strong></div>
          <div class="info-row"><span>Leader</span><span>${escapeHtml(a.highestBidderName)}</span></div>
          <button class="btn btn-primary btn-sm btn-full" style="margin-top:8px" data-bid="${a.id}" ${(isMine || state.player.cash < nextBid) ? 'disabled' : ''} type="button">
            ${isMine ? 'Your Listing' : `Bid ${fmtCompact(nextBid)}`}
          </button>
        </div>
      `;
    }).join('') || '<div class="empty-state">No live auctions right now. Tap <strong>+ List Item</strong> to start one!</div>'}

    <div class="divider"></div>
    <div style="font-weight:800;margin-bottom:8px;">📰 Room Feed</div>
    ${(state.feed || []).slice(0, 8).map(f => `<div style="font-size:12px;color:var(--text-muted);padding:4px 0;border-bottom:1px solid #f1f5f9">${escapeHtml(f)}</div>`).join('')}

    <button class="btn btn-soft btn-full" id="close-deals" style="margin-top:14px" type="button">Close</button>
  `);
  $('#close-deals').onclick = closeModal;
  $('#btn-list-my-auc').onclick = openListAuctionModal;
  modalBody.querySelectorAll('[data-acc-offer]').forEach(b => {
    b.onclick = async () => {
      const o = offers.find(x => x.id === b.dataset.accOffer);
      if (o) { await acceptOfferAction(o); openDealsHubModal(); }
    };
  });
  modalBody.querySelectorAll('[data-dec-offer]').forEach(b => {
    b.onclick = async () => {
      const o = offers.find(x => x.id === b.dataset.decOffer);
      if (o) { await declineOfferAction(o); openDealsHubModal(); }
    };
  });
  modalBody.querySelectorAll('[data-bid]').forEach(b => {
    b.onclick = async () => { await placeBidAction(b.dataset.bid); openDealsHubModal(); };
  });
}

function openRoomModal() {
  const fbUrl = getFirebaseUrl();
  const inviteLink = state.room.online ? `${location.origin}${location.pathname}?room=${state.room.code}` : '';
  openModal(`
    <h3 class="modal-title">🌐 Multiplayer Room</h3>
    <p class="modal-sub">Connected to your live online server. Create a room or join with your friend's code!</p>

    <label class="field-label">Your Display Name</label>
    <input class="text-input" id="inp-player-name" value="${escapeHtml(state.player.name)}" maxlength="20" />

    <div style="display:flex;align-items:center;justify-content:space-between;margin:12px 0;">
      <span style="font-size:13px;font-weight:700">Exclusive Real Estate & Islands</span>
      <input type="checkbox" id="chk-excl" ${state.room.exclusiveAssets ? 'checked' : ''} style="width:18px;height:18px" />
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
      <div>
        <label class="field-label" style="margin-top:0">Race Goal</label>
        <select class="text-input" id="sel-goal" style="font-size:13px;padding:9px">
          <option value="0" ${!state.room.goalAmount ? 'selected' : ''}>Endless</option>
          <option value="1000000" ${state.room.goalAmount === 1000000 ? 'selected' : ''}>First to $1M</option>
          <option value="100000000" ${state.room.goalAmount === 100000000 ? 'selected' : ''}>First to $100M</option>
          <option value="1000000000" ${state.room.goalAmount === 1000000000 ? 'selected' : ''}>First to $1B</option>
          <option value="10000000000" ${state.room.goalAmount === 10000000000 ? 'selected' : ''}>First to $10B</option>
        </select>
      </div>
      <div>
        <label class="field-label" style="margin-top:0">Timer</label>
        <select class="text-input" id="sel-timer" style="font-size:13px;padding:9px">
          <option value="0">No limit</option>
          <option value="30">30 minutes</option>
          <option value="120">2 hours</option>
        </select>
      </div>
    </div>

    <button class="btn btn-primary btn-sm btn-full" id="btn-save-profile" type="button">Save Name & Settings</button>

    <div class="divider"></div>
    <div class="btn-row" style="margin-top:8px;margin-bottom:8px">
      <button class="btn btn-success btn-sm" id="btn-create-room" ${fbUrl ? '' : 'disabled'} type="button">Create Online Room</button>
      <button class="btn btn-primary btn-sm" id="btn-join-room-toggle" ${fbUrl ? '' : 'disabled'} type="button">Join Room Code</button>
    </div>

    <div id="join-room-box" class="hidden" style="margin-top:8px">
      <div style="display:flex;gap:8px">
        <input class="text-input" id="inp-join-code" placeholder="EMP-XXXX" value="${inviteRoom || ''}" />
        <button class="btn btn-primary btn-sm" id="btn-confirm-join" type="button">Join</button>
      </div>
    </div>

    ${inviteLink ? `
      <div class="info-box" style="margin-top:10px;background:var(--green-soft)">
        <div style="font-weight:800;font-size:13px">Active Room: ${state.room.code}</div>
        <div style="font-size:11px;word-break:break-all;margin:4px 0 8px">${inviteLink}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button class="btn btn-primary btn-sm" id="btn-copy-link" type="button">Copy Invite Link</button>
          <button class="btn btn-soft btn-sm" id="btn-copy-code" type="button">Copy Code</button>
        </div>
        <button class="btn btn-danger btn-sm btn-full" id="btn-leave-room" style="margin-top:8px" type="button">Leave Room</button>
      </div>
    ` : ''}

    <button class="btn btn-soft btn-full" id="btn-close-room" style="margin-top:10px" type="button">Close</button>
  `);

  $('#btn-close-room').onclick = closeModal;
  $('#btn-save-profile').onclick = () => {
    const nm = $('#inp-player-name').value.trim();
    if (nm) state.player.name = nm;
    state.room.exclusiveAssets = $('#chk-excl').checked;
    state.room.goalAmount = Number($('#sel-goal').value) || 0;
    saveLocalState(state);
    if (state.room.online) pushPlayerToOnline(state).catch(() => {});
    updateTopBar();
    toast('Settings saved!', 'success');
    render();
  };
  const cl = $('#btn-copy-link');
  if (cl) cl.onclick = () => copyText(inviteLink, 'Invite link copied!');
  const cc = $('#btn-copy-code');
  if (cc) cc.onclick = () => copyText(state.room.code, `Copied ${state.room.code}!`);
  const lr = $('#btn-leave-room');
  if (lr) {
    lr.onclick = () => {
      if (state.room.online && state.room.code) {
        removePlayerFromOnline(state.room.code, state.player.id).catch(() => {});
      }
      state.room.online = false;
      state.room.code = 'LOCAL';
      state.room.remotePlayers = {};
      state.room.timerEndsAt = 0;
      state.room.goalAmount = 0;
      state.room.winnerId = null;
      state.room.winnerName = null;
      saveLocalState(state);
      updateTopBar();
      toast('Left room.');
      closeModal();
      render();
    };
  }
  $('#btn-join-room-toggle').onclick = () => $('#join-room-box').classList.toggle('hidden');
  $('#btn-create-room').onclick = async () => {
    try {
      const code = generateRoomCode();
      const goalAmount = Number($('#sel-goal').value) || 0;
      const timerMinutes = Number($('#sel-timer').value) || 0;
      state.room.goalAmount = goalAmount;
      state.room.timerEndsAt = timerMinutes ? Date.now() + timerMinutes * 60000 : 0;
      state.room.winnerId = null;
      state.room.winnerName = null;
      state.room.trophies = {};
      await createOnlineRoom(code, { ...state.room, timerMinutes });
      state.room.code = code;
      state.room.online = true;
      await pushPlayerToOnline(state);
      await pushMarketToOnline(state, true);
      await pushAuctionsToOnline(state);
      saveLocalState(state);
      toast(`Created online room ${code}!`, 'success');
      openRoomModal();
    } catch (e) {
      toast(`Online error: ${e.message}`, 'error');
    }
  };
  $('#btn-confirm-join').onclick = async () => {
    const code = $('#inp-join-code').value.trim().toUpperCase();
    if (!code) return;
    try {
      const data = await fetchRoomOnline(code);
      if (!data) return toast('Room not found', 'error');
      state.room.code = code;
      state.room.online = true;
      state.room.remotePlayers = data.players || {};
      if (data.meta) {
        state.room.goalAmount = data.meta.goalAmount || 0;
        state.room.timerEndsAt = data.meta.timerEndsAt || 0;
        state.room.winnerId = data.meta.winnerId || null;
        state.room.winnerName = data.meta.winnerName || null;
      }
      state.room.trophies = data.trophies || {};
      if (data.market) state.market = { ...state.market, ...data.market, owners: data.market.owners || {} };
      state.chat = data.chat ? Object.values(data.chat).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-40) : [];
      if (data.feed) state.feed = Object.values(data.feed).sort((a, b) => (b.at || 0) - (a.at || 0)).map(x => x.text).slice(0, 20);
      if (Array.isArray(data.auctions)) state.auctions = data.auctions;
      await pushPlayerToOnline(state);
      saveLocalState(state);
      updateTopBar();
      render();
      toast(`Joined room ${code}!`, 'success');
      openRoomModal();
    } catch (e) {
      toast(`Join failed: ${e.message}`, 'error');
    }
  };
}

// ======================== GAME LOOP ========================
setInterval(() => {
  const now = Date.now();
  const dtSec = Math.min(10, Math.max(0.5, (now - (state.player.lastTick || now)) / 1000));
  state.player.lastTick = now;

  // Business passive income
  let bizHr = 0;
  for (const b of state.player.businesses) {
    const inc = getBizIncomePerHour(b);
    const delta = (inc / 3600) * dtSec;
    b.earned = (b.earned || 0) + delta;
    if (b.id === 'bank') b.vault = (b.vault || 0) + delta * 1.4;
    bizHr += inc;
  }
  const bizGain = (bizHr / 3600) * dtSec;
  state.player.cash += bizGain;
  state.player.stats.earnedBusiness += bizGain;

  // Friend bank deposit interest & loan interest accrual
  for (const dep of state.player.bankDeposits || []) {
    const gain = dep.amount * ((dep.rate || 6.3) / 100) * (dtSec / 3600);
    dep.amount += gain;
  }
  for (const loan of state.player.bankLoans || []) {
    if (!loan.principal) loan.principal = loan.amount;
    const cost = loan.amount * ((loan.rate || 9.6) / 100) * (dtSec / 3600);
    loan.amount += cost;
  }

  // Rent & dividends
  const t = getTotals(state.player, state.market);
  const rentGain = (t.rentHr / 3600) * dtSec;
  const divGain = (t.dividendHr / 3600) * dtSec;
  state.player.cash += rentGain + divGain;
  state.player.stats.earnedRent += rentGain;
  state.player.stats.earnedDividends += divGain;

  // Live UI updates on earnings screen without full re-render
  if (ui.tab === 'earnings' && !ui.subView) {
    const bal = $('#live-balance');
    if (bal) bal.textContent = fmtMoney(state.player.cash);
    const hr = $('#live-hr-income');
    if (hr) hr.textContent = `+ ${fmtCompact(t.totalIncomeHr)} / hr passive`;
  }
}, 1000);

// Market + Bots tick every 4 seconds
setInterval(() => {
  // Random market event
  if (!state.market.activeEvent && Math.random() < 0.06) {
    const ev = MARKET_EVENTS[Math.floor(Math.random() * MARKET_EVENTS.length)];
    state.market.activeEvent = { ...ev, expiresAt: Date.now() + 25000 };
    addFeed(ev.label);
    toast(ev.label);
  }
  tickMarket(state.market, state.market.activeEvent);
  updateTopBar();
  saveLocalState(state);

  // Soft refresh charts on detail views
  if (ui.subView === 'stockDetail') {
    const m = state.market.stocks[ui.selectedId];
    if (m) drawLineChart($('#stock-chart'), m.history, m.price >= m.prevPrice ? '#16a34a' : '#2979ff');
  } else if (ui.subView === 'cryptoDetail') {
    const m = state.market.cryptos[ui.selectedId];
    if (m) drawLineChart($('#crypto-chart'), m.history, m.price >= m.prevPrice ? '#16a34a' : '#e53935');
  }
}, 4000);

// Online sync loop every 5 seconds when connected
setInterval(async () => {
  settleExpiredAuctions();
  checkTrophiesAndRace();
  if (!state.room.online || !getFirebaseUrl()) return;
  try {
    await pushPlayerToOnline(state);
    const remote = await fetchRoomOnline(state.room.code);
    if (remote?.players) state.room.remotePlayers = remote.players;
    if (remote?.meta) {
      state.room.goalAmount = remote.meta.goalAmount || 0;
      state.room.timerEndsAt = remote.meta.timerEndsAt || 0;
      if (remote.meta.winnerName && !state.room.winnerName) {
        state.room.winnerId = remote.meta.winnerId;
        state.room.winnerName = remote.meta.winnerName;
        toast(`🏆 ${remote.meta.winnerName} won the race!`, 'success');
      }
    }
    if (remote?.trophies) state.room.trophies = remote.trophies;
    if (remote?.feed) {
      const items = Object.values(remote.feed).sort((a, b) => (b.at || 0) - (a.at || 0)).map(x => x.text);
      if (items.length) state.feed = items.slice(0, 20);
    }
    if (remote?.chat) {
      const msgs = Object.values(remote.chat).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-40);
      if (msgs.length) state.chat = msgs;
    }
    if (remote?.market && remote.market.updatedAt > (state.market.updatedAt || 0)) {
      state.market = { ...state.market, ...remote.market, owners: remote.market.owners || state.market.owners || {} };
    }
    if (Array.isArray(remote?.auctions)) state.auctions = remote.auctions;
    await processOnlineInbox();
    updateTopBar();
  } catch {
    // stay quiet on transient network drops
  }
}, 5000);

// Auto-reconnect on boot if previously in an online room
if (state.room.online && state.room.code && state.room.code !== 'LOCAL' && getFirebaseUrl()) {
  fetchRoomOnline(state.room.code).then(remote => {
    if (remote) {
      state.room.remotePlayers = remote.players || {};
      if (remote.market) state.market = { ...state.market, ...remote.market, owners: remote.market.owners || {} };
      if (remote.trophies) state.room.trophies = remote.trophies;
      if (Array.isArray(remote.auctions)) state.auctions = remote.auctions;
      pushPlayerToOnline(state).catch(() => {});
      processOnlineInbox();
      updateTopBar();
    }
  }).catch(() => {});
}

// ======================== IN-GAME UPDATE CHECKER ========================
let updatePromptedFor = null;
async function checkForUpdates(manual = false) {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Check failed');
    const data = await res.json();
    if (data?.version && String(data.version) !== APP_VERSION) {
      if (!manual && updatePromptedFor === data.version) return;
      updatePromptedFor = data.version;
      openModal(`
        <h3 class="modal-title">🚀 Update Available (v${data.version})</h3>
        <p class="modal-sub">A new version of Business Empire is ready! Your progress & login stay safe.</p>
        ${data.notes ? `<div class="info-box">${data.notes}</div>` : ''}
        <div class="btn-row" style="margin-bottom:0">
          <button class="btn btn-primary" id="btn-apply-update" type="button">Update Now</button>
          <button class="btn btn-soft" id="btn-later-update" type="button">Later</button>
        </div>
      `);
      $('#btn-later-update').onclick = closeModal;
      $('#btn-apply-update').onclick = () => {
        saveLocalState(state);
        const url = `${window.location.pathname}?v=${encodeURIComponent(data.version)}&t=${Date.now()}${window.location.hash || ''}`;
        window.location.replace(url);
      };
    } else if (manual) {
      toast(`You are on the latest version (v${APP_VERSION})!`, 'success');
    }
  } catch {
    if (manual) toast('Could not check for updates right now.', 'error');
  }
}

setTimeout(() => checkForUpdates(false), 2500);
setInterval(() => checkForUpdates(false), 180000);

// Auto-save to Firebase Cloud every 15 seconds if signed in
setInterval(() => {
  const s = getAuthSession();
  if (!s) return;
  saveCloudProgress(s, state.player).catch(() => {});
}, 15000);

// ======================== BOOT ========================
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => setTab(btn.dataset.tab));
});
$('#btn-room-modal').onclick = () => { ui.mpSub = 'room'; setTab('multiplayer'); };
const itemsTopBtn = $('#btn-items-top');
if (itemsTopBtn) itemsTopBtn.onclick = () => setTab('items');

async function completeGoogleSession(s) {
  if (!s) return;
  if (s.redirectToApkUrl) {
    openModal(`
      <h3 class="modal-title">✅ Signed In!</h3>
      <p class="modal-sub">Tap below to return to the <strong>Business Empire</strong> app and finish signing in.</p>
      <a class="btn btn-primary btn-full" href="${s.redirectToApkUrl}" style="text-decoration:none">Open Business Empire App</a>
    `);
    window.location.href = s.redirectToApkUrl;
    return;
  }
  state.player.name = s.displayName || state.player.name;
  const cloud = await loadCloudProgress(s).catch(() => null);
  if (cloud?.player) {
    state.player = normalizePlayer(cloud.player, s.displayName || state.player.name);
    toast(`Welcome back, ${s.displayName}! Cloud save loaded.`, 'success');
  } else {
    await saveCloudProgress(s, state.player).catch(() => {});
    toast(`Signed in as ${s.displayName}!`, 'success');
  }
  saveLocalState(state);
  closeModal();
  render();
}

function checkNativePendingToken() {
  const tok = consumeNativeGoogleToken();
  if (tok && typeof window.__onNativeGoogleToken === 'function') {
    window.__onNativeGoogleToken(tok);
    return true;
  }
  return false;
}

// Native APK bridge: receives Google id_token directly from MainActivity.java
window.__onNativeGoogleToken = async token => {
  if (!token) return;
  toast('Completing Google sign-in...');
  try {
    const s = await exchangeGoogleIdToken(token);
    await completeGoogleSession(s);
  } catch (err) {
    toast(`Google sign-in failed: ${err.message}`, 'error');
  }
};

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkNativePendingToken();
    updateTopBar();
  }
});

window.addEventListener('hashchange', () => {
  if (window.location.hash.includes('id_token=')) {
    handleGoogleRedirectCallback().then(completeGoogleSession).catch(err => {
      toast(`Google sign-in failed: ${err.message}`, 'error');
    });
  }
});

render();
const gotNativeToken = checkNativePendingToken();
if (!gotNativeToken) {
  handleGoogleRedirectCallback().then(completeGoogleSession).catch(err => {
    toast(`Google sign-in failed: ${err.message}`, 'error');
  });
}
if (inviteRoom) {
  openRoomModal();
} else if (!gotNativeToken && !getAuthSession() && !window.location.hash.includes('id_token=') && !localStorage.getItem('business_empire_seen_welcome')) {
  localStorage.setItem('business_empire_seen_welcome', '1');
  openAccountModal();
}
