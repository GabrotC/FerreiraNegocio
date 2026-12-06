import { useState } from 'react';
import { Store, Lock, Mail, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { supabase, errorConfiguracion } from '../lib/supabase';

export default function Login() {
  const [email, setEmail] = useState('gabrotc@gmail.com');
  const [password, setPassword] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const traducirError = (msg) => {
    const m = (msg || '').toLowerCase();
    if (m.includes('invalid api key')) {
      return `Clave API inválida en src/lib/supabase.js (${msg}). Copia la Publishable key completa con el botón de copiar o prueba con la legacy anon key.`;
    }
    if (m.includes('email not confirmed')) {
      return `Correo no confirmado (${msg}). Ejecuta el SQL del Paso 1 en Supabase.`;
    }
    if (m.includes('invalid login credentials')) {
      return `Credenciales inválidas (${msg}). Revisa el correo y usa la contraseña: Admin1234 (después de correr el SQL del Paso 1).`;
    }
    if (m.includes('failed to fetch')) {
      return `No se pudo conectar con Supabase (${msg}). Revisa tu internet, VPN o la URL en src/lib/supabase.js.`;
    }
    return `Error de Supabase: ${msg}`;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (errorConfiguracion) {
      setError(errorConfiguracion);
      return;
    }

    setError('');
    setCargando(true);

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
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
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center mx-auto">
            <Store className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Ferreira Negocio</h1>
          <p className="text-sm text-slate-500">Inicia sesión para acceder al sistema</p>
        </div>

        {(errorConfiguracion || error) && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 px-3.5 py-3 rounded-xl text-xs leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorConfiguracion || error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                placeholder="usuario@ferreira.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type={verClave ? 'text' : 'password'}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setVerClave(!verClave)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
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