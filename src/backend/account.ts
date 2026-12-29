import type { Session } from '@supabase/supabase-js';
import { fetchOrgId, getSupabase, isBackendConfigured, supabaseStore } from './supabase';
import { createSyncEngine, SyncStatus } from './sync';

export interface AccountState {
  configured: boolean;
  ready: boolean;
  email: string | null;
  status: SyncStatus;
  detail: string | null;
  lastSyncAt: string | null;
}

let state: AccountState = { configured: isBackendConfigured, ready: !isBackendConfigured, email: null, status: 'idle', detail: null, lastSyncAt: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AccountState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const subscribeAccount = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getAccountState = () => state;

let engine: ReturnType<typeof createSyncEngine> | null = null;
/** La app se vuelve a leer del navegador cuando llegan cambios de otro dispositivo. */
let onRemoteApplied: () => void = () => {};

async function startFor(session: Session) {
  engine?.stop();
  const sb = await getSupabase();
  const orgId = await fetchOrgId(sb);
  engine = createSyncEngine(supabaseStore(sb, orgId, session.user.id), orgId, {
    onStatus: (status, detail) => set({ status, detail: detail ?? null, lastSyncAt: engine?.lastSyncAt() ?? state.lastSyncAt }),
    onRemoteApplied: () => onRemoteApplied(),
  });
  set({ email: session.user.email ?? null });
  await engine.start();
}

/** Se llama una vez al abrir la app. Sin servidor configurado no hace nada. */
export async function initAccount(onApplied: () => void) {
  onRemoteApplied = onApplied;
  if (!isBackendConfigured) return;
  try {
    const sb = await getSupabase();
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        engine?.stop();
        engine = null;
        set({ email: null, status: 'idle', detail: null });
      }
      // La primera sesión se atiende abajo; aquí solo los inicios de sesión posteriores.
      if (event === 'SIGNED_IN' && session && !engine) void startFor(session).catch((e) => set({ status: 'error', detail: String(e?.message ?? e) }));
    });
    const { data } = await sb.auth.getSession();
    if (data.session && !engine) await startFor(data.session);
  } catch (e: any) {
    set({ status: 'error', detail: String(e?.message ?? e) });
  } finally {
    set({ ready: true });
  }
}

const friendly = (message: string) =>
  /invalid login/i.test(message) ? 'Correo o contraseña incorrectos.'
  : /already registered|already been registered/i.test(message) ? 'Ese correo ya tiene cuenta: inicia sesión.'
  : /password/i.test(message) && /6|short|weak/i.test(message) ? 'La contraseña debe tener al menos 6 caracteres.'
  : /email not confirmed/i.test(message) ? 'Confirma tu correo (te enviamos un enlace) y vuelve a entrar.'
  : message;

export async function signIn(email: string, password: string): Promise<string | null> {
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  return error ? friendly(error.message) : null;
}

export async function signUp(email: string, password: string): Promise<string | null> {
  const sb = await getSupabase();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) return friendly(error.message);
  if (!data.session) return 'Cuenta creada. Confirma tu correo con el enlace que te enviamos y luego inicia sesión.';
  return null;
}

export async function signOut() {
  const sb = await getSupabase();
  await sb.auth.signOut();
}

export const syncNow = () => engine?.syncNow() ?? Promise.resolve();
