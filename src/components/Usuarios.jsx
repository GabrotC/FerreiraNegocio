import { useState, useMemo } from 'react';
import {
  Users, UserPlus, Shield, ShieldCheck, KeyRound, Check, X, Plus,
  Pencil, Trash2, Power, AlertCircle, CheckCircle2, Lock, Search,
} from 'lucide-react';

export const MODULOS_PERMISO = [
  {
    key: 'dashboard',
    nombre: 'Panel Ejecutivo y Reportes',
    descripcion: 'Gráficas generales, Reporte de Ventas y Productos Más Vendidos',
    grupo: 'Operación',
  },
  {
    key: 'mis_ventas',
    nombre: 'Resumen Personal (Vendido y Cobrado)',
    descripcion: 'Vista de ventas y cobros propios del vendedor',
    grupo: 'Operación',
  },
  {
    key: 'pos',
    nombre: 'Ventas y Presupuestos (POS)',
    descripcion: 'Venta Rápida (Persona X), Cliente Habitual y emisión de presupuestos',
    grupo: 'Operación',
  },
  {
    key: 'pedidos',
    nombre: 'Cola de Pedidos y Documentos',
    descripcion: 'Ver pedidos en cola, presupuestos y notas de entrega en PDF',
    grupo: 'Operación',
  },
  {
    key: 'inventario',
    nombre: 'Catálogo e Inventario',
    descripcion: 'Consultar repuestos, precios y fichas técnicas',
    grupo: 'Operación',
  },
  {
    key: 'clientes',
    nombre: 'Directorio de Clientes y RIF',
    descripcion: 'Ver, crear, editar clientes, límites de crédito y documentos RIF',
    grupo: 'Administración',
  },
  {
    key: 'cobranzas',
    nombre: 'Cuentas por Cobrar (Debe / Haber)',
    descripcion: 'Gestionar saldos vencidos, registrar abonos y subir captures de Pago Móvil',
    grupo: 'Administración',
  },
  {
    key: 'comisiones',
    nombre: 'Comisiones de Vendedores',
    descripcion: 'Cálculo de comisiones en Dólares (10%) y Bolívares (7%) y reportes PDF/Excel',
    grupo: 'Administración',
  },
  {
    key: 'bancos',
    nombre: 'Bancos y Conciliación Bancaria',
    descripcion: 'Cuentas bancarias, ingresos, egresos y conciliación de fin de mes',
    grupo: 'Administración',
  },
  {
    key: 'rutas',
    nombre: 'Rutas y Historial de Guías',
    descripcion: 'Programar rutas con chofer responsable y registrar guías de despacho',
    grupo: 'Administración',
  },
  {
    key: 'proveedores',
    nombre: 'Compras y Proveedores',
    descripcion: 'Registro de compras por fecha/código, descuentos y pagos a proveedores',
    grupo: 'Administración',
  },
  {
    key: 'usuarios',
    nombre: 'Perfiles, Claves y Roles',
    descripcion: 'Crear usuarios, cambiar contraseñas y administrar roles del sistema',
    grupo: 'Sistema',
  },
  {
    key: 'configuracion',
    nombre: 'Tasas, Comisiones y Empresa',
    descripcion: 'Editar tasa BCV/Binance, porcentajes de comisión y datos fiscales',
    grupo: 'Sistema',
  },
];

const PERMISOS_VACIOS = MODULOS_PERMISO.reduce((acc, m) => {
  acc[m.key] = false;
  return acc;
}, {});

const ROLES_RESPALDO = [
  {
    id: 'sys-admin',
    slug: 'admin',
    nombre: 'Administrador',
    descripcion: 'Acceso total a todos los módulos del sistema',
    es_sistema: true,
    permisos: MODULOS_PERMISO.reduce((acc, m) => {
      acc[m.key] = m.key !== 'mis_ventas';
      return acc;
    }, {}),
  },
  {
    id: 'sys-vendedor',
    slug: 'vendedor',
    nombre: 'Vendedor',
    descripcion: 'Ventas rápidas, clientes habituales, presupuestos y catálogo',
    es_sistema: true,
    permisos: {
      ...PERMISOS_VACIOS,
      mis_ventas: true,
      pos: true,
      pedidos: true,
      inventario: true,
    },
  },
  {
    id: 'sys-cobranza',
    slug: 'cobranza',
    nombre: 'Cobranza',
    descripcion: 'Cuentas por cobrar, clientes y reportes de comisiones',
    es_sistema: false,
    permisos: {
      ...PERMISOS_VACIOS,
      pedidos: true,
      clientes: true,
      cobranzas: true,
      comisiones: true,
    },
  },
];

