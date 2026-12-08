import { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import {
  DollarSign, CheckCircle2, Wallet, Clock, Printer,
} from 'lucide-react';
import { imprimirDocumento } from '../lib/documentosPrint';

export default function ResumenVendedor({ ventas, perfil, config, tema }) {
  const [rangoFecha, setRangoFecha] = useState('todos');

  const esOscuro = tema === 'dark';
  const gridColor = esOscuro ? '#1e293b' : '#e2e8f0';
  const axisColor = esOscuro ? '#94a3b8' : '#64748b';
  const tooltipStyle = esOscuro
    ? { backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', borderRadius: '0.75rem' }
    : { backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '0.75rem' };

  const misDocumentos = useMemo(
    () => ventas.filter((v) => v.vendedor_id === perfil.id),
    [ventas, perfil.id]
  );

  const enColaCount = misDocumentos.filter((v) => v.estado === 'en_cola').length;
  const presupuestosCount = misDocumentos.filter(
    (v) => v.tipo_documento === 'presupuesto' && v.estado === 'borrador'
  ).length;

  const misVentasAprobadas = useMemo(() => {
    const ahora = new Date();
    return misDocumentos.filter((v) => {
      if (v.estado !== 'aprobado') return false;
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
  }, [misDocumentos, rangoFecha]);

  const totalVendido = misVentasAprobadas.reduce((acc, v) => acc + Number(v.total || 0), 0);
  const totalCobrado = misVentasAprobadas.reduce((acc, v) => {
    const tot = Number(v.total || 0);
    return acc + (v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0));
  }, 0);
  const totalPorCobrar = Math.max(0, totalVendido - totalCobrado);

  const datosPorDia = useMemo(() => {
    const mapa = {};
    [...misVentasAprobadas].reverse().forEach((v) => {
      const fechaCorta = new Date(v.fecha).toLocaleDateString('es-VE', {
        day: '2-digit',
        month: 'short',
      });
      if (!mapa[fechaCorta]) mapa[fechaCorta] = { fecha: fechaCorta, vendido: 0, cobrado: 0 };
      const tot = Number(v.total || 0);
      const cob = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      mapa[fechaCorta].vendido += tot;
      mapa[fechaCorta].cobrado += cob;
    });
    return Object.values(mapa).map((d) => ({
      fecha: d.fecha,
      vendido: Number(d.vendido.toFixed(2)),
      cobrado: Number(d.cobrado.toFixed(2)),
    }));
  }, [misVentasAprobadas]);

  const topProductos = useMemo(() => {
    const mapa = {};
    misVentasAprobadas.forEach((v) => {
      (v.detalle_ventas || []).forEach((item) => {
        const nombre = item.productos?.nombre || 'Producto';
        const marca = item.productos?.marca || '';
        const clave = `${nombre}__${marca}`;
        if (!mapa[clave]) mapa[clave] = { nombre, marca, cantidad: 0, total: 0 };
        mapa[clave].cantidad += Number(item.cantidad);
        mapa[clave].total += Number(item.subtotal);
      });
    });
    return Object.values(mapa)
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 5);
  }, [misVentasAprobadas]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Mi Resumen: Vendido y Cobrado
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Vendedor:{' '}
            <strong className="text-indigo-600 dark:text-indigo-400">{perfil.nombre}</strong>
            {perfil.codigo_interno && (
              <span className="ml-2 font-mono text-xs px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold">
                {perfil.codigo_interno}
              </span>
            )}
          </p>
        </div>

        <select
          value={rangoFecha}
          onChange={(e) => setRangoFecha(e.target.value)}
          className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="todos">Todo mi historial</option>
          <option value="hoy">Hoy</option>
          <option value="7dias">Últimos 7 días</option>
          <option value="mes">Este mes</option>
        </select>
      </div>

      {/* Tarjetas: Vendido, Cobrado, Por Cobrar y Cola/Presupuestos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Vendido
            </span>
            <DollarSign className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            ${totalVendido.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{misVentasAprobadas.length} venta(s) aprobada(s)</p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Ya Cobrado (Haber)
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            ${totalCobrado.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {totalVendido > 0 ? `${((totalCobrado / totalVendido) * 100).toFixed(1)}% recuperado` : '0%'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Saldo por Cobrar
            </span>
            <Wallet className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-2">
            ${totalPorCobrar.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pendiente de clientes</p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              En Cola / Presupuestos
            </span>
            <Clock className="w-5 h-5 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            {enColaCount}{' '}
            <span className="text-xs font-normal text-amber-600 dark:text-amber-400">en cola</span>{' '}
            · {presupuestosCount}{' '}
            <span className="text-xs font-normal text-slate-500">presup.</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Esperando aprobación / borrador</p>
        </div>
      </div>

      {/* Gráfica comparativa Vendido vs Cobrado + Top productos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">
            Vendido vs. Cobrado por Fecha ($)
          </h3>
          <div className="h-64 w-full">
            {datosPorDia.length === 0 ? (
              <p className="text-sm text-slate-400 text-center pt-24">
                Sin ventas aprobadas en este periodo.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosPorDia}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="fecha" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val, name) => [
                      `$${Number(val).toFixed(2)}`,
                      name === 'vendido' ? 'Vendido' : 'Cobrado',
                    ]}
                  />
                  <Legend />
                  <Bar dataKey="vendido" name="Vendido" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="cobrado" name="Cobrado" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">
            Repuestos Más Vendidos por Mí
          </h3>
          {topProductos.length === 0 ? (
            <p className="text-sm text-slate-400 text-center pt-20">
              Sin repuestos vendidos en este periodo.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {topProductos.map((item, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {item.nombre}
                    </p>
                    {item.marca && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Marca: {item.marca}
                      </span>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-indigo-700 dark:text-indigo-400">
                      {item.cantidad} uds
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      ${item.total.toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Historial detallado */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            Mis Notas de Entrega Aprobadas
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-4 py-3">Doc / Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3 text-right">Vendido</th>
                <th className="px-4 py-3 text-right">Cobrado</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {misVentasAprobadas.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-6 text-center text-slate-400">
                    No tienes ventas aprobadas en este periodo.
                  </td>
                </tr>
              ) : (
                misVentasAprobadas.map((v) => {
                  const tot = Number(v.total || 0);
                  const cob = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
                  const sal = Math.max(0, tot - cob);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {v.numero_documento || `NE-${String(v.id).padStart(5, '0')}`}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(v.fecha).toLocaleDateString('es-VE')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {v.clientes?.razon_social || 'Cliente General'}
                        </p>
                        <p className="text-xs text-slate-500">{v.metodo_pago || 'Efectivo'}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                        ${tot.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        ${cob.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        <span className={sal > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                          ${sal.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => imprimirDocumento({ venta: v, config })}
                          className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                          title="Imprimir Nota de Entrega"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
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
  );
}