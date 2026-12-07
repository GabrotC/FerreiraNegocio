import { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { DollarSign, ShoppingBag, Package, TrendingUp } from 'lucide-react';

export default function ResumenVendedor({ ventas, perfil, tema }) {
  const [rangoFecha, setRangoFecha] = useState('todos');

  const esOscuro = tema === 'dark';
  const gridColor = esOscuro ? '#1e293b' : '#e2e8f0';
  const axisColor = esOscuro ? '#94a3b8' : '#64748b';
  const tooltipStyle = esOscuro
    ? { backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', borderRadius: '0.75rem' }
    : { backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '0.75rem' };

  const misVentas = useMemo(() => {
    const ahora = new Date();
    return ventas.filter((v) => {
      if (v.vendedor_id !== perfil.id) return false;
      if (rangoFecha === 'todos') return true;

      const fechaVenta = new Date(v.fecha);
      if (rangoFecha === 'hoy') {
        return fechaVenta.toDateString() === ahora.toDateString();
      }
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
  }, [ventas, perfil.id, rangoFecha]);

  const totalVendido = misVentas.reduce((acc, v) => acc + Number(v.total), 0);
  const unidadesVendidas = misVentas.reduce(
    (acc, v) =>
      acc + (v.detalle_ventas || []).reduce((sum, item) => sum + Number(item.cantidad), 0),
    0
  );
  const promedioVenta = misVentas.length > 0 ? totalVendido / misVentas.length : 0;

  const datosPorDia = useMemo(() => {
    const mapa = {};
    [...misVentas].reverse().forEach((v) => {
      const fechaCorta = new Date(v.fecha).toLocaleDateString('es-VE', {
        day: '2-digit',
        month: 'short',
      });
      mapa[fechaCorta] = (mapa[fechaCorta] || 0) + Number(v.total);
    });
    return Object.entries(mapa).map(([fecha, total]) => ({
      fecha,
      total: Number(total.toFixed(2)),
    }));
  }, [misVentas]);

  const topProductos = useMemo(() => {
    const mapa = {};
    misVentas.forEach((v) => {
      (v.detalle_ventas || []).forEach((item) => {
        const nombre = item.productos?.nombre || 'Producto';
        const marca = item.productos?.marca || '';
        const clave = `${nombre}__${marca}`;
        if (!mapa[clave]) {
          mapa[clave] = { nombre, marca, cantidad: 0, total: 0 };
        }
        mapa[clave].cantidad += Number(item.cantidad);
        mapa[clave].total += Number(item.subtotal);
      });
    });
    return Object.values(mapa)
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 5);
  }, [misVentas]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Mi Resumen de Ventas
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Rendimiento personal de{' '}
            <strong className="text-indigo-600 dark:text-indigo-400">{perfil.nombre}</strong>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Vendido
            </span>
            <DollarSign className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            ${totalVendido.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Ventas Cerradas
            </span>
            <ShoppingBag className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            {misVentas.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Unidades Vendidas
            </span>
            <Package className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            {unidadesVendidas} uds
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Promedio por Venta
            </span>
            <TrendingUp className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            ${promedioVenta.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">
            Mis Ventas por Fecha ($)
          </h3>
          <div className="h-64 w-full">
            {datosPorDia.length === 0 ? (
              <p className="text-sm text-slate-400 text-center pt-24">
                Aún no tienes ventas en este periodo.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosPorDia}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="fecha" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Vendido']}
                  />
                  <Bar dataKey="total" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">
            Productos Más Vendidos por Mí
          </h3>
          {topProductos.length === 0 ? (
            <p className="text-sm text-slate-400 text-center pt-20">
              Sin productos vendidos en este periodo.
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

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            Historial de Mis Ventas
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Fecha y Hora</th>
                <th className="px-5 py-3">Productos Vendidos</th>
                <th className="px-5 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {misVentas.length === 0 ? (
                <tr>
                  <td colSpan="3" className="px-5 py-6 text-center text-slate-400">
                    No has registrado ventas en este periodo.
                  </td>
                </tr>
              ) : (
                misVentas.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {new Date(v.fecha).toLocaleString('es-VE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-5 py-3">
                      {(v.detalle_ventas || []).map((i) => (
                        <span
                          key={i.id}
                          className="inline-block mr-1.5 mb-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2 py-0.5 rounded text-xs"
                        >
                          {i.productos?.referencia ? `[${i.productos.referencia}] ` : ''}
                          {i.productos?.nombre || 'Producto'} <strong>x{i.cantidad}</strong>
                        </span>
                      ))}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                      ${Number(v.total).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}