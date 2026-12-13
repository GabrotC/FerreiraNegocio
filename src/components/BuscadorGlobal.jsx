import { useState, useEffect, useMemo } from 'react';
import {
  Search, X, Package, Building2, FileText, ArrowRight, Car, Image as ImageIcon,
  LayoutDashboard, ShoppingCart, ClipboardList, Wallet, Map, Truck, Users, Settings,
  Percent, Landmark, BarChart3,
} from 'lucide-react';

export default function BuscadorGlobal({
  abierto,
  onCerrar,
  esAdmin,
  permisos = {},
  productos = [],
  clientes = [],
  ventas = [],
  onNavegar,
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!abierto) {
      setQuery('');
      return;
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [abierto, onCerrar]);

  const puede = (mod) => esAdmin || Boolean(permisos?.[mod]);

  const accesosRapidos = useMemo(() => {
    const lista = [];
    if (puede('dashboard')) {
      lista.push({ id: 'dashboard', label: 'Panel Ejecutivo y Reportes', icon: LayoutDashboard });
    }
    if (!esAdmin && puede('mis_ventas')) {
      lista.push({ id: 'mis-ventas', label: 'Mi Resumen: Vendido y Cobrado', icon: BarChart3 });
    }
    if (puede('pos')) {
      lista.push({ id: 'pos', label: 'Venta Rápida / Cliente Habitual', icon: ShoppingCart });
    }
    if (puede('pedidos')) {
      lista.push({ id: 'pedidos', label: 'Cola de Pedidos y Documentos', icon: ClipboardList });
    }
    if (puede('inventario')) {
      lista.push({ id: 'inventario', label: 'Inventario y Catálogo', icon: Package });
    }
    if (puede('clientes')) {
      lista.push({ id: 'clientes', label: 'Directorio de Clientes y RIF', icon: Building2 });
    }
    if (puede('cobranzas')) {
      lista.push({ id: 'cobranzas', label: 'Cuentas por Cobrar (Debe / Haber)', icon: Wallet });
    }
    if (puede('comisiones')) {
      lista.push({ id: 'comisiones', label: 'Comisiones de Vendedores (USD / Bs)', icon: Percent });
    }
    if (puede('bancos')) {
      lista.push({ id: 'bancos', label: 'Bancos y Conciliación Bancaria', icon: Landmark });
    }
    if (puede('rutas')) {
      lista.push({ id: 'rutas', label: 'Control de Rutas e Historial de Guías', icon: Map });
    }
    if (puede('proveedores')) {
      lista.push({ id: 'proveedores', label: 'Compras y Proveedores', icon: Truck });
    }
    if (puede('usuarios')) {
      lista.push({ id: 'usuarios', label: 'Perfiles, Claves y Roles', icon: Users });
    }
    if (puede('configuracion')) {
      lista.push({ id: 'configuracion', label: 'Tasas BCV / Binance y Empresa', icon: Settings });
    }
    return lista;
  }, [esAdmin, permisos]);

  const q = query.trim().toLowerCase();

  const puedeVerProductos = puede('inventario') || puede('pos');
  const puedeVerClientes = puede('clientes') || puede('cobranzas');
  const puedeVerDocs =
    puede('pedidos') || puede('cobranzas') || puede('dashboard') || puede('mis_ventas');

  const resultadosProductos = useMemo(() => {
    if (!q || !puedeVerProductos) return [];
    return productos
      .filter(
        (p) =>
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.codigo_interno || '').toLowerCase().includes(q) ||
          (p.referencia || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q) ||
          (p.vehiculos_compatibles || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [productos, q, puedeVerProductos]);

  const resultadosClientes = useMemo(() => {
    if (!q || !puedeVerClientes) return [];
    return clientes
      .filter(
        (c) =>
          (c.razon_social || '').toLowerCase().includes(q) ||
          (c.codigo_interno || '').toLowerCase().includes(q) ||
          (c.rif || '').toLowerCase().includes(q) ||
          (c.zona || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [clientes, q, puedeVerClientes]);

  const resultadosDocs = useMemo(() => {
    if (!q || !puedeVerDocs) return [];
    return ventas
      .filter(
        (v) =>
          (v.numero_documento || '').toLowerCase().includes(q) ||
          (v.clientes?.razon_social || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [ventas, q, puedeVerDocs]);

  const accesosFiltrados = useMemo(() => {
    if (!q) return accesosRapidos;
    return accesosRapidos.filter((a) => a.label.toLowerCase().includes(q));
  }, [accesosRapidos, q]);

  if (!abierto) return null;

  const ir = (vista) => {
    onNavegar(vista);
    onCerrar();
  };

  const sinResultados =
    q &&
    resultadosProductos.length === 0 &&
    resultadosClientes.length === 0 &&
    resultadosDocs.length === 0 &&
    accesosFiltrados.length === 0;

  return (
    <div
      onClick={onCerrar}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-start justify-center p-4 pt-[10vh]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-fade-in"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-indigo-500 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              puedeVerClientes
                ? 'Busca repuestos, clientes, facturas o módulos...'
                : 'Busca repuestos, tus pedidos o módulos...'
            }
            className="flex-1 bg-transparent text-sm text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onCerrar}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {sinResultados && (
            <p className="text-center text-sm text-slate-400 py-8">
              No se encontraron coincidencias para "{query}".
            </p>
          )}

          {resultadosProductos.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Repuestos e Inventario
              </p>
              <div className="space-y-1">
                {resultadosProductos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => ir(puede('inventario') ? 'inventario' : 'pos')}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {p.foto_url ? (
                        <img
                          src={p.foto_url}
                          alt={p.nombre}
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">
                          {p.codigo_interno && (
                            <span className="font-mono text-xs text-amber-600 dark:text-amber-400 mr-1.5">
                              [{p.codigo_interno}]
                            </span>
                          )}
                          {p.nombre}
                        </p>
                        <p className="text-xs text-slate-500 truncate flex items-center gap-1.5">
                          <span>
                            {[p.marca, p.referencia].filter(Boolean).join(' · ') || p.categoria}
                          </span>
                          {p.vehiculos_compatibles && (
                            <span className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400 truncate">
                              <Car className="w-3 h-3 shrink-0" /> {p.vehiculos_compatibles}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        ${Number(p.precio).toFixed(2)}
                      </p>
                      <p
                        className={`text-[11px] font-semibold ${
                          p.stock === 0 ? 'text-red-500' : 'text-slate-500'
                        }`}
                      >
                        Stock: {p.stock}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {resultadosClientes.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Clientes
              </p>
              <div className="space-y-1">
                {resultadosClientes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => ir(puede('clientes') ? 'clientes' : 'cobranzas')}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">
                          <span className="font-mono text-xs text-amber-600 dark:text-amber-400 mr-1.5">
                            {c.codigo_interno}
                          </span>
                          {c.razon_social}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {[c.rif, c.zona, c.telefono].filter(Boolean).join(' · ') || 'Sin detalles'}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {resultadosDocs.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Pedidos, Presupuestos y Notas de Entrega
              </p>
              <div className="space-y-1">
                {resultadosDocs.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => ir(puede('pedidos') ? 'pedidos' : 'cobranzas')}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">
                          <span className="font-mono text-xs mr-1.5">
                            {v.numero_documento || `#${v.id}`}
                          </span>
                          {v.clientes?.razon_social || 'Cliente General'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(v.fecha).toLocaleDateString('es-VE')} · Estado: {v.estado}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                      ${Number(v.total || 0).toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {accesosFiltrados.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Ir a Módulo
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {accesosFiltrados.map((acc) => {
                  const Icon = acc.icon;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => ir(acc.id)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 text-xs font-semibold transition cursor-pointer"
                    >
                      <Icon className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span className="truncate">{acc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between text-[11px] text-slate-400">
          <span>Búsqueda instantánea del sistema</span>
          <span>ESC para cerrar</span>
        </div>
      </div>
    </div>
  );
}