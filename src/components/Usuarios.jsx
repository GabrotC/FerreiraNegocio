import { useState } from 'react';
import {
  UserPlus, KeyRound, ShieldCheck, User, CheckCircle2, AlertCircle, Eye, EyeOff, Ban, RotateCw, Hash,
} from 'lucide-react';

export default function Usuarios({
  usuarios,
  perfilActual,
  onCrearUsuario,
  onCambiarClave,
  onToggleActivo,
  onActualizarCodigoVendedor,
}) {
  const [form, setForm] = useState({
    codigo_interno: '',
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
  const [editCodId, setEditCodId] = useState(null);
  const [nuevoCod, setNuevoCod] = useState('');

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const handleCrear = async (e) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);

    const res = await onCrearUsuario({
      codigo_interno: form.codigo_interno.trim().toUpperCase(),
      nombre: form.nombre.trim(),
      usuario: form.usuario.trim().toLowerCase(),
      password: form.password,
      rol: form.rol,
    });

    if (res.ok) {
      mostrarAviso('ok', `Usuario "${form.usuario.trim().toLowerCase()}" creado correctamente.`);
      setForm({ codigo_interno: '', nombre: '', usuario: '', password: '', rol: 'vendedor' });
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

  const handleGuardarCodigo = async (userId) => {
    setGuardando(true);
    const res = await onActualizarCodigoVendedor(userId, nuevoCod.trim().toUpperCase());
    if (res.ok) {
      mostrarAviso('ok', 'Código interno actualizado.');
      setEditCodId(null);
      setNuevoCod('');
    } else {
      mostrarAviso('error', res.error || 'No se pudo actualizar el código');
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

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
          Vendedores, Usuarios y Códigos Internos
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Registra vendedores con su código interno, usuario y contraseña
        </p>
      </div>

      {aviso.texto && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
          }`}
        >
          {aviso.tipo === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          )}
          {aviso.texto}
        </div>
      )}

      <form
        onSubmit={handleCrear}
        className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
          <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h3>Registrar Nuevo Usuario / Vendedor</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Código Interno
            </label>
            <input
              type="text"
              placeholder="Ej: VEN-01"
              value={form.codigo_interno}
              onChange={(e) => setForm({ ...form, codigo_interno: e.target.value })}
              className={inputBase}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nombre completo *
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Carlos Pérez"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className={inputBase}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Usuario *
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
              className={inputBase}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Contraseña (mín. 6) *
            </label>
            <div className="relative">
              <input
                type={verClave ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Clave"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={`${inputBase} pr-9`}
              />
              <button
                type="button"
                onClick={() => setVerClave(!verClave)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                {verClave ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Rol
            </label>
            <select
              value={form.rol}
              onChange={(e) => setForm({ ...form, rol: e.target.value })}
              className={inputBase}
            >
              <option value="vendedor">Vendedor</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={guardando}
              className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {guardando ? 'Creando...' : 'Crear'}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            Cuentas Registradas ({usuarios.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Código</th>
                <th className="px-5 py-3">Nombre</th>
                <th className="px-5 py-3">Usuario</th>
                <th className="px-5 py-3">Rol</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {usuarios.map((u) => {
                const esMiCuenta = u.id === perfilActual.id;
                const editandoClave = editClaveId === u.id;
                const editandoCod = editCodId === u.id;

                return (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3 whitespace-nowrap">
                      {editandoCod ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            value={nuevoCod}
                            onChange={(e) => setNuevoCod(e.target.value)}
                            placeholder="VEN-01"
                            className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded text-xs w-24 font-mono"
                          />
                          <button
                            onClick={() => handleGuardarCodigo(u.id)}
                            className="px-2 py-1 bg-emerald-600 text-white text-xs rounded cursor-pointer"
                          >
                            OK
                          </button>
                          <button
                            onClick={() => setEditCodId(null)}
                            className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-xs rounded cursor-pointer"
                          >
                            X
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setEditCodId(u.id);
                            setNuevoCod(u.codigo_interno || '');
                          }}
                          className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-100 dark:hover:bg-indigo-950 cursor-pointer"
                          title="Clic para editar código interno"
                        >
                          <Hash className="w-3 h-3 text-slate-400" />
                          {u.codigo_interno || 'Asignar'}
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-100">
                      {u.nombre}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-indigo-700 dark:text-indigo-400 font-semibold">
                      @{u.usuario || u.email}
                    </td>
                    <td className="px-5 py-3">
                      {u.rol === 'admin' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-full">
                          <ShieldCheck className="w-3.5 h-3.5" /> Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-full">
                          <User className="w-3.5 h-3.5" /> Vendedor
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {u.activo !== false ? (
                        <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full">
                          Activo
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 text-xs font-semibold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 rounded-full">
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
                            className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-indigo-400 text-slate-900 dark:text-slate-100 rounded-lg text-xs w-40"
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
                            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs rounded-lg cursor-pointer"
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Clave
                          </button>

                          {!esMiCuenta && (
                            <button
                              onClick={() => handleToggle(u)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                u.activo !== false
                                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 hover:bg-red-100'
                                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100'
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