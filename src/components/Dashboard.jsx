import { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  DollarSign, ShoppingBag, AlertTriangle, CheckCircle2, Download,
  Trash2, AlertCircle, X, Clock, Printer,
} from 'lucide-react';
import { imprimirDocumento } from '../lib/documentosPrint';

export default function Dashboard({
  ventas,
  productos,
  usuarios,
  config,
  onEliminarVenta,
  onIrACola,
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
  const agotados = productos.filter((p) => p.stock === 0).length;
  const stockBajo = productos.filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;

  const datosPorVendedor = useMemo(() => {
    const mapa = {};
    ventasFiltradas.forEach((v) => {
      const nombre = v.perfiles?.nombre || 'Usuario';
      const corto = nombre.split(' ')[0];
      if (!mapa[v.vendedor_id]) mapa[v.vendedor_id] = { nombre: corto, total: 0 };
      mapa[v.vendedor_id].total += Number(v.total || 0);
    });
    return Object.values(mapa).map((d) => ({ ...d, total: Number(d.total.toFixed(2)) }));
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

  return (
    <div className="space-y-6">
      {/* Aviso de pedidos esperando aprobación en Cola */}
      {pedidosEnCola.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 text-sm font-semibold">
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Tienes <strong>{pedidosEnCola.length}</strong> pedido(s) en cola esperando tu
              aprobación para despacho.
            </span>
          </div>
          {onIrACola && (
            <button
              type="button"
              onClick={onIrACola}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg cursor-pointer self-start sm:self-auto"
            >
              Revisar Cola de Pedidos
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Panel de Control</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ventas aprobadas sincronizadas en tiempo real y alertas del almacén
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={rangoFecha}
            onChange={(e) => setRangoFecha(e.target.value)}
            className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="todos">Todo el historial</option>
            <option value="hoy">Hoy</option>
            <option value="7dias">Últimos 7 días</option>
            <option value="mes">Este mes</option>
          </select>

          <select
            value={vendedorFiltro}
            onChange={(e) => setVendedorFiltro(e.target.value)}
            className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Exportar Excel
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

      {/* Tarjetas de métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Facturado (Debe)
            </span>
            <DollarSign className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            ${totalFacturado.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Cobrado (Haber)
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            ${totalCobrado.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Notas de Entrega
            </span>
            <ShoppingBag className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            {ventasFiltradas.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Alertas de Almacén
            </span>
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            {agotados}{' '}
            <span className="text-xs font-normal text-red-600 dark:text-red-400">agotados</span> ·{' '}
            {stockBajo}{' '}
            <span className="text-xs font-normal text-amber-600 dark:text-amber-400">bajos</span>
          </p>
        </div>
      </div>

      {/* Gráficas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">
            Ventas Aprobadas por Vendedor ($)
          </h3>
          <div className="h-64 w-full">
            {datosPorVendedor.length === 0 ? (
              <p className="text-sm text-slate-400 text-center pt-24">Sin datos en este rango</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosPorVendedor}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="nombre" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Total Vendido']}
                  />
                  <Bar dataKey="total" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">
            Ventas Aprobadas por Fecha ($)
          </h3>
          <div className="h-64 w-full">
            {datosPorDia.length === 0 ? (
              <p className="text-sm text-slate-400 text-center pt-24">Sin datos en este rango</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosPorDia}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="fecha" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Facturado']}
                  />
                  <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Tabla de Ventas Aprobadas */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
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
                  <td colSpan="5" className="px-5 py-6 text-center text-slate-400">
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
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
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