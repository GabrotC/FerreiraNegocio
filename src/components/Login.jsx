import { useState } from 'react';
import { Store, Lock, User, AlertCircle, Eye, EyeOff, Sun, Moon } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function Login({ tema, onToggleTema }) {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const traducirError = (msg) => {
    const m = (msg || '').toLowerCase();
    if (m.includes('banned')) {
      return 'Este usuario fue desactivado por el administrador.';
    }
    if (m.includes('invalid login credentials')) {
      return 'Usuario o contraseña incorrectos.';
    }
    if (m.includes('failed to fetch')) {
      return 'Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.';
    }
    return `Error al entrar: ${msg}`;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const limpio = usuario.trim().toLowerCase();
    if (!limpio) return;

    const identificador = limpio.includes('@') ? limpio : `${limpio}@ferreira.local`;

    setError('');
    setCargando(true);

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: identificador,
        password,
      });

      if (authError) {
        setError(traducirError(authError.message));
      }
    } catch (err) {
      setError(traducirError(err?.message || 'Error inesperado de red'));
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4 transition-colors relative">
      <button
        type="button"
        onClick={onToggleTema}
        className="fixed top-4 right-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
      >
        {tema === 'dark' ? (
          <>
            <Sun className="w-4 h-4 text-amber-400" />
            Modo Claro
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-indigo-600" />
            Modo Oscuro
          </>
        )}
      </button>

      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center mx-auto">
            <Store className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Ferreira Negocio</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ingresa con tu usuario y contraseña
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3.5 py-3 rounded-xl text-xs leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Usuario
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                placeholder="Ej: administrador"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type={verClave ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setVerClave(!verClave)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                {verClave ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={cargando}
            className="w-full py-2.5 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 disabled:bg-indigo-400 transition cursor-pointer"
          >
            {cargando ? 'Verificando...' : 'Entrar al Sistema'}
          </button>
        </form>
      </div>
    </div>
  );
}