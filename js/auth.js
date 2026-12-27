// Cloud Save & Account Module (Firebase Auth + Realtime Database)
import { DEFAULT_FIREBASE_URL } from './multiplayer.js?v=13';

const AUTH_CFG_KEY = 'business_empire_fb_apikey';
const AUTH_SESSION_KEY = 'business_empire_auth_session';

export const DEFAULT_FIREBASE_API_KEY = 'AIzaSyDMxiJNBeQvc06NYW8_MwLCxaLQqWne2PA';
export const DEFAULT_AUTH_DOMAIN = 'business-empire001.firebaseapp.com';
export const DEFAULT_APP_ID = '1:617748478498:web:6dce8dabe3f906c31a287b';
export const GOOGLE_WEB_CLIENT_ID = '617748478498-gaj03a43qm5jtnvmfhporv821lq496ap.apps.googleusercontent.com';

export function getFirebaseApiKey() {
  try {
    return (localStorage.getItem(AUTH_CFG_KEY) || DEFAULT_FIREBASE_API_KEY || '').trim();
  } catch {
    return DEFAULT_FIREBASE_API_KEY;
  }
}

export function setFirebaseApiKey(key) {
  try {
    const clean = (key || '').trim();
    if (clean) localStorage.setItem(AUTH_CFG_KEY, clean);
    else localStorage.removeItem(AUTH_CFG_KEY);
  } catch {
    // ignore
  }
}

export function getAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session) {
  try {
    if (session) localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // ignore
  }
}

function friendlyAuthError(code) {
  const map = {
    EMAIL_EXISTS: 'An account with this email already exists. Try Sign In.',
    INVALID_EMAIL: 'Please enter a valid email address.',
    WEAK_PASSWORD: 'Password must be at least 6 characters.',
    INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.',
    EMAIL_NOT_FOUND: 'No account found with this email.',
    INVALID_PASSWORD: 'Wrong password.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many attempts. Please wait a minute.',
    OPERATION_NOT_ALLOWED: 'Email/Password sign-in is disabled in Firebase Console.'
  };
  const key = String(code || '').split(' ')[0].replace(':', '');
  return map[key] || String(code || 'Authentication failed');
}

export async function signUpWithEmail(email, password) {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase Web API Key not set yet.');
  if (!email || !password || password.length < 6) throw new Error('Enter a valid email and 6+ char password.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(friendlyAuthError(data?.error?.message));
  const session = {
    uid: data.localId,
    email: data.email,
    displayName: data.displayName || email.split('@')[0],
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    tokenRefreshedAt: Date.now(),
    provider: 'email'
  };
  saveAuthSession(session);
  return session;
}

export async function signInWithEmail(email, password) {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase Web API Key not set yet.');
  if (!email || !password) throw new Error('Enter your email and password.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(friendlyAuthError(data?.error?.message));
  const session = {
    uid: data.localId,
    email: data.email,
    displayName: data.displayName || email.split('@')[0],
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    tokenRefreshedAt: Date.now(),
    provider: 'email'
  };
  saveAuthSession(session);
  return session;
}

let gsiLoadPromise = null;
export function loadGoogleIdentityScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;
  gsiLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Google Sign-In script'));
    document.head.appendChild(s);
  });
  return gsiLoadPromise;
}

export async function exchangeGoogleIdToken(googleIdToken) {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase Web API Key not set yet.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postBody: `id_token=${encodeURIComponent(googleIdToken)}&providerId=google.com`,
      requestUri: window.location.origin,
      returnIdpCredential: true,
      returnSecureToken: true
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Google sign-in failed');
  const session = {
    uid: data.localId,
    email: data.email || '',
    displayName: data.displayName || data.fullName || (data.email ? data.email.split('@')[0] : 'Player'),
    photoURL: data.photoUrl || '',
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    tokenRefreshedAt: Date.now(),
    provider: 'google'
  };
  saveAuthSession(session);
  return session;
}

export function isInsideApk() {
  try {
    return Boolean(window.Capacitor?.isNativePlatform?.() || window.AndroidAuth?.consumePendingToken);
  } catch {
    return false;
  }
}

