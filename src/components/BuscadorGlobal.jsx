import { useState, useEffect, useMemo } from 'react';
import {
  Search, X, Package, Building2, FileText, ArrowRight, Car, Image as ImageIcon,
  LayoutDashboard, ShoppingCart, ClipboardList, Wallet, Map, Truck, Users, Settings,
} from 'lucide-react';

export default function BuscadorGlobal({
  abierto,
  onCerrar,
  esAdmin,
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

  const accesosRapidos = useMemo(() => {
    const base = [
      { id: esAdmin ? 'dashboard' : 'mis-ventas', label: esAdmin ? 'Panel Ejecutivo y Gráficas' : 'Mi Resumen: Vendido y Cobrado', icon: LayoutDashboard },
      { id: 'pos', label: 'Nuevo Pedido / Presupuesto', icon: ShoppingCart },
      { id: 'pedidos', label: 'Cola de Pedidos y Documentos', icon: ClipboardList },
      { id: 'inventario', label: 'Inventario y Catálogo', icon: Package },
      { id: 'clientes', label: 'Directorio de Clientes y RIF', icon: Building2 },
      { id: 'cobranzas', label: 'Cuentas por Cobrar (Debe / Haber)', icon: Wallet },
    ];
    if (esAdmin) {
      base.push(
        { id: 'rutas', label: 'Control de Rutas y Despachos', icon: Map },
        { id: 'proveedores', label: 'Proveedores y Cuentas por Pagar', icon: Truck },
        { id: 'usuarios', label: 'Vendedores y Códigos Internos', icon: Users },
        { id: 'configuracion', label: 'Tasas BCV / Binance y Métodos de Pago', icon: Settings }
      );
    }
    return base;
  }, [esAdmin]);

  const q = query.trim().toLowerCase();

  const resultadosProductos = useMemo(() => {
    if (!q) return [];
    return productos
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          (p.codigo_interno || '').toLowerCase().includes(q) ||
          (p.referencia || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q) ||
          (p.vehiculos_compatibles || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [productos, q]);

  const resultadosClientes = useMemo(() => {
    if (!q) return [];
    return clientes
      .filter(
        (c) =>
          (c.razon_social || '').toLowerCase().includes(q) ||
          (c.codigo_interno || '').toLowerCase().includes(q) ||
          (c.rif || '').toLowerCase().includes(q) ||
          (c.zona || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [clientes, q]);

  const resultadosDocs = useMemo(() => {
    if (!q) return [];
    return ventas
      .filter(
        (v) =>
          (v.numero_documento || '').toLowerCase().includes(q) ||
          (v.clientes?.razon_social || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [ventas, q]);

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
        {/* Barra de entrada */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-indigo-500 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca repuestos, vehículos, clientes, facturas o módulos..."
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

        {/* Resultados */}
        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {sinResultados && (
            <p className="text-center text-sm text-slate-400 py-8">
              No se encontraron coincidencias para "{query}".
            </p>
          )}

          {/* Repuestos */}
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
                    onClick={() => ir('inventario')}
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
                          <span>{[p.marca, p.referencia].filter(Boolean).join(' · ') || p.categoria}</span>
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

          {/* Clientes */}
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
                    onClick={() => ir('clientes')}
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

          {/* Documentos */}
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
                    onClick={() => ir('pedidos')}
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

          {/* Accesos rápidos a módulos */}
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

        {/* Pie informativo */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between text-[11px] text-slate-400">
          <span>Búsqueda instantánea en La Chispa Speed 7</span>
          <span>ESC para cerrar</span>
        </div>
      </div>
    </div>
  );
}