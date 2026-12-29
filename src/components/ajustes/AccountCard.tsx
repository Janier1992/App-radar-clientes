import React, { useState, useSyncExternalStore } from 'react';
import { Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react';
import { getAccountState, signIn, signOut, signUp, subscribeAccount, syncNow } from '../../backend/account';

/** Cuenta y sincronización entre dispositivos. Solo aparece cuando el servidor está configurado. */
export const AccountCard: React.FC = () => {
  const acc = useSyncExternalStore(subscribeAccount, getAccountState);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!acc.configured) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const err = mode === 'in' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
      setMessage(err);
      if (!err) setPassword('');
    } catch (ex: any) {
      setMessage(ex?.message ?? 'No se pudo conectar con el servidor.');
    } finally {
      setBusy(false);
    }
  };

  const statusText =
    acc.status === 'syncing' ? 'Sincronizando…'
    : acc.status === 'error' ? `No se pudo sincronizar: ${acc.detail ?? 'error desconocido'}. Tus datos siguen guardados en este dispositivo.`
    : acc.lastSyncAt ? `Sincronizado ${new Date(acc.lastSyncAt).toLocaleString('es-CO')}` : 'Conectado';

  return (
    <section className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        {acc.email ? <Cloud className="w-5 h-5 text-emerald-400" /> : <CloudOff className="w-5 h-5 text-slate-400" />}
        <h3 className="text-sm font-bold text-slate-100">Cuenta y sincronización</h3>
      </div>
      {acc.email ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-300">Sesión iniciada como <strong>{acc.email}</strong>. Tus negocios, historial y ajustes se guardan en tu cuenta y aparecen en todos tus dispositivos. Tus claves de Google e IA <strong>no</strong> se suben: se quedan en este dispositivo.</p>
          <p className={`text-xs ${acc.status === 'error' ? 'text-rose-300' : 'text-slate-400'}`}>{statusText}</p>
          <div className="flex gap-2">
            <button onClick={() => void syncNow()} disabled={acc.status === 'syncing'} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-100 disabled:opacity-50">
              <RefreshCw className="w-3.5 h-3.5" /> Sincronizar ahora
            </button>
            <button onClick={() => void signOut()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-100">
              <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-2.5">
          <p className="text-xs text-slate-400">Opcional: crea una cuenta para respaldar tus datos y usarlos en otros dispositivos. Sin cuenta, todo sigue guardado solo en este navegador.</p>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Correo" autoComplete="email" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100" />
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Contraseña (mínimo 6 caracteres)" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100" />
          {message && <p className="text-xs text-amber-300">{message}</p>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? 'Un momento…' : mode === 'in' ? 'Iniciar sesión' : 'Crear cuenta'}
            </button>
            <button type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMessage(null); }} className="text-xs text-slate-400 hover:text-slate-200 underline">
              {mode === 'in' ? 'No tengo cuenta' : 'Ya tengo cuenta'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
