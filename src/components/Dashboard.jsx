import { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { DollarSign, ShoppingBag, AlertTriangle, Users, Download } from 'lucide-react';

export default function Dashboard({ ventas, productos, usuarios }) {
  const [vendedorFiltro, setVendedorFiltro] = useState('todos');
  const [rangoFecha, setRangoFecha] = useState('todos');

  const vendedores = usuarios.filter((u) => u.rol === 'vendedor');

  const ventasFiltradas = useMemo(() => {
    const ahora = new Date();
    return ventas.filter((v) => {
      if (vendedorFiltro !== 'todos' && v.vendedor_id !== vendedorFiltro) return false;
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
  }, [ventas, vendedorFiltro, rangoFecha]);

  const totalFacturado = ventasFiltradas.reduce((acc, v) => acc + Number(v.total), 0);
  const agotados = productos.filter((p) => p.stock === 0).length;
  const stockBajo = productos.filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;

  const datosPorVendedor = useMemo(() => {
    const mapa = {};
    ventasFiltradas.forEach((v) => {
      const nombre = v.perfiles?.nombre || 'Usuario';
      const corto = nombre.split(' ')[0];
      if (!mapa[v.vendedor_id]) {
        mapa[v.vendedor_id] = { nombre: corto, total: 0 };
      }
      mapa[v.vendedor_id].total += Number(v.total);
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
      mapa[fechaCorta] = (mapa[fechaCorta] || 0) + Number(v.total);
    });
    return Object.entries(mapa).map(([fecha, total]) => ({
      fecha,
      total: Number(total.toFixed(2)),
    }));
  }, [ventasFiltradas]);

  const exportarCSV = () => {
    const encabezados = ['ID Venta', 'Fecha', 'Vendedor', 'Productos', 'Total ($)'];
    const filas = ventasFiltradas.map((v) => {
      const prods = (v.detalle_ventas || [])
        .map((d) => `${d.productos?.nombre || 'Producto'} x${d.cantidad}`)
        .join(' | ');
      return [
        v.id,
        new Date(v.fecha).toLocaleString('es-VE').replace(/,/g, ''),
        v.perfiles?.nombre || 'Usuario',
        `"${prods}"`,
        Number(v.total).toFixed(2),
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Panel de Control</h2>
          <p className="text-sm text-slate-500">
            Ventas sincronizadas en tiempo real y estado del almacén
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={rangoFecha}
            onChange={(e) => setRangoFecha(e.target.value)}
            className="px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="todos">Todo el historial</option>
            <option value="hoy">Hoy</option>
            <option value="7dias">Últimos 7 días</option>
            <option value="mes">Este mes</option>
          </select>

          <select
            value={vendedorFiltro}
            onChange={(e) => setVendedorFiltro(e.target.value)}
            className="px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="todos">Todos los vendedores</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>

          <button
            onClick={exportarCSV}
            disabled={ventasFiltradas.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:bg-slate-300 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* Tarjetas de métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total Facturado</span>
            <DollarSign className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">${totalFacturado.toFixed(2)}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Ventas Realizadas</span>
            <ShoppingBag className="w-5 h-5 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">{ventasFiltradas.length}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Vendedores Registrados</span>
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">{vendedores.length}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Alertas de Almacén</span>
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {agotados} <span className="text-xs font-normal text-red-600">agotados</span> · {stockBajo}{' '}
            <span className="text-xs font-normal text-amber-600">bajos</span>
          </p>
        </div>
      </div>

      {/* Gráficas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <h3 className="text-base font-semibold text-slate-800 mb-4">Ventas por Vendedor ($)</h3>
          <div className="h-64 w-full">
            {datosPorVendedor.length === 0 ? (
              <p className="text-sm text-slate-400 text-center pt-24">Sin datos en este rango</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosPorVendedor}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="nombre" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Total Vendido']} />
                  <Bar dataKey="total" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <h3 className="text-base font-semibold text-slate-800 mb-4">Ventas por Fecha ($)</h3>
          <div className="h-64 w-full">
            {datosPorDia.length === 0 ? (
              <p className="text-sm text-slate-400 text-center pt-24">Sin datos en este rango</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosPorDia}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="fecha" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Facturado']} />
                  <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Tabla detallada */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-800">Detalle de Ventas Registradas</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Fecha y Hora</th>
                <th className="px-5 py-3">Vendedor</th>
                <th className="px-5 py-3">Productos Vendidos</th>
                <th className="px-5 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ventasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-5 py-6 text-center text-slate-400">
                    No hay ventas registradas para este filtro.
                  </td>
                </tr>
              ) : (
                ventasFiltradas.map((venta) => (
                  <tr key={venta.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                      {new Date(venta.fecha).toLocaleString('es-VE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {venta.perfiles?.nombre || 'Usuario'}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {(venta.detalle_ventas || []).map((item) => (
                        <span
                          key={item.id}
                          className="inline-block bg-slate-100 text-slate-700 text-xs px-2 py-1 rounded-md mr-1.5 mb-1"
                        >
                          {item.productos?.nombre || 'Producto'} <strong>x{item.cantidad}</strong>
                        </span>
                      ))}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-emerald-700">
                      ${Number(venta.total).toFixed(2)}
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