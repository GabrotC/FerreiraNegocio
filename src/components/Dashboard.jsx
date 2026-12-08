import { useState, useMemo } from 'react';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  DollarSign, ShoppingBag, AlertTriangle, CheckCircle2, Download, Trash2,
  AlertCircle, X, Clock, Printer, Wallet, Truck, TrendingUp, ArrowUpRight, Sparkles,
} from 'lucide-react';
import { imprimirDocumento } from '../lib/documentosPrint';

export default function Dashboard({
  ventas = [],
  productos = [],
  usuarios = [],
  comprasProveedores = [],
  config,
  onEliminarVenta,
  onIrACola,
  onIrACobranzas,
  onIrAInventario,
  onIrAPos,
  tema,
}) {
  const [vendedorFiltro, setVendedorFiltro] = useState('todos');
  const [rangoFecha, setRangoFecha] = useState('todos');
  const [ventaAEliminar, setVentaAEliminar] = useState(null);
  const [devolverStock, setDevolverStock] = useState(true);
  const [eliminando, setEliminando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const esOscuro = tema === 'dark';
  const gridColor = esOscuro ? '#1e293b' : '#e2e8f0';
  const axisColor = esOscuro ? '#94a3b8' : '#64748b';
  const tooltipStyle = esOscuro
    ? { backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', borderRadius: '0.75rem' }
    : { backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '0.75rem' };

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const pedidosEnCola = useMemo(() => ventas.filter((v) => v.estado === 'en_cola'), [ventas]);

  const ventasFiltradas = useMemo(() => {
    const ahora = new Date();
    return ventas.filter((v) => {
      if (v.estado !== 'aprobado') return false;
      if (vendedorFiltro !== 'todos' && v.vendedor_id !== vendedorFiltro) return false;
      if (rangoFecha === 'todos') return true;

      const fechaVenta = new Date(v.fecha);
      if (rangoFecha === 'hoy') return fechaVenta.toDateString() === ahora.toDateString();
      if (rangoFecha === '7dias') {
        const hace7 = new Date();
        hace7.setDate(ahora.getDate() - 7);
        return fechaVenta >= hace7;
      }
      if (rangoFecha === 'mes') {
        return (
          fechaVenta.getMonth() === ahora.getMonth() &&
          fechaVenta.getFullYear() === ahora.getFullYear()
        );
      }
      return true;
    });
  }, [ventas, vendedorFiltro, rangoFecha]);

  const totalFacturado = ventasFiltradas.reduce((acc, v) => acc + Number(v.total || 0), 0);
  const totalCobrado = ventasFiltradas.reduce((acc, v) => {
    const tot = Number(v.total || 0);
    return acc + (v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0));
  }, 0);
  const totalPorCobrar = Math.max(0, totalFacturado - totalCobrado);
  const pctRecuperado = totalFacturado > 0 ? Math.round((totalCobrado / totalFacturado) * 100) : 0;

  const deudaProveedores = useMemo(() => {
    return comprasProveedores.reduce(
      (acc, c) => acc + Math.max(0, Number(c.monto_total || 0) - Number(c.monto_pagado || 0)),
      0
    );
  }, [comprasProveedores]);

  const agotados = productos.filter((p) => p.stock === 0).length;
  const stockBajo = productos.filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;

  const cuentasVencidas = useMemo(() => {
    const ahora = Date.now();
    return ventas.filter((v) => {
      if (v.estado !== 'aprobado' || !v.fecha_vencimiento) return false;
      const tot = Number(v.total || 0);
      const pag = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      if (tot - pag <= 0.01) return false;
      return new Date(v.fecha_vencimiento).getTime() < ahora;
    }).length;
  }, [ventas]);

  const datosPorVendedor = useMemo(() => {
    const mapa = {};
    ventasFiltradas.forEach((v) => {
      const nombre = v.perfiles?.nombre || 'Usuario';
      const corto = nombre.split(' ')[0];
      if (!mapa[v.vendedor_id]) mapa[v.vendedor_id] = { nombre: corto, vendido: 0, cobrado: 0 };
      const tot = Number(v.total || 0);
      const cob = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      mapa[v.vendedor_id].vendido += tot;
      mapa[v.vendedor_id].cobrado += cob;
    });
    return Object.values(mapa).map((d) => ({
      nombre: d.nombre,
      vendido: Number(d.vendido.toFixed(2)),
      cobrado: Number(d.cobrado.toFixed(2)),
    }));
  }, [ventasFiltradas]);

  const datosPorDia = useMemo(() => {
    const mapa = {};
    [...ventasFiltradas].reverse().forEach((v) => {
      const fechaCorta = new Date(v.fecha).toLocaleDateString('es-VE', {
        day: '2-digit',
        month: 'short',
      });
      mapa[fechaCorta] = (mapa[fechaCorta] || 0) + Number(v.total || 0);
    });
    return Object.entries(mapa).map(([fecha, total]) => ({
      fecha,
      total: Number(total.toFixed(2)),
    }));
  }, [ventasFiltradas]);

  const topRepuestos = useMemo(() => {
    const mapa = {};
    ventasFiltradas.forEach((v) => {
      (v.detalle_ventas || []).forEach((item) => {
        const nombre = item.productos?.nombre || 'Producto';
        const marca = item.productos?.marca || '';
        const key = `${nombre}__${marca}`;
        if (!mapa[key]) mapa[key] = { nombre, marca, cantidad: 0, total: 0 };
        mapa[key].cantidad += Number(item.cantidad || 0);
        mapa[key].total += Number(item.subtotal || 0);
      });
    });
    return Object.values(mapa)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [ventasFiltradas]);

  const exportarCSV = () => {
    const encabezados = ['Documento', 'Fecha', 'Cliente', 'Vendedor', 'Método', 'Total ($)', 'Cobrado ($)'];
    const filas = ventasFiltradas.map((v) => {
      const tot = Number(v.total || 0);
      const cob = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      return [
        v.numero_documento || `NE-${v.id}`,
        new Date(v.fecha).toLocaleString('es-VE').replace(/,/g, ''),
        `"${v.clientes?.razon_social || 'Cliente General'}"`,
        `"${v.perfiles?.nombre || 'Usuario'}"`,
        `"${v.metodo_pago || 'Efectivo'}"`,
        tot.toFixed(2),
        cob.toFixed(2),
      ].join(',');
    });
    const csv = '\uFEFF' + [encabezados.join(','), ...filas].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte_ventas_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const confirmarEliminacion = async () => {
    if (!ventaAEliminar || eliminando) return;
    setEliminando(true);
    const res = await onEliminarVenta(ventaAEliminar.id, devolverStock);
    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Venta #${ventaAEliminar.id} eliminada${devolverStock ? ' y stock restaurado en almacén' : ''}.`
      );
      setVentaAEliminar(null);
      setDevolverStock(true);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo eliminar la venta');
    }
    setEliminando(false);
  };

  const tasaBcv = Number(config?.tasa_bcv || 1);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Banner Ejecutivo de Bienvenida + Filtros */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 shadow-lg border border-slate-800">
        <div className="absolute right-0 top-0 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
              <Sparkles className="w-3.5 h-3.5" /> Panel Ejecutivo · {config?.nombre_empresa || 'La Chispa Speed 7'}
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              Resumen Financiero y Operativo
            </h2>
            <p className="text-xs text-slate-300">
              {ventasFiltradas.length} nota(s) de entrega aprobada(s) · {pctRecuperado}% de cartera
              cobrada
              {tasaBcv > 1 && ` · Ref. BCV: Bs ${(totalFacturado * tasaBcv).toLocaleString('es-VE', { maximumFractionDigits: 2 })}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={rangoFecha}
              onChange={(e) => setRangoFecha(e.target.value)}
              className="px-3 py-2 bg-slate-800/90 border border-slate-700 rounded-xl text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="todos">Todo el historial</option>
              <option value="hoy">Hoy</option>
              <option value="7dias">Últimos 7 días</option>
              <option value="mes">Este mes</option>
            </select>

            <select
              value={vendedorFiltro}
              onChange={(e) => setVendedorFiltro(e.target.value)}
              className="px-3 py-2 bg-slate-800/90 border border-slate-700 rounded-xl text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="todos">Todos los vendedores</option>
              {usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} {u.codigo_interno ? `(${u.codigo_interno})` : ''}
                </option>
              ))}
            </select>

            <button
              onClick={exportarCSV}
              disabled={ventasFiltradas.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-extrabold rounded-xl disabled:opacity-40 cursor-pointer transition"
            >
              <Download className="w-4 h-4" /> Exportar Excel
            </button>
          </div>
        </div>
      </div>

      {/* Centro de Alertas Accionables */}
      {(pedidosEnCola.length > 0 || cuentasVencidas > 0 || agotados > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {pedidosEnCola.length > 0 && (
            <button
              type="button"
              onClick={onIrACola}
              className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-left hover:shadow-md transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-500 text-slate-950">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                    {pedidosEnCola.length} pedido(s) en cola
                  </p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    Esperando aprobación para despachar
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            </button>
          )}

          {cuentasVencidas > 0 && (
            <button
              type="button"
              onClick={onIrACobranzas}
              className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-left hover:shadow-md transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-red-600 text-white">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-red-800 dark:text-red-200">
                    {cuentasVencidas} cuenta(s) vencida(s)
                  </p>
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    Clientes en mora / sin crédito
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            </button>
          )}

          {agotados > 0 && (
            <button
              type="button"
              onClick={onIrAInventario}
              className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 text-left hover:shadow-md transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-indigo-600 text-white">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                    {agotados} agotado(s) · {stockBajo} bajos
                  </p>
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-400">
                    Revisar reposición de almacén
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </button>
          )}
        </div>
      )}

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

      {/* 4 Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Facturado (Debe)
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3">
            ${totalFacturado.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{ventasFiltradas.length} ventas aprobadas</p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cobrado (Haber)
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-3">
            ${totalCobrado.toFixed(2)}
          </p>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${pctRecuperado}%` }} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Por Cobrar
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-3">
            ${totalPorCobrar.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {cuentasVencidas > 0 ? `${cuentasVencidas} factura(s) vencida(s)` : 'Sin facturas vencidas'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Por Pagar a Prov.
            </span>
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-3">
            ${deudaProveedores.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Almacén: {agotados} agot. · {stockBajo} bajos
          </p>
        </div>
      </div>

      {/* Gráficas + Top Repuestos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-500" /> Tendencia de Ventas ($)
            </h3>
            <span className="text-[11px] text-slate-400">Notas aprobadas por fecha</span>
          </div>
          <div className="h-64 w-full">
            {datosPorDia.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                <p className="text-sm">Sin datos en este rango</p>
                {onIrAPos && (
                  <button
                    type="button"
                    onClick={onIrAPos}
                    className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    + Crear primer pedido
                  </button>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={datosPorDia}>
                  <defs>
                    <linearGradient id="colorVentas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="fecha" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Facturado']}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#6366f1"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorVentas)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Top Repuestos */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4">
            Top 5 Repuestos Más Vendidos
          </h3>
          {topRepuestos.length === 0 ? (
            <p className="text-sm text-slate-400 text-center my-auto py-12">
              Sin ventas registradas aún.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {topRepuestos.map((item, i) => (
                <div key={i} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 text-xs font-extrabold flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {item.nombre}
                      </p>
                      {item.marca && <p className="text-[11px] text-slate-400">{item.marca}</p>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                      ${item.total.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-slate-500">{item.cantidad} uds</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Gráfica Vendido vs Cobrado por Vendedor */}
      {datosPorVendedor.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4">
            Rendimiento por Vendedor: Vendido vs. Cobrado ($)
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datosPorVendedor}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="nombre" stroke={axisColor} fontSize={12} />
                <YAxis stroke={axisColor} fontSize={12} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val, name) => [
                    `$${Number(val).toFixed(2)}`,
                    name === 'vendido' ? 'Vendido' : 'Cobrado',
                  ]}
                />
                <Bar dataKey="vendido" name="vendido" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="cobrado" name="cobrado" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Tabla de Notas de Entrega Aprobadas */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
            Notas de Entrega Aprobadas
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Imprime PDF o elimina registros
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-4 py-3">Doc / Fecha</th>
                <th className="px-4 py-3">Cliente / Vendedor</th>
                <th className="px-4 py-3">Productos</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {ventasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                    No hay ventas aprobadas para este filtro.
                  </td>
                </tr>
              ) : (
                ventasFiltradas.map((venta) => (
                  <tr key={venta.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <p className="font-mono text-xs text-indigo-600 dark:text-indigo-400 font-bold">
                        {venta.numero_documento || `NE-${String(venta.id).padStart(5, '0')}`}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(venta.fecha).toLocaleString('es-VE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {venta.clientes?.razon_social || 'Cliente General'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {venta.perfiles?.nombre || 'Usuario'} · {venta.metodo_pago || 'Efectivo'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {(venta.detalle_ventas || []).map((item) => (
                        <span
                          key={item.id}
                          className="inline-block bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs px-2 py-0.5 rounded-md mr-1.5 mb-1"
                        >
                          {item.productos?.nombre || 'Producto'} <strong>x{item.cantidad}</strong>
                        </span>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      ${Number(venta.total).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => imprimirDocumento({ venta, config })}
                          className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                          title="Imprimir Nota de Entrega"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVentaAEliminar(venta);
                            setDevolverStock(true);
                          }}
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                          title="Eliminar esta venta"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal confirmar eliminación */}
      {ventaAEliminar && (
        <div
          onClick={() => !eliminando && setVentaAEliminar(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-800 dark:text-white">
                Eliminar {ventaAEliminar.numero_documento || `Venta #${ventaAEliminar.id}`}
              </h4>
              <button
                onClick={() => !eliminando && setVentaAEliminar(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              Se eliminará permanentemente esta venta de{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                ${Number(ventaAEliminar.total).toFixed(2)}
              </strong>{' '}
              realizada por <strong>{ventaAEliminar.perfiles?.nombre || 'Usuario'}</strong>.
            </p>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={devolverStock}
                onChange={(e) => setDevolverStock(e.target.checked)}
                className="mt-0.5 rounded accent-indigo-600"
              />
              <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                <strong>Devolver productos al inventario:</strong> suma automáticamente las unidades
                de esta venta nuevamente al stock del almacén.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={eliminando}
                onClick={() => setVentaAEliminar(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={confirmarEliminacion}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}