export function consumeNativeGoogleToken() {
  try {
    if (typeof window.AndroidAuth?.consumePendingToken === 'function') {
      const tok = window.AndroidAuth.consumePendingToken();
      return tok && tok.length > 20 ? tok : null;
    }
  } catch {
    // ignore
  }
  return null;
}

export function startGoogleRedirectLogin() {
  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const stateVal = isInsideApk() ? 'apk' : 'web';
  const params = new URLSearchParams({
    client_id: GOOGLE_WEB_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state: stateVal,
    prompt: 'select_account'
  });
  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function handleGoogleRedirectCallback() {
  const hash = window.location.hash || '';
  if (!hash.includes('id_token=')) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const idToken = params.get('id_token');
  const stateVal = params.get('state');
  // Clean token from URL bar immediately
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  if (!idToken) return null;

  // If login started from the Android APK, bounce straight back into the app
  if (stateVal === 'apk' && !isInsideApk()) {
    const intentUrl = `intent://auth?id_token=${encodeURIComponent(idToken)}#Intent;scheme=businessempire;package=com.quantumking.empireonline;end`;
    return { redirectToApkUrl: intentUrl };
  }

  return exchangeGoogleIdToken(idToken);
}

export async function renderGoogleSignInButton(containerEl, onSuccess, onError) {
  try {
    await loadGoogleIdentityScript();
    if (!window.google?.accounts?.id) throw new Error('Google Identity unavailable');
    window.google.accounts.id.initialize({
      client_id: GOOGLE_WEB_CLIENT_ID,
      callback: async resp => {
        try {
          if (!resp?.credential) throw new Error('No credential returned');
          const session = await exchangeGoogleIdToken(resp.credential);
          onSuccess(session);
        } catch (err) {
          onError(err);
        }
      }
    });
    containerEl.innerHTML = '';
    window.google.accounts.id.renderButton(containerEl, {
      theme: 'outline',
      size: 'large',
      width: Math.min(340, containerEl.clientWidth || 300),
      text: 'signin_with',
      shape: 'pill'
    });
  } catch (err) {
    onError(err);
  }
}

export function signOutAccount() {
  saveAuthSession(null);
}

export async function ensureFreshToken(session) {
  if (!session?.refreshToken) return session;
  // Refresh if token is older than 50 minutes (Firebase tokens expire at 60m)
  const ageMs = Date.now() - (session.tokenRefreshedAt || 0);
  if (session.idToken && ageMs < 50 * 60 * 1000) return session;
  const apiKey = getFirebaseApiKey();
  if (!apiKey) return session;
  try {
    const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`
    });
    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        return { ...session, tokenExpired: true };
      }
      return session;
    }
    const data = await res.json();
    const updated = {
      ...session,
      idToken: data.id_token,
      refreshToken: data.refresh_token || session.refreshToken,
      tokenRefreshedAt: Date.now()
    };
    saveAuthSession(updated);
    return updated;
  } catch {
    return session;
  }
}

export async function saveCloudProgress(session, playerState) {
  if (!session?.uid) throw new Error('Not signed in');
  const fresh = await ensureFreshToken(session);
  const authParam = fresh.idToken ? `?auth=${encodeURIComponent(fresh.idToken)}` : '';
  const url = `${DEFAULT_FIREBASE_URL}/users/${fresh.uid}/save.json${authParam}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      player: playerState,
      updatedAt: Date.now()
    })
  });
  if (!res.ok) throw new Error(`Cloud save failed (${res.status})`);
  return true;
}

export async function loadCloudProgress(session) {
  if (!session?.uid) throw new Error('Not signed in');
  const fresh = await ensureFreshToken(session);
  const authParam = fresh.idToken ? `?auth=${encodeURIComponent(fresh.idToken)}` : '';
  const url = `${DEFAULT_FIREBASE_URL}/users/${fresh.uid}/save.json${authParam}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) throw new Error(`Cloud load failed (${res.status})`);
  return res.json();
}
