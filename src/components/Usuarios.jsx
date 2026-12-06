import { useState } from 'react';
import {
  UserPlus, KeyRound, ShieldCheck, User, CheckCircle2, AlertCircle, Eye, EyeOff, Ban, RotateCw,
} from 'lucide-react';

export default function Usuarios({
  usuarios,
  perfilActual,
  onCrearUsuario,
  onCambiarClave,
  onToggleActivo,
}) {
  const [form, setForm] = useState({
    nombre: '',
    usuario: '',
    password: '',
    rol: 'vendedor',
  });
  const [verClave, setVerClave] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const [editClaveId, setEditClaveId] = useState(null);
  const [nuevaClave, setNuevaClave] = useState('');

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const handleCrear = async (e) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);

    const res = await onCrearUsuario({
      nombre: form.nombre.trim(),
      usuario: form.usuario.trim().toLowerCase(),
      password: form.password,
      rol: form.rol,
    });

    if (res.ok) {
      mostrarAviso('ok', `Usuario "${form.usuario.trim().toLowerCase()}" creado correctamente.`);
      setForm({ nombre: '', usuario: '', password: '', rol: 'vendedor' });
    } else {
      mostrarAviso('error', res.error || 'No se pudo crear el usuario');
    }
    setGuardando(false);
  };

  const handleGuardarClave = async (userId) => {
    if (nuevaClave.length < 6) {
      mostrarAviso('error', 'La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setGuardando(true);
    const res = await onCambiarClave(userId, nuevaClave);
    if (res.ok) {
      mostrarAviso('ok', 'Contraseña actualizada.');
      setEditClaveId(null);
      setNuevaClave('');
    } else {
      mostrarAviso('error', res.error || 'Error al cambiar contraseña');
    }
    setGuardando(false);
  };

  const handleToggle = async (u) => {
    const accion = u.activo !== false ? 'desactivar' : 'reactivar';
    if (!confirm(`¿Seguro que deseas ${accion} el acceso de "${u.usuario}"?`)) return;
    const res = await onToggleActivo(u.id, u.activo === false);
    if (res.ok) {
      mostrarAviso('ok', `Usuario ${u.activo !== false ? 'desactivado' : 'reactivado'}.`);
    } else {
      mostrarAviso('error', res.error || 'No se pudo cambiar el estado');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Usuarios y Contraseñas</h2>
        <p className="text-sm text-slate-500">
          Crea cuentas para tus vendedores y administra sus accesos directamente desde el sistema
        </p>
      </div>

      {aviso.texto && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {aviso.tipo === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          {aviso.texto}
        </div>
      )}

      <form
        onSubmit={handleCrear}
        className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-800 font-semibold">
          <UserPlus className="w-5 h-5 text-indigo-600" />
          <h3>Registrar Nuevo Usuario</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nombre completo
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Carlos Pérez"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Usuario (para iniciar sesión)
            </label>
            <input
              type="text"
              required
              autoCapitalize="none"
              placeholder="Ej: carlos"
              value={form.usuario}
              onChange={(e) =>
                setForm({
                  ...form,
                  usuario: e.target.value.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase(),
                })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Contraseña (mín. 6)
            </label>
            <div className="relative">
              <input
                type={verClave ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Clave del vendedor"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setVerClave(!verClave)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {verClave ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Rol</label>
            <select
              value={form.rol}
              onChange={(e) => setForm({ ...form, rol: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="vendedor">Vendedor</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={guardando}
              className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {guardando ? 'Creando...' : 'Crear Usuario'}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-800">
            Cuentas Registradas ({usuarios.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Nombre</th>
                <th className="px-5 py-3">Usuario</th>
                <th className="px-5 py-3">Rol</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {usuarios.map((u) => {
                const esMiCuenta = u.id === perfilActual.id;
                const editandoClave = editClaveId === u.id;

                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-800">{u.nombre}</td>
                    <td className="px-5 py-3 font-mono text-xs text-indigo-700 font-semibold">
                      @{u.usuario || u.email}
                    </td>
                    <td className="px-5 py-3">
                      {u.rol === 'admin' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold bg-indigo-100 text-indigo-700 rounded-full">
                          <ShieldCheck className="w-3.5 h-3.5" /> Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold bg-slate-100 text-slate-700 rounded-full">
                          <User className="w-3.5 h-3.5" /> Vendedor
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {u.activo !== false ? (
                        <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-700 rounded-full">
                          Activo
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 text-xs font-semibold bg-red-100 text-red-700 rounded-full">
                          Desactivado
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {editandoClave ? (
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Nueva clave (mín 6)"
                            value={nuevaClave}
                            onChange={(e) => setNuevaClave(e.target.value)}
                            className="px-2.5 py-1 border border-indigo-300 rounded-lg text-xs w-40"
                          />
                          <button
                            onClick={() => handleGuardarClave(u.id)}
                            disabled={guardando}
                            className="px-2.5 py-1 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer"
                          >
                            Guardar
                          </button>
                          <button
                            onClick={() => {
                              setEditClaveId(null);
                              setNuevaClave('');
                            }}
                            className="px-2.5 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg hover:bg-slate-200 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditClaveId(u.id);
                              setNuevaClave('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Cambiar clave
                          </button>

                          {!esMiCuenta && (
                            <button
                              onClick={() => handleToggle(u)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                u.activo !== false
                                  ? 'bg-red-50 text-red-700 hover:bg-red-100'
                                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {u.activo !== false ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" /> Desactivar
                                </>
                              ) : (
                                <>
                                  <RotateCw className="w-3.5 h-3.5" /> Activar
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}