const crearSlug = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);

export default function Usuarios({
  usuarios = [],
  roles = [],
  perfilActual,
  onCrearUsuario,
  onCambiarClave,
  onToggleActivo,
  onActualizarCodigoVendedor,
  onCambiarRolUsuario,
  onCrearRol,
  onActualizarRol,
  onEliminarRol,
}) {
  const [subvista, setSubvista] = useState('perfiles'); // perfiles | roles
  const [busqueda, setBusqueda] = useState('');

  // Formulario de Nuevo Perfil
  const [formUser, setFormUser] = useState({
    codigo_interno: '',
    nombre: '',
    usuario: '',
    password: '',
    rol: 'vendedor',
  });

  // Edición de código interno y cambio de clave
  const [editandoCodigoId, setEditandoCodigoId] = useState(null);
  const [codigoTemp, setCodigoTemp] = useState('');
  const [usuarioClave, setUsuarioClave] = useState(null);
  const [nuevaClave, setNuevaClave] = useState('');

  // Modal Crear / Editar Rol con menú de permisos
  const [modalRolAbierto, setModalRolAbierto] = useState(false);
  const [rolEditando, setRolEditando] = useState(null);
  const [formRol, setFormRol] = useState({
    nombre: '',
    descripcion: '',
    permisos: { ...PERMISOS_VACIOS },
  });

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const rolesLista = useMemo(() => {
    if (Array.isArray(roles) && roles.length > 0) return roles;
    return ROLES_RESPALDO;
  }, [roles]);

  const mapaRoles = useMemo(() => {
    const mapa = {};
    rolesLista.forEach((r) => {
      mapa[r.slug] = r;
    });
    return mapa;
  }, [rolesLista]);

  const conteoPorRol = useMemo(() => {
    const conteo = {};
    (usuarios || []).forEach((u) => {
      conteo[u.rol] = (conteo[u.rol] || 0) + 1;
    });
    return conteo;
  }, [usuarios]);

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return usuarios;
    return usuarios.filter(
      (u) =>
        (u.nombre || '').toLowerCase().includes(q) ||
        (u.usuario || '').toLowerCase().includes(q) ||
        (u.codigo_interno || '').toLowerCase().includes(q) ||
        (u.rol || '').toLowerCase().includes(q) ||
        (mapaRoles[u.rol]?.nombre || '').toLowerCase().includes(q)
    );
  }, [usuarios, busqueda, mapaRoles]);

  const rolSeleccionadoForm = mapaRoles[formUser.rol] || null;
  const permisosRolForm = useMemo(() => {
    if (!rolSeleccionadoForm) return [];
    return MODULOS_PERMISO.filter((m) => rolSeleccionadoForm.permisos?.[m.key]);
  }, [rolSeleccionadoForm]);

  // ===========================================================================
  // ACCIONES DE PERFILES
  // ===========================================================================
  const handleCrearUsuario = async (e) => {
    e.preventDefault();
    if (!formUser.nombre.trim() || !formUser.usuario.trim() || !formUser.password || guardando) {
      return;
    }
    if (formUser.password.length < 6) {
      mostrarAviso('error', 'La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setGuardando(true);
    const res = await onCrearUsuario({
      codigo_interno: formUser.codigo_interno.trim().toUpperCase(),
      nombre: formUser.nombre.trim(),
      usuario: formUser.usuario.trim().toLowerCase().replace(/\s+/g, ''),
      password: formUser.password,
      rol: formUser.rol,
    });

    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Perfil "${formUser.nombre.trim()}" creado con rol "${mapaRoles[formUser.rol]?.nombre || formUser.rol}".`
      );
      setFormUser({
        codigo_interno: '',
        nombre: '',
        usuario: '',
        password: '',
        rol: formUser.rol,
      });
    } else {
      mostrarAviso('error', res?.error || 'No se pudo crear el perfil');
    }
    setGuardando(false);
  };

  const handleGuardarCodigo = async (userId) => {
    if (guardando) return;
    setGuardando(true);
    const res = await onActualizarCodigoVendedor(userId, codigoTemp.trim().toUpperCase());
    if (res?.ok) {
      mostrarAviso('ok', 'Código interno actualizado.');
      setEditandoCodigoId(null);
      setCodigoTemp('');
    } else {
      mostrarAviso('error', res?.error || 'Error al actualizar código');
    }
    setGuardando(false);
  };

  const handleCambiarRol = async (user, nuevoRol) => {
    if (!onCambiarRolUsuario || user.rol === nuevoRol) return;
    setGuardando(true);
    const res = await onCambiarRolUsuario(user.id, nuevoRol);
    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Rol de ${user.nombre} actualizado a "${mapaRoles[nuevoRol]?.nombre || nuevoRol}".`
      );
    } else {
      mostrarAviso('error', res?.error || 'No se pudo cambiar el rol');
    }
    setGuardando(false);
  };

  const handleConfirmarClave = async (e) => {
    e.preventDefault();
    if (!usuarioClave || nuevaClave.length < 6 || guardando) {
      mostrarAviso('error', 'La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setGuardando(true);
    const res = await onCambiarClave(usuarioClave.id, nuevaClave);
    if (res?.ok) {
      mostrarAviso('ok', `Contraseña actualizada para @${usuarioClave.usuario}.`);
      setUsuarioClave(null);
      setNuevaClave('');
    } else {
      mostrarAviso('error', res?.error || 'Error al cambiar contraseña');
    }
    setGuardando(false);
  };

  const handleToggleActivo = async (user) => {
    if (user.id === perfilActual?.id) return;
    const accion = user.activo ? 'desactivar' : 'reactivar';
    if (!confirm(`¿Seguro que deseas ${accion} la cuenta de ${user.nombre}?`)) return;
    const res = await onToggleActivo(user.id, !user.activo);
    if (res?.ok) {
      mostrarAviso('ok', `Cuenta de ${user.nombre} ${user.activo ? 'desactivada' : 'reactivada'}.`);
    } else {
      mostrarAviso('error', res?.error || 'Error al actualizar estado');
    }
  };

  // ===========================================================================
  // ACCIONES DEL CREADOR / EDITOR DE ROLES
  // ===========================================================================
  const abrirCrearRol = () => {
    setRolEditando(null);
    setFormRol({
      nombre: '',
      descripcion: '',
      permisos: { ...PERMISOS_VACIOS },
    });
    setModalRolAbierto(true);
  };

  const abrirEditarRol = (rol) => {
    setRolEditando(rol);
    setFormRol({
      nombre: rol.nombre || '',
      descripcion: rol.descripcion || '',
      permisos: { ...PERMISOS_VACIOS, ...(rol.permisos || {}) },
    });
    setModalRolAbierto(true);
  };

  const togglePermisoRol = (key) => {
    // Evitar que el rol admin pierda acceso al panel de usuarios/roles
    if (rolEditando?.slug === 'admin' && key === 'usuarios') return;
    setFormRol((prev) => ({
      ...prev,
      permisos: { ...prev.permisos, [key]: !prev.permisos[key] },
    }));
  };

  const aplicarPlantillaPermisos = (tipo) => {
    if (tipo === 'todos') {
      const todos = {};
      MODULOS_PERMISO.forEach((m) => {
        todos[m.key] = m.key !== 'mis_ventas';
      });
      setFormRol((prev) => ({ ...prev, permisos: todos }));
    } else if (tipo === 'limpiar') {
      const vacio = { ...PERMISOS_VACIOS };
      if (rolEditando?.slug === 'admin') vacio.usuarios = true;
      setFormRol((prev) => ({ ...prev, permisos: vacio }));
    } else if (tipo === 'cobranza') {
      setFormRol((prev) => ({
        ...prev,
        permisos: {
          ...PERMISOS_VACIOS,
          pedidos: true,
          clientes: true,
          cobranzas: true,
          comisiones: true,
        },
      }));
    } else if (tipo === 'vendedor') {
      setFormRol((prev) => ({
        ...prev,
        permisos: {
          ...PERMISOS_VACIOS,
          mis_ventas: true,
          pos: true,
          pedidos: true,
          inventario: true,
        },
      }));
    }
  };

  const handleGuardarRol = async (e) => {
    e.preventDefault();
    if (!formRol.nombre.trim() || guardando) return;

    const algunPermiso = Object.values(formRol.permisos).some(Boolean);
    if (!algunPermiso) {
      mostrarAviso('error', 'Selecciona al menos un módulo que este rol pueda ver.');
      return;
    }

    setGuardando(true);
    let res;
    if (rolEditando) {
      if (!onActualizarRol) {
        mostrarAviso('error', 'Completa la Fase 5 para activar el guardado de roles.');
        setGuardando(false);
        return;
      }
      res = await onActualizarRol(rolEditando.id, {
        nombre: formRol.nombre.trim(),
        descripcion: formRol.descripcion.trim(),
        permisos: formRol.permisos,
      });
    } else {
      if (!onCrearRol) {
        mostrarAviso('error', 'Completa la Fase 5 para activar el creador de roles.');
        setGuardando(false);
        return;
      }
      const slug = crearSlug(formRol.nombre);
      if (!slug) {
        mostrarAviso('error', 'Escribe un nombre válido para el rol.');
        setGuardando(false);
        return;
      }
      res = await onCrearRol({
        slug,
        nombre: formRol.nombre.trim(),
        descripcion: formRol.descripcion.trim(),
        permisos: formRol.permisos,
      });
    }

    if (res?.ok) {
      mostrarAviso(
        'ok',
        rolEditando
          ? `Permisos del rol "${formRol.nombre.trim()}" actualizados.`
          : `Rol "${formRol.nombre.trim()}" creado. Ya puedes asignarlo a cualquier perfil.`
      );
      setModalRolAbierto(false);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo guardar el rol');
    }
    setGuardando(false);
  };

  const handleEliminarRol = async (rol) => {
    if (rol.es_sistema || rol.slug === 'admin' || rol.slug === 'vendedor') return;
    const usados = conteoPorRol[rol.slug] || 0;
    if (usados > 0) {
      mostrarAviso(
        'error',
        `Hay ${usados} usuario(s) con el rol "${rol.nombre}". Cámbiales el rol antes de eliminarlo.`
      );
      return;
    }
    if (!confirm(`¿Eliminar el rol personalizado "${rol.nombre}"?`)) return;
    if (!onEliminarRol) return;
    const res = await onEliminarRol(rol.id);
    if (res?.ok) mostrarAviso('ok', `Rol "${rol.nombre}" eliminado.`);
    else mostrarAviso('error', res?.error || 'No se pudo eliminar el rol');
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  const gruposModulos = ['Operación', 'Administración', 'Sistema'];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Encabezado + Botón Crear Rol + Pestañas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Perfiles, Claves y Roles Personalizados
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Crea usuarios, define roles a medida (Cobranza, Almacén, Supervisor...) y elige qué
            módulos puede ver cada uno
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 shadow-xs">
            <button
              type="button"
              onClick={() => setSubvista('perfiles')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                subvista === 'perfiles'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4" /> Perfiles ({usuarios.length})
            </button>
            <button
              type="button"
              onClick={() => setSubvista('roles')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                subvista === 'roles'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" /> Roles y Permisos ({rolesLista.length})
            </button>
          </div>

          <button
            type="button"
            onClick={abrirCrearRol}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 text-xs font-extrabold rounded-xl shadow-sm cursor-pointer transition"
          >
            <Plus className="w-4 h-4" /> Crear Rol
          </button>
        </div>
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

      {/* ===================================================================== */}
      {/* SUBVISTA 1: CREAR Y GESTIONAR PERFILES DE USUARIO                     */}
      {/* ===================================================================== */}
      {subvista === 'perfiles' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCrearUsuario}
            className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold">
                <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3>Crear Nuevo Perfil</h3>
              </div>
              <button
                type="button"
                onClick={abrirCrearRol}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold hover:bg-amber-100 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" /> + Nuevo Rol / Configurar Permisos
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Código Interno
                </label>
                <input
                  type="text"
                  placeholder="Ej: VEND-01 / COB-01"
                  value={formUser.codigo_interno}
                  onChange={(e) => setFormUser({ ...formUser, codigo_interno: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: María Pérez"
                  value={formUser.nombre}
                  onChange={(e) => setFormUser({ ...formUser, nombre: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Usuario (Login) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: mariacobranza"
                  value={formUser.usuario}
                  onChange={(e) => setFormUser({ ...formUser, usuario: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Contraseña *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Mín. 6 caracteres"
                  value={formUser.password}
                  onChange={(e) => setFormUser({ ...formUser, password: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Rol Asignado *
                </label>
                <select
                  value={formUser.rol}
                  onChange={(e) => setFormUser({ ...formUser, rol: e.target.value })}
                  className={inputBase}
                >
                  {rolesLista.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Vista previa en vivo de los módulos que podrá ver el rol seleccionado */}
            {rolSeleccionadoForm && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Módulos visibles para el rol "{rolSeleccionadoForm.nombre}" (
                    {permisosRolForm.length}):
                  </span>
                  <button
                    type="button"
                    onClick={() => abrirEditarRol(rolSeleccionadoForm)}
                    className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                  >
                    Editar permisos de este rol
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {permisosRolForm.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">Sin módulos habilitados</span>
                  ) : (
                    permisosRolForm.map((m) => (
                      <span
                        key={m.key}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900 text-[11px] font-semibold"
                      >
                        {m.nombre}
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm font-bold rounded-xl shadow-sm cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {guardando ? 'Creando...' : 'Crear Perfil'}
              </button>
            </div>
          </form>

          {/* Buscador de usuarios */}
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por nombre, usuario, código o rol..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Tabla de perfiles */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Código Interno</th>
                    <th className="px-4 py-3">Nombre / Usuario</th>
                    <th className="px-4 py-3">Rol Asignado</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {usuariosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                        No se encontraron perfiles.
                      </td>
                    </tr>
                  ) : (
                    usuariosFiltrados.map((u) => {
                      const esYo = u.id === perfilActual?.id;
                      const editandoCod = editandoCodigoId === u.id;

                      return (
                        <tr
                          key={u.id}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                            u.activo === false ? 'opacity-55' : ''
                          }`}
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            {editandoCod ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={codigoTemp}
                                  onChange={(e) => setCodigoTemp(e.target.value)}
                                  className="w-24 px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded-lg text-xs font-mono"
                                  placeholder="VEND-01"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleGuardarCodigo(u.id)}
                                  className="p-1 bg-emerald-600 text-white rounded-lg cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditandoCodigoId(null)}
                                  className="p-1 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 rounded-lg cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                                  {u.codigo_interno || 'SIN CÓD.'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditandoCodigoId(u.id);
                                    setCodigoTemp(u.codigo_interno || '');
                                  }}
                                  className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                                  title="Editar código interno"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-800 dark:text-white">
                              {u.nombre}{' '}
                              {esYo && (
                                <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
                                  TÚ
                                </span>
                              )}
                            </p>
                            <p className="text-xs font-mono text-slate-500">@{u.usuario}</p>
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            {esYo ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                                <Lock className="w-3 h-3" />
                                {mapaRoles[u.rol]?.nombre || u.rol}
                              </span>
                            ) : (
                              <select
                                value={u.rol}
                                disabled={guardando}
                                onChange={(e) => handleCambiarRol(u, e.target.value)}
                                className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                              >
                                {rolesLista.map((r) => (
                                  <option key={r.slug} value={r.slug}>
                                    {r.nombre}
                                  </option>
                                ))}
                                {!mapaRoles[u.rol] && <option value={u.rol}>{u.rol}</option>}
                              </select>
                            )}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                u.activo !== false
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {u.activo !== false ? 'Activo' : 'Desactivado'}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setUsuarioClave(u);
                                  setNuevaClave('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
                                title="Cambiar contraseña"
                              >
                                <KeyRound className="w-3.5 h-3.5" /> Clave
                              </button>

                              {!esYo && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleActivo(u)}
                                  className={`p-1.5 rounded-xl cursor-pointer ${
                                    u.activo !== false
                                      ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50'
                                      : 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                                  }`}
                                  title={u.activo !== false ? 'Desactivar cuenta' : 'Reactivar cuenta'}
                                >
                                  <Power className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 2: ROLES Y PERMISOS (TARJETAS EDITABLES)                     */}
      {/* ===================================================================== */}
      {subvista === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rolesLista.map((rol) => {
            const activos = MODULOS_PERMISO.filter((m) => rol.permisos?.[m.key]);
            const cantUsuarios = conteoPorRol[rol.slug] || 0;
            const esProtegido = rol.es_sistema || rol.slug === 'admin' || rol.slug === 'vendedor';

            return (
              <div
                key={rol.slug}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-base text-slate-800 dark:text-white">
                          {rol.nombre}
                        </h3>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {rol.slug}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {rol.descripcion || 'Rol personalizado'}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shrink-0">
                      {cantUsuarios} usuario(s)
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Acceso habilitado ({activos.length}/{MODULOS_PERMISO.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activos.map((m) => (
                        <span
                          key={m.key}
                          className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 text-[11px] font-semibold"
                        >
                          {m.nombre}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => abrirEditarRol(rol)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer transition"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Configurar Menú
                  </button>

                  {!esProtegido && (
                    <button
                      type="button"
                      onClick={() => handleEliminarRol(rol)}
                      className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl cursor-pointer"
                      title="Eliminar rol"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CREAR / EDITAR ROL CON MENÚ VISUAL DE PERMISOS                 */}
      {/* ===================================================================== */}
      {modalRolAbierto && (
        <div
          onClick={() => !guardando && setModalRolAbierto(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGuardarRol}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-amber-500/10 via-indigo-500/10 to-transparent">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-500 text-slate-950">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-base text-slate-800 dark:text-white">
                    {rolEditando ? `Editar Rol: ${rolEditando.nombre}` : 'Crear Nuevo Rol'}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Marca exactamente las pantallas y herramientas que este rol podrá ver
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalRolAbierto(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Nombre del Rol *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Cobranza, Almacenista, Supervisor..."
                    value={formRol.nombre}
                    onChange={(e) => setFormRol({ ...formRol, nombre: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Descripción (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Encargadas de cobranza y comisiones"
                    value={formRol.descripcion}
                    onChange={(e) => setFormRol({ ...formRol, descripcion: e.target.value })}
                    className={inputBase}
                  />
                </div>
              </div>

              {/* Atajos rápidos para llenar el menú de permisos */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">Plantillas rápidas:</span>
                <button
                  type="button"
                  onClick={() => aplicarPlantillaPermisos('cobranza')}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100 cursor-pointer"
                >
                  Departamento Cobranza
                </button>
                <button
                  type="button"
                  onClick={() => aplicarPlantillaPermisos('vendedor')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  Vendedor Estándar
                </button>
                <button
                  type="button"
                  onClick={() => aplicarPlantillaPermisos('todos')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Marcar todos
                </button>
                <button
                  type="button"
                  onClick={() => aplicarPlantillaPermisos('limpiar')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Desmarcar todos
                </button>
              </div>

              {/* Menú visual por grupos de módulos */}
              <div className="space-y-4">
                {gruposModulos.map((grupo) => (
                  <div key={grupo} className="space-y-2">
                    <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      {grupo}
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {MODULOS_PERMISO.filter((m) => m.grupo === grupo).map((mod) => {
                        const activo = Boolean(formRol.permisos[mod.key]);
                        const bloqueado = rolEditando?.slug === 'admin' && mod.key === 'usuarios';

                        return (
                          <label
                            key={mod.key}
                            className={`flex items-start gap-3 p-3 rounded-xl border transition cursor-pointer ${
                              activo
                                ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-700'
                                : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                            } ${bloqueado ? 'opacity-70 cursor-not-allowed' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={activo}
                              disabled={bloqueado}
                              onChange={() => togglePermisoRol(mod.key)}
                              className="mt-0.5 accent-indigo-600 w-4 h-4 shrink-0 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 dark:text-white">
                                {mod.nombre}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                {mod.descripcion}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/50">
              <span className="text-xs text-slate-500">
                Seleccionados:{' '}
                <strong className="text-slate-800 dark:text-white">
                  {Object.values(formRol.permisos).filter(Boolean).length}
                </strong>{' '}
                de {MODULOS_PERMISO.length} módulos
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => setModalRolAbierto(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 rounded-xl cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {guardando ? 'Guardando...' : rolEditando ? 'Guardar Cambios' : 'Crear Rol'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CAMBIAR CONTRASEÑA                                             */}
      {/* ===================================================================== */}
      {usuarioClave && (
        <div
          onClick={() => !guardando && setUsuarioClave(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarClave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-base text-slate-800 dark:text-white">
                  Cambiar Contraseña
                </h4>
                <p className="text-xs text-slate-500">
                  {usuarioClave.nombre} (@{usuarioClave.usuario})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUsuarioClave(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nueva Contraseña *
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoFocus
                placeholder="Mínimo 6 caracteres"
                value={nuevaClave}
                onChange={(e) => setNuevaClave(e.target.value)}
                className={inputBase}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setUsuarioClave(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Guardando...' : 'Actualizar Clave'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}