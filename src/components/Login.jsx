import { useState } from 'react';
import {
  Zap, Lock, User, AlertCircle, Eye, EyeOff, Sun, Moon, ShieldCheck, ArrowRight, Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function Login({ tema, onToggleTema }) {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const traducirError = (msg) => {
    const m = (msg || '').toLowerCase();
    if (m.includes('banned')) return 'Este usuario fue desactivado por el administrador.';
    if (m.includes('invalid login credentials')) return 'Usuario o contraseña incorrectos.';
    if (m.includes('failed to fetch')) return 'Sin conexión con el servidor. Revisa tu internet.';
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
      if (authError) setError(traducirError(authError.message));
    } catch (err) {
      setError(traducirError(err?.message || 'Error inesperado de red'));
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4 transition-colors relative overflow-hidden">
      {/* Fondos decorativos sutiles */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-indigo-500/15 dark:bg-indigo-600/15 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-amber-500/15 dark:bg-amber-500/10 blur-3xl" />
      </div>

      <button
        type="button"
        onClick={onToggleTema}
        className="fixed top-4 right-4 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 shadow-sm hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer"
      >
        {tema === 'dark' ? (
          <>
            <Sun className="w-4 h-4 text-amber-400" /> Modo Claro
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-indigo-600" /> Modo Oscuro
          </>
        )}
      </button>

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-fade-in">
        {/* Panel izquierdo: Identidad visual La Chispa Speed 7 */}
        <div className="md:col-span-2 bg-slate-950 text-white p-8 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/30 via-slate-950 to-amber-500/20 pointer-events-none" />
          <div className="relative z-10 space-y-5">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-11 h-11 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-500/25">
                <Zap className="w-6 h-6 text-slate-950 fill-slate-950" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Sistema Administrativo
                </p>
                <h1 className="text-lg font-extrabold tracking-tight leading-none">
                  La Chispa Speed 7
                </h1>
              </div>
            </div>

            <div className="space-y-2 pt-4">
              <h2 className="text-2xl font-extrabold leading-tight">
                Control total de repuestos, ventas y cobranzas.
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Gestiona inventario con fotos y compatibilidad, tasas BCV/Binance, cuentas por
                cobrar, presupuestos, rutas y proveedores en tiempo real.
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-8 space-y-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sincronización en vivo entre oficinas y vendedores</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Acceso protegido por roles y políticas RLS</span>
            </div>
          </div>
        </div>

        {/* Panel derecho: Formulario de inicio de sesión */}
        <div className="md:col-span-3 p-8 sm:p-10 flex flex-col justify-center space-y-6">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
              Iniciar Sesión
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Ingresa tus credenciales para acceder a tu panel
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-xs leading-relaxed font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Usuario
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  autoFocus
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  placeholder="Ej: administrador"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={verClave ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-11 py-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition"
                />
                <button
                  type="button"
                  onClick={() => setVerClave(!verClave)}
                  className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {verClave ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={cargando}
              className="w-full py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 disabled:from-indigo-400 disabled:to-indigo-400 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/25 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{cargando ? 'Verificando acceso...' : 'Entrar al Sistema'}</span>
              {!cargando && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}