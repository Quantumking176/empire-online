// Cloud Save & Account Module (Firebase Auth + Realtime Database)
import { DEFAULT_FIREBASE_URL } from './multiplayer.js?v=8';

const AUTH_CFG_KEY = 'business_empire_fb_apikey';
const AUTH_SESSION_KEY = 'business_empire_auth_session';

// Paste your Firebase Web API Key here (from Firebase Console → Project Settings → General)
// once enabled, everyone gets login automatically without pasting anything.
export const DEFAULT_FIREBASE_API_KEY = 'AIzaSyDMxiJNBeQvc06NYW8_MwLCxaLQqWne2PA';
export const DEFAULT_AUTH_DOMAIN = 'business-empire001.firebaseapp.com';
export const DEFAULT_APP_ID = '1:617748478498:web:6dce8dabe3f906c31a287b';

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

export async function signUpWithEmail(email, password) {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase Web API Key not set yet.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Sign up failed');
  const session = {
    uid: data.localId,
    email: data.email,
    displayName: data.displayName || email.split('@')[0],
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    provider: 'email'
  };
  saveAuthSession(session);
  return session;
}

export async function signInWithEmail(email, password) {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase Web API Key not set yet.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Sign in failed');
  const session = {
    uid: data.localId,
    email: data.email,
    displayName: data.displayName || email.split('@')[0],
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    provider: 'email'
  };
  saveAuthSession(session);
  return session;
}

export async function signInWithGoogle() {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase Web API Key not set yet.');
  const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup }] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js')
  ]);
  const app = getApps().length
    ? getApps()[0]
    : initializeApp({
        apiKey,
        authDomain: DEFAULT_AUTH_DOMAIN,
        databaseURL: DEFAULT_FIREBASE_URL,
        projectId: 'business-empire001',
        appId: DEFAULT_APP_ID
      });
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  const user = result.user;
  const idToken = await user.getIdToken();
  const session = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Player'),
    photoURL: user.photoURL || '',
    idToken,
    provider: 'google'
  };
  saveAuthSession(session);
  return session;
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
    if (!res.ok) return session;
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
