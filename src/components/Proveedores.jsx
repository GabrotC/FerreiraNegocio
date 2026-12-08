import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import {
  Truck, Plus, Trash2, CheckCircle2, AlertCircle, DollarSign, Wallet,
  PieChart as PieChartIcon, List, Calendar, Search, Download, X,
  PlusCircle, Receipt, Building2, Phone, Mail,
} from 'lucide-react';

const COLORES_TORTA = [
  '#6366f1', '#f59e0b', '#10b981', '#ef4444', '#3b82f6', '#ec4899', '#14b8a6', '#8b5cf6',
];

export default function Proveedores({
  proveedores,
  comprasProveedores,
  pagosProveedores,
  metodosPago,
  tema,
  onCrearProveedor,
  onEliminarProveedor,
  onCrearCompraProveedor,
  onEliminarCompraProveedor,
  onRegistrarPagoProveedor,
}) {
  const hoyISO = new Date().toISOString().slice(0, 10);
  const [subvista, setSubvista] = useState('compras'); // compras | pagos | directorio
  const [vistaGrafica, setVistaGrafica] = useState('torta'); // torta | lista
  const [filtroEstado, setFiltroEstado] = useState('pendientes'); // pendientes | pagadas | todas
  const [busqueda, setBusqueda] = useState('');

  // Formulario nuevo proveedor
  const [formProv, setFormProv] = useState({
    codigo_interno: '',
    nombre: '',
    rif: '',
    telefono: '',
    correo: '',
    contacto: '',
    notas: '',
  });

  // Formulario nueva compra a proveedor
  const [formCompra, setFormCompra] = useState({
    proveedor_id: '',
    numero_factura: '',
    descripcion: '',
    monto_total: '',
    pago_inicial: '0',
    pagado_completo: false,
    metodo_pago: 'Transferencia',
    referencia: '',
    fecha_compra: hoyISO,
    fecha_vencimiento: '',
  });

  // Modal registrar abono a proveedor
  const [compraAPagar, setCompraAPagar] = useState(null);
  const [montoPago, setMontoPago] = useState('');
  const [metodoPagoModal, setMetodoPagoModal] = useState('Transferencia');
  const [refPago, setRefPago] = useState('');
  const [fechaPago, setFechaPago] = useState(hoyISO);
  const [notasPago, setNotasPago] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const esOscuro = tema === 'dark';
  const tooltipStyle = esOscuro
    ? { backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', borderRadius: '0.75rem' }
    : { backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '0.75rem' };

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const metodosDisponibles = useMemo(() => {
    const lista = (metodosPago || []).filter((m) => m.activo !== false).map((m) => m.nombre);
    return lista.length > 0
      ? lista
      : ['Transferencia', 'Efectivo ($)', 'Zelle', 'Binance', 'Pago Móvil'];
  }, [metodosPago]);

  // Cálculos totales de compras y deudas
  const comprasEnriquecidas = useMemo(() => {
    const hoy = new Date(hoyISO).getTime();
    return (comprasProveedores || []).map((c) => {
      const total = Number(c.monto_total || 0);
      const pagado = Number(c.monto_pagado || 0);
      const deuda = Math.max(0, Number((total - pagado).toFixed(2)));
      const vencida =
        deuda > 0.01 && c.fecha_vencimiento && new Date(c.fecha_vencimiento).getTime() < hoy;
      return { ...c, total, pagado, deuda, vencida };
    });
  }, [comprasProveedores, hoyISO]);

  const totales = useMemo(() => {
    const comprado = comprasEnriquecidas.reduce((a, c) => a + c.total, 0);
    const pagado = comprasEnriquecidas.reduce((a, c) => a + c.pagado, 0);
    const deuda = comprasEnriquecidas.reduce((a, c) => a + c.deuda, 0);
    const vencidas = comprasEnriquecidas.filter((c) => c.vencida).length;
    return { comprado, pagado, deuda, vencidas };
  }, [comprasEnriquecidas]);

  // Resumen agrupado por proveedor (para gráfica de torta y vista en lista)
  const resumenPorProveedor = useMemo(() => {
    const mapa = {};
    (proveedores || []).forEach((p) => {
      mapa[p.id] = {
        id: p.id,
        nombre: p.nombre,
        codigo: p.codigo_interno,
        comprado: 0,
        pagado: 0,
        deuda: 0,
        compras: 0,
      };
    });

    comprasEnriquecidas.forEach((c) => {
      const pid = c.proveedor_id;
      if (!mapa[pid]) {
        mapa[pid] = {
          id: pid,
          nombre: c.proveedores?.nombre || 'Proveedor',
          codigo: c.proveedores?.codigo_interno || '',
          comprado: 0,
          pagado: 0,
          deuda: 0,
          compras: 0,
        };
      }
      mapa[pid].comprado += c.total;
      mapa[pid].pagado += c.pagado;
      mapa[pid].deuda += c.deuda;
      mapa[pid].compras += 1;
    });

    return Object.values(mapa).sort((a, b) => b.deuda - a.deuda || b.comprado - a.comprado);
  }, [proveedores, comprasEnriquecidas]);

  const datosTortaEstado = useMemo(() => {
    if (totales.comprado <= 0) return [];
    return [
      { name: 'Pagado', value: Number(totales.pagado.toFixed(2)), color: '#10b981' },
      { name: 'Por Pagar (Deuda)', value: Number(totales.deuda.toFixed(2)), color: '#ef4444' },
    ].filter((d) => d.value > 0);
  }, [totales]);

  const datosTortaProveedores = useMemo(() => {
    const conDeuda = resumenPorProveedor.filter((p) => p.deuda > 0.01);
    const base = conDeuda.length > 0 ? conDeuda : resumenPorProveedor.filter((p) => p.comprado > 0);
    return base.map((p, i) => ({
      name: p.nombre,
      value: Number((conDeuda.length > 0 ? p.deuda : p.comprado).toFixed(2)),
      color: COLORES_TORTA[i % COLORES_TORTA.length],
    }));
  }, [resumenPorProveedor]);

  const q = busqueda.trim().toLowerCase();

  const comprasFiltradas = useMemo(() => {
    return comprasEnriquecidas.filter((c) => {
      if (filtroEstado === 'pendientes' && c.deuda <= 0.01) return false;
      if (filtroEstado === 'pagadas' && c.deuda > 0.01) return false;
      if (!q) return true;
      return (
        (c.proveedores?.nombre || '').toLowerCase().includes(q) ||
        (c.numero_factura || '').toLowerCase().includes(q) ||
        (c.descripcion || '').toLowerCase().includes(q)
      );
    });
  }, [comprasEnriquecidas, filtroEstado, q]);

  const handleCrearProveedor = async (e) => {
    e.preventDefault();
    if (!formProv.nombre.trim() || guardando) return;
    setGuardando(true);
    const res = await onCrearProveedor({
      codigo_interno: formProv.codigo_interno.trim().toUpperCase(),
      nombre: formProv.nombre.trim(),
      rif: formProv.rif.trim().toUpperCase(),
      telefono: formProv.telefono.trim(),
      correo: formProv.correo.trim().toLowerCase(),
      contacto: formProv.contacto.trim(),
      notas: formProv.notas.trim(),
    });
    if (res?.ok) {
      mostrarAviso('ok', `Proveedor "${formProv.nombre.trim()}" registrado.`);
      setFormProv({
        codigo_interno: '',
        nombre: '',
        rif: '',
        telefono: '',
        correo: '',
        contacto: '',
        notas: '',
      });
    } else {
      mostrarAviso('error', res?.error || 'Error al registrar proveedor');
    }
    setGuardando(false);
  };

  const handleCrearCompra = async (e) => {
    e.preventDefault();
    if (!formCompra.proveedor_id || !formCompra.descripcion.trim() || !formCompra.monto_total || guardando)
      return;

    const total = parseFloat(formCompra.monto_total);
    if (isNaN(total) || total <= 0) {
      mostrarAviso('error', 'Ingresa un monto válido mayor a 0.');
      return;
    }

    const pagoInicial = formCompra.pagado_completo
      ? total
      : Math.min(total, Math.max(0, parseFloat(formCompra.pago_inicial || '0') || 0));

    setGuardando(true);
    const res = await onCrearCompraProveedor({
      proveedor_id: Number(formCompra.proveedor_id),
      numero_factura: formCompra.numero_factura.trim().toUpperCase(),
      descripcion: formCompra.descripcion.trim(),
      monto_total: total,
      fecha_compra: formCompra.fecha_compra || hoyISO,
      fecha_vencimiento: formCompra.fecha_vencimiento || null,
      pago_inicial: pagoInicial,
      metodo_pago: formCompra.metodo_pago,
      referencia: formCompra.referencia.trim(),
    });

    if (res?.ok) {
      mostrarAviso('ok', 'Compra a proveedor registrada correctamente.');
      setFormCompra({
        proveedor_id: formCompra.proveedor_id,
        numero_factura: '',
        descripcion: '',
        monto_total: '',
        pago_inicial: '0',
        pagado_completo: false,
        metodo_pago: 'Transferencia',
        referencia: '',
        fecha_compra: hoyISO,
        fecha_vencimiento: '',
      });
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar la compra');
    }
    setGuardando(false);
  };

  const abrirModalPago = (compra) => {
    setCompraAPagar(compra);
    setMontoPago(compra.deuda.toFixed(2));
    setMetodoPagoModal(metodosDisponibles[0] || 'Transferencia');
    setRefPago('');
    setFechaPago(hoyISO);
    setNotasPago('');
  };

  const handleConfirmarPago = async (e) => {
    e.preventDefault();
    if (!compraAPagar || guardando) return;
    const monto = parseFloat(montoPago);
    if (isNaN(monto) || monto <= 0) return;

    setGuardando(true);
    const res = await onRegistrarPagoProveedor({
      compraId: compraAPagar.id,
      monto,
      metodoPago: metodoPagoModal,
      referencia: refPago.trim(),
      fechaPago,
      notas: notasPago.trim(),
    });

    if (res?.ok) {
      mostrarAviso('ok', `Pago de $${monto.toFixed(2)} registrado al proveedor.`);
      setCompraAPagar(null);
    } else {
      mostrarAviso('error', res?.error || 'Error registrando el pago');
    }
    setGuardando(false);
  };

  const exportarExcelProveedores = () => {
    const filas = comprasEnriquecidas.map((c) => ({
      Fecha: c.fecha_compra,
      Proveedor: c.proveedores?.nombre || 'Proveedor',
      Factura: c.numero_factura || '—',
      'Descripción de Compra': c.descripcion,
      Vencimiento: c.fecha_vencimiento || '—',
      'Total ($)': Number(c.total.toFixed(2)),
      'Pagado ($)': Number(c.pagado.toFixed(2)),
      'Debe ($)': Number(c.deuda.toFixed(2)),
      Estado: c.deuda <= 0.01 ? 'Pagado' : c.vencida ? 'Vencida' : 'Pendiente',
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'CuentasPorPagar');
    XLSX.writeFile(wb, `proveedores_cuentas_por_pagar_${hoyISO}.xlsx`);
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Proveedores y Cuentas por Pagar
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control de compras de mercancía, abonos realizados, fechas de pago y balances con
            gráfica en torta o lista
          </p>
        </div>

        <button
          type="button"
          onClick={exportarExcelProveedores}
          disabled={comprasEnriquecidas.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 disabled:bg-slate-400 cursor-pointer self-start lg:self-auto"
        >
          <Download className="w-4 h-4" /> Exportar Excel
        </button>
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

      {/* Tarjetas de resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Comprado
            </span>
            <DollarSign className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            ${totales.comprado.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Pagado
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            ${totales.pagado.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Saldo por Pagar (Deuda)
            </span>
            <Wallet className="w-5 h-5 text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-2">
            ${totales.deuda.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Proveedores / Vencidas
            </span>
            <Truck className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            {(proveedores || []).length}{' '}
            <span className="text-xs font-normal text-slate-500">prov.</span> ·{' '}
            <span className={totales.vencidas > 0 ? 'text-red-500' : 'text-emerald-500'}>
              {totales.vencidas}
            </span>{' '}
            <span className="text-xs font-normal text-slate-500">venc.</span>
          </p>
        </div>
      </div>

      {/* Gráfica en Torta o Lista */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
            Balance con Proveedores
          </h3>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 self-start">
            <button
              type="button"
              onClick={() => setVistaGrafica('torta')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                vistaGrafica === 'torta'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" /> Gráfica en Torta
            </button>
            <button
              type="button"
              onClick={() => setVistaGrafica('lista')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                vistaGrafica === 'lista'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Vista en Lista
            </button>
          </div>
        </div>

        {vistaGrafica === 'torta' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 text-center mb-2">
                Pagado vs. Por Pagar ($)
              </p>
              <div className="h-60 w-full">
                {datosTortaEstado.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center pt-24">
                    Registra tu primera compra para ver la gráfica.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={datosTortaEstado}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {datosTortaEstado.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Monto']}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 text-center mb-2">
                {totales.deuda > 0 ? 'Deuda Pendiente por Proveedor ($)' : 'Compras por Proveedor ($)'}
              </p>
              <div className="h-60 w-full">
                {datosTortaProveedores.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center pt-24">Sin datos todavía.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={datosTortaProveedores}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {datosTortaProveedores.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Monto']}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {resumenPorProveedor.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">
                No hay proveedores registrados todavía.
              </p>
            ) : (
              resumenPorProveedor.map((p) => {
                const pctPagado = p.comprado > 0 ? Math.round((p.pagado / p.comprado) * 100) : 100;
                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex flex-wrap justify-between items-center gap-2 text-sm">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {p.codigo ? `[${p.codigo}] ` : ''}
                        {p.nombre}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({p.compras} compra{p.compras === 1 ? '' : 's'})
                        </span>
                      </span>
                      <div className="flex items-center gap-4 text-xs">
                        <span>
                          Total: <strong>${p.comprado.toFixed(2)}</strong>
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Pagado: <strong>${p.pagado.toFixed(2)}</strong>
                        </span>
                        <span className="text-rose-600 dark:text-rose-400">
                          Debe: <strong>${p.deuda.toFixed(2)}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-2 rounded-full transition-all"
                        style={{ width: `${pctPagado}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Subvistas */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'compras', label: `Compras y Deudas (${comprasEnriquecidas.length})`, icon: Receipt },
          { id: 'pagos', label: `Historial de Pagos (${(pagosProveedores || []).length})`, icon: Calendar },
          { id: 'directorio', label: `Directorio de Proveedores (${(proveedores || []).length})`, icon: Building2 },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubvista(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                subvista === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUBVISTA 1: COMPRAS Y DEUDAS */}
      {subvista === 'compras' && (
        <div className="space-y-5">
          {/* Registrar nueva compra */}
          <form
            onSubmit={handleCrearCompra}
            className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-indigo-500" /> Registrar Compra a Proveedor
              </h3>
              {(proveedores || []).length === 0 && (
                <button
                  type="button"
                  onClick={() => setSubvista('directorio')}
                  className="text-xs font-bold text-amber-600 dark:text-amber-400 underline cursor-pointer"
                >
                  Primero registra un proveedor →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Proveedor *
                </label>
                <select
                  required
                  value={formCompra.proveedor_id}
                  onChange={(e) => setFormCompra({ ...formCompra, proveedor_id: e.target.value })}
                  className={inputBase}
                >
                  <option value="">-- Seleccionar proveedor --</option>
                  {(proveedores || []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.codigo_interno ? `[${p.codigo_interno}] ` : ''}
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  N° Factura / Nota
                </label>
                <input
                  type="text"
                  placeholder="Ej: FAC-2091"
                  value={formCompra.numero_factura}
                  onChange={(e) => setFormCompra({ ...formCompra, numero_factura: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Monto Total ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={formCompra.monto_total}
                  onChange={(e) => setFormCompra({ ...formCompra, monto_total: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Fecha Compra
                </label>
                <input
                  type="date"
                  value={formCompra.fecha_compra}
                  onChange={(e) => setFormCompra({ ...formCompra, fecha_compra: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Fecha Límite Pago
                </label>
                <input
                  type="date"
                  value={formCompra.fecha_vencimiento}
                  onChange={(e) =>
                    setFormCompra({ ...formCompra, fecha_vencimiento: e.target.value })
                  }
                  className={inputBase}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-6 gap-3 items-end">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Qué se compró (Descripción) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: 40 bujías NGK, 12 litros aceite Motul 10W-30..."
                  value={formCompra.descripcion}
                  onChange={(e) => setFormCompra({ ...formCompra, descripcion: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formCompra.pagado_completo}
                    onChange={(e) =>
                      setFormCompra({ ...formCompra, pagado_completo: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  ¿Pagado completo?
                </label>
                {!formCompra.pagado_completo && (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Abono inicial ($)"
                    value={formCompra.pago_inicial}
                    onChange={(e) => setFormCompra({ ...formCompra, pago_inicial: e.target.value })}
                    className={inputBase}
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Método (si abonó)
                </label>
                <select
                  value={formCompra.metodo_pago}
                  onChange={(e) => setFormCompra({ ...formCompra, metodo_pago: e.target.value })}
                  className={inputBase}
                >
                  {metodosDisponibles.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Ref. de pago
                </label>
                <input
                  type="text"
                  placeholder="Opcional"
                  value={formCompra.referencia}
                  onChange={(e) => setFormCompra({ ...formCompra, referencia: e.target.value })}
                  className={inputBase}
                />
              </div>

              <button
                type="submit"
                disabled={guardando}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Registrar Compra
              </button>
            </div>
          </form>

          {/* Filtros de tabla de compras */}
          <div className="flex flex-col md:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Buscar por proveedor, factura o mercancía..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm"
              />
            </div>

            <div className="flex gap-2">
              {[
                { id: 'pendientes', label: 'Por Pagar' },
                { id: 'pagadas', label: 'Pagadas Completas' },
                { id: 'todas', label: 'Todas' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroEstado(f.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    filtroEstado === f.id
                      ? 'bg-slate-800 dark:bg-amber-500 text-white dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tabla de compras */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Fecha / Factura</th>
                    <th className="px-4 py-3">Proveedor y Compra</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Pagado</th>
                    <th className="px-4 py-3 text-right">Debe</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {comprasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-5 py-8 text-center text-slate-400">
                        No hay compras registradas en esta vista.
                      </td>
                    </tr>
                  ) : (
                    comprasFiltradas.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="px-4 py-3 whitespace-nowrap text-xs">
                          <p className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {c.numero_factura || `CMP-${c.id}`}
                          </p>
                          <p className="text-slate-500">{c.fecha_compra}</p>
                          {c.fecha_vencimiento && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400">
                              Vence: {c.fecha_vencimiento}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {c.proveedores?.nombre || 'Proveedor'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {c.descripcion}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                          ${c.total.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          ${c.pagado.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                          <span className={c.deuda > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                            ${c.deuda.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {c.deuda <= 0.01 ? (
                            <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full">
                              Pagado
                            </span>
                          ) : c.vencida ? (
                            <span className="px-2.5 py-0.5 text-xs font-bold bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 rounded-full">
                              Vencida
                            </span>
                          ) : c.pagado > 0 ? (
                            <span className="px-2.5 py-0.5 text-xs font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 rounded-full">
                              Abono parcial
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 text-xs font-semibold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-full">
                              Pendiente
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {c.deuda > 0.01 && (
                              <button
                                type="button"
                                onClick={() => abrirModalPago(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <PlusCircle className="w-3.5 h-3.5" /> Pagar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm('¿Eliminar esta compra y sus pagos asociados?')) {
                                  onEliminarCompraProveedor(c.id);
                                }
                              }}
                              className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                              title="Eliminar compra"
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
        </div>
      )}

      {/* SUBVISTA 2: HISTORIAL DE PAGOS REALIZADOS */}
      {subvista === 'pagos' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-5 py-3">Fecha de Pago</th>
                  <th className="px-5 py-3">Proveedor</th>
                  <th className="px-5 py-3">Factura / Compra</th>
                  <th className="px-5 py-3">Método / Ref.</th>
                  <th className="px-5 py-3">Notas</th>
                  <th className="px-5 py-3 text-right">Monto Pagado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(pagosProveedores || []).length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-5 py-8 text-center text-slate-400">
                      Aún no se han registrado pagos a proveedores.
                    </td>
                  </tr>
                ) : (
                  pagosProveedores.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {p.fecha_pago}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-100">
                        {p.proveedores?.nombre || 'Proveedor'}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          {p.compras_proveedores?.numero_factura || `CMP-${p.compra_id}`}
                        </span>{' '}
                        {p.compras_proveedores?.descripcion ? `— ${p.compras_proveedores.descripcion}` : ''}
                      </td>
                      <td className="px-5 py-3 text-xs">
                        <strong>{p.metodo_pago}</strong>
                        {p.referencia && <span className="text-slate-500"> · {p.referencia}</span>}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">{p.notas || '—'}</td>
                      <td className="px-5 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        ${Number(p.monto).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVISTA 3: DIRECTORIO DE PROVEEDORES */}
      {subvista === 'directorio' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCrearProveedor}
            className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
          >
            <h3 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Truck className="w-5 h-5 text-indigo-500" /> Registrar Nuevo Proveedor
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <input
                type="text"
                placeholder="Código (ej: PROV-01)"
                value={formProv.codigo_interno}
                onChange={(e) => setFormProv({ ...formProv, codigo_interno: e.target.value })}
                className={inputBase}
              />
              <input
                type="text"
                required
                placeholder="Nombre / Razón Social *"
                value={formProv.nombre}
                onChange={(e) => setFormProv({ ...formProv, nombre: e.target.value })}
                className={`lg:col-span-2 ${inputBase}`}
              />
              <input
                type="text"
                placeholder="RIF"
                value={formProv.rif}
                onChange={(e) => setFormProv({ ...formProv, rif: e.target.value })}
                className={inputBase}
              />
              <input
                type="text"
                placeholder="Teléfono"
                value={formProv.telefono}
                onChange={(e) => setFormProv({ ...formProv, telefono: e.target.value })}
                className={inputBase}
              />
              <input
                type="text"
                placeholder="Persona de contacto"
                value={formProv.contacto}
                onChange={(e) => setFormProv({ ...formProv, contacto: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="email"
                placeholder="Correo electrónico"
                value={formProv.correo}
                onChange={(e) => setFormProv({ ...formProv, correo: e.target.value })}
                className={inputBase}
              />
              <input
                type="text"
                placeholder="Notas (datos bancarios, marcas que distribuye, días de crédito...)"
                value={formProv.notas}
                onChange={(e) => setFormProv({ ...formProv, notas: e.target.value })}
                className={`sm:col-span-2 ${inputBase}`}
              />
              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Guardar Proveedor
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(proveedores || []).length === 0 ? (
              <div className="col-span-full bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
                No hay proveedores registrados todavía.
              </div>
            ) : (
              proveedores.map((p) => {
                const resumen = resumenPorProveedor.find((r) => r.id === p.id) || {
                  comprado: 0,
                  pagado: 0,
                  deuda: 0,
                };
                return (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            {p.codigo_interno && (
                              <span className="font-mono text-[11px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                                {p.codigo_interno}
                              </span>
                            )}
                            {p.rif && (
                              <span className="font-mono text-[11px] bg-slate-800 text-white px-1.5 py-0.5 rounded">
                                {p.rif}
                              </span>
                            )}
                          </div>
                          <h4 className="font-bold text-slate-800 dark:text-white mt-1">
                            {p.nombre}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`¿Desactivar al proveedor "${p.nombre}"?`)) {
                              onEliminarProveedor(p.id);
                            }
                          }}
                          className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                        {p.contacto && <p>Contacto: {p.contacto}</p>}
                        {p.telefono && (
                          <p className="flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {p.telefono}
                          </p>
                        )}
                        {p.correo && (
                          <p className="flex items-center gap-1">
                            <Mail className="w-3 h-3" /> {p.correo}
                          </p>
                        )}
                        {p.notas && <p className="italic pt-1">{p.notas}</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-center text-[11px]">
                      <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-800">
                        <p className="text-slate-500">Comprado</p>
                        <p className="font-bold">${resumen.comprado.toFixed(2)}</p>
                      </div>
                      <div className="p-1.5 rounded bg-emerald-50 dark:bg-emerald-950/50">
                        <p className="text-emerald-700 dark:text-emerald-300">Pagado</p>
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          ${resumen.pagado.toFixed(2)}
                        </p>
                      </div>
                      <div className="p-1.5 rounded bg-rose-50 dark:bg-rose-950/50">
                        <p className="text-rose-600 dark:text-rose-400">Debe</p>
                        <p className="font-bold text-rose-700 dark:text-rose-300">
                          ${resumen.deuda.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Modal Registrar Pago a Proveedor */}
      {compraAPagar && (
        <div
          onClick={() => !guardando && setCompraAPagar(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarPago}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-lg text-slate-800 dark:text-white">
                  Registrar Pago a Proveedor
                </h4>
                <p className="text-xs text-slate-500">
                  {compraAPagar.proveedores?.nombre || 'Proveedor'} ·{' '}
                  {compraAPagar.numero_factura || `CMP-${compraAPagar.id}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompraAPagar(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                <p className="text-slate-500">Total</p>
                <p className="font-bold">${compraAPagar.total.toFixed(2)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50">
                <p className="text-emerald-700 dark:text-emerald-300">Pagado</p>
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  ${compraAPagar.pagado.toFixed(2)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50">
                <p className="text-rose-600 dark:text-rose-400">Deuda</p>
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  ${compraAPagar.deuda.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Monto a pagar ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={compraAPagar.deuda}
                    required
                    value={montoPago}
                    onChange={(e) => setMontoPago(e.target.value)}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Fecha del pago *
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaPago}
                    onChange={(e) => setFechaPago(e.target.value)}
                    className={inputBase}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Método de Pago
                </label>
                <select
                  value={metodoPagoModal}
                  onChange={(e) => setMetodoPagoModal(e.target.value)}
                  className={inputBase}
                >
                  {metodosDisponibles.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Referencia / Comprobante
                </label>
                <input
                  type="text"
                  placeholder="Ej: Transferencia Banesco #98412"
                  value={refPago}
                  onChange={(e) => setRefPago(e.target.value)}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  placeholder="Observación opcional"
                  value={notasPago}
                  onChange={(e) => setNotasPago(e.target.value)}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setCompraAPagar(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Guardando...' : 'Confirmar Pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}