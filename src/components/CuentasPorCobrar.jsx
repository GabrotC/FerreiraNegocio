import { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Wallet, AlertTriangle, CheckCircle2, AlertCircle, Search, PlusCircle,
  Clock, Ban, Download, X, Receipt, ArrowDownRight, ArrowUpRight, Users,
  Upload, Image as ImageIcon, Eye, ExternalLink, FileText,
} from 'lucide-react';

export default function CuentasPorCobrar({
  esAdmin,
  ventas,
  pagosClientes,
  clientes,
  metodosPago,
  onRegistrarAbono,
}) {
  const [subvista, setSubvista] = useState('cuentas');
  const [filtroEstado, setFiltroEstado] = useState('pendientes');
  const [busqueda, setBusqueda] = useState('');

  const [ventaACobrar, setVentaACobrar] = useState(null);
  const [montoAbono, setMontoAbono] = useState('');
  const [metodoAbono, setMetodoAbono] = useState('Pago Móvil');
  const [refAbono, setRefAbono] = useState('');
  const [notasAbono, setNotasAbono] = useState('');
  const [archivoComprobante, setArchivoComprobante] = useState(null);
  const [previewComprobante, setPreviewComprobante] = useState('');
  const inputComprobanteRef = useRef(null);

  const [comprobanteAmpliado, setComprobanteAmpliado] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const metodosActivos = useMemo(() => {
    const activos = (metodosPago || []).filter((m) => m.activo !== false).map((m) => m.nombre);
    return activos.length > 0
      ? activos
      : ['Pago Móvil', 'Punto de Venta', 'Efectivo ($)', 'Zelle', 'Transferencia', 'Binance'];
  }, [metodosPago]);

  const cuentasEnriquecidas = useMemo(() => {
    const ahora = Date.now();
    return (ventas || [])
      .filter((v) => v.estado === 'aprobado')
      .map((v) => {
        const debe = Number(v.total || 0);
        const haber = v.estado_pago === 'pagado' ? debe : Number(v.monto_pagado || 0);
        const saldo = Math.max(0, Number((debe - haber).toFixed(2)));

        const fechaBase = new Date(v.fecha_aprobacion || v.fecha).getTime();
        const diasSinPagar =
          saldo > 0.01 ? Math.max(0, Math.floor((ahora - fechaBase) / 86400000)) : 0;

        let diasMora = 0;
        let diasRestantes = null;
        if (v.fecha_vencimiento && saldo > 0.01) {
          const diff = Math.floor((ahora - new Date(v.fecha_vencimiento).getTime()) / 86400000);
          if (diff > 0) diasMora = diff;
          else diasRestantes = Math.abs(diff);
        }

        const vencida = saldo > 0.01 && diasMora > 0;
        return {
          ...v,
          debe,
          haber,
          saldo,
          diasSinPagar,
          diasMora,
          diasRestantes,
          vencida,
        };
      });
  }, [ventas]);

  const totales = useMemo(() => {
    const debe = cuentasEnriquecidas.reduce((a, c) => a + c.debe, 0);
    const haber = cuentasEnriquecidas.reduce((a, c) => a + c.haber, 0);
    const saldo = cuentasEnriquecidas.reduce((a, c) => a + c.saldo, 0);
    const vencidas = cuentasEnriquecidas.filter((c) => c.vencida);
    const montoVencido = vencidas.reduce((a, c) => a + c.saldo, 0);
    return { debe, haber, saldo, cantVencidas: vencidas.length, montoVencido };
  }, [cuentasEnriquecidas]);

  const resumenPorCliente = useMemo(() => {
    const mapa = {};
    (clientes || []).forEach((c) => {
      mapa[c.id] = {
        cliente: c,
        debe: 0,
        haber: 0,
        saldo: 0,
        pendientes: 0,
        vencidas: 0,
        maxDiasSinPagar: 0,
        maxDiasMora: 0,
      };
    });

    cuentasEnriquecidas.forEach((v) => {
      const key = v.cliente_id || 'sin_cliente';
      if (!mapa[key]) {
        mapa[key] = {
          cliente: v.clientes || {
            id: 'sin_cliente',
            codigo_interno: 'S/C',
            razon_social: 'Cliente General / Mostrador',
            zona: '',
            limite_credito: 0,
          },
          debe: 0,
          haber: 0,
          saldo: 0,
          pendientes: 0,
          vencidas: 0,
          maxDiasSinPagar: 0,
          maxDiasMora: 0,
        };
      }
      mapa[key].debe += v.debe;
      mapa[key].haber += v.haber;
      mapa[key].saldo += v.saldo;
      if (v.saldo > 0.01) {
        mapa[key].pendientes += 1;
        mapa[key].maxDiasSinPagar = Math.max(mapa[key].maxDiasSinPagar, v.diasSinPagar);
      }
      if (v.vencida) {
        mapa[key].vencidas += 1;
        mapa[key].maxDiasMora = Math.max(mapa[key].maxDiasMora, v.diasMora);
      }
    });

    return Object.values(mapa)
      .map((item) => {
        const limite = Number(item.cliente?.limite_credito || 0);
        const sinCredito =
          item.vencidas > 0 ||
          (limite > 0 && item.saldo >= limite) ||
          (limite === 0 && item.saldo > 0);
        const motivoBloqueo =
          item.vencidas > 0
            ? `Mora vencida (${item.maxDiasMora}d)`
            : limite > 0 && item.saldo >= limite
              ? 'Límite de crédito agotado'
              : limite === 0
                ? 'Sin línea de crédito'
                : '';
        return { ...item, limite, sinCredito, motivoBloqueo };
      })
      .filter((i) => i.debe > 0 || i.saldo > 0)
      .sort((a, b) => b.saldo - a.saldo);
  }, [cuentasEnriquecidas, clientes]);

  const clientesSinCredito = resumenPorCliente.filter((c) => c.sinCredito && c.saldo > 0.01);

  const q = busqueda.trim().toLowerCase();
  const cuentasFiltradas = useMemo(() => {
    return cuentasEnriquecidas.filter((c) => {
      if (filtroEstado === 'pendientes' && c.saldo <= 0.01) return false;
      if (filtroEstado === 'vencidas' && !c.vencida) return false;
      if (filtroEstado === 'pagadas' && c.saldo > 0.01) return false;

      if (!q) return true;
      return (
        (c.numero_documento || '').toLowerCase().includes(q) ||
        (c.clientes?.razon_social || '').toLowerCase().includes(q) ||
        (c.clientes?.codigo_interno || '').toLowerCase().includes(q) ||
        (c.perfiles?.nombre || '').toLowerCase().includes(q) ||
        (c.metodo_pago || '').toLowerCase().includes(q)
      );
    });
  }, [cuentasEnriquecidas, filtroEstado, q]);

  const limpiarComprobante = () => {
    if (previewComprobante && previewComprobante.startsWith('blob:')) {
      URL.revokeObjectURL(previewComprobante);
    }
    setArchivoComprobante(null);
    setPreviewComprobante('');
    if (inputComprobanteRef.current) inputComprobanteRef.current.value = '';
  };

  const cerrarModalCobro = () => {
    limpiarComprobante();
    setVentaACobrar(null);
  };

  const abrirModalCobro = (cuenta) => {
    limpiarComprobante();
    setVentaACobrar(cuenta);
    setMontoAbono(cuenta.saldo.toFixed(2));
    setMetodoAbono(
      metodosActivos.find((m) => m.toLowerCase().includes('pago')) ||
        metodosActivos[0] ||
        'Pago Móvil'
    );
    setRefAbono('');
    setNotasAbono('');
  };

  const handleSeleccionarComprobante = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      mostrarAviso('error', 'El capture o archivo supera los 6 MB.');
      return;
    }
    if (previewComprobante && previewComprobante.startsWith('blob:')) {
      URL.revokeObjectURL(previewComprobante);
    }
    setArchivoComprobante(file);
    setPreviewComprobante(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
  };

  const handleConfirmarAbono = async (e) => {
    e.preventDefault();
    if (!ventaACobrar || guardando) return;
    const monto = parseFloat(montoAbono);
    if (isNaN(monto) || monto <= 0) {
      mostrarAviso('error', 'Ingresa un monto válido mayor a 0.');
      return;
    }

    setGuardando(true);
    const res = await onRegistrarAbono({
      ventaId: ventaACobrar.id,
      monto,
      metodoPago: metodoAbono,
      referencia: refAbono.trim(),
      notas: notasAbono.trim(),
      archivoComprobante,
    });

    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Cobro de $${monto.toFixed(2)} registrado en el Haber${archivoComprobante ? ' con capture adjunto' : ''}.`
      );
      cerrarModalCobro();
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar el abono');
    }
    setGuardando(false);
  };

  const exportarExcelCxC = () => {
    const filas = cuentasFiltradas.map((c) => ({
      Documento: c.numero_documento || `#${c.id}`,
      Fecha: new Date(c.fecha).toLocaleDateString('es-VE'),
      'Código Cliente': c.clientes?.codigo_interno || '',
      Cliente: c.clientes?.razon_social || 'Cliente General',
      Vendedor: c.perfiles?.nombre || '',
      Condición: c.condicion_pago === 'credito' ? `Crédito (${c.dias_credito}d)` : 'Contado',
      'Días sin pagar': c.diasSinPagar,
      'Días de mora': c.diasMora,
      'Debe ($)': Number(c.debe.toFixed(2)),
      'Haber / Cobrado ($)': Number(c.haber.toFixed(2)),
      'Saldo Pendiente ($)': Number(c.saldo.toFixed(2)),
      Estado: c.saldo <= 0.01 ? 'Pagado' : c.vencida ? 'Vencida' : 'Por Cobrar',
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'CuentasPorCobrar');
    XLSX.writeFile(wb, `cuentas_por_cobrar_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const esPdfUrl = (url) => /\.pdf($|\?)/i.test(String(url || ''));

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Cuentas por Cobrar (Debe y Haber)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {esAdmin
              ? 'Control total de cartera: montos por cobrar, abonos con capture de Pago Móvil, días de mora y estado de crédito'
              : 'Seguimiento de tus ventas cobradas (Haber) y saldos pendientes por cobrar (Debe)'}
          </p>
        </div>

        <button
          type="button"
          onClick={exportarExcelCxC}
          disabled={cuentasFiltradas.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 disabled:bg-slate-400 cursor-pointer self-start lg:self-auto shadow-xs"
        >
          <Download className="w-4 h-4" /> Exportar Reporte Excel
        </button>
      </div>

      {(totales.cantVencidas > 0 || clientesSinCredito.length > 0) && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-bold text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              Alerta de Cobranza: {totales.cantVencidas} cuenta(s) vencida(s) por $
              {totales.montoVencido.toFixed(2)}
              {clientesSinCredito.length > 0 &&
                ` · ${clientesSinCredito.length} cliente(s) SIN CRÉDITO`}
            </span>
          </div>
          {clientesSinCredito.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {clientesSinCredito.map((item) => (
                <span
                  key={item.cliente.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200 text-xs font-semibold"
                >
                  <Ban className="w-3 h-3" />
                  {item.cliente.razon_social} — Debe ${item.saldo.toFixed(2)} ({item.motivoBloqueo})
                </span>
              ))}
            </div>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Debe
            </span>
            <ArrowUpRight className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-2">
            ${totales.debe.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Haber (Cobrado)
            </span>
            <ArrowDownRight className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2">
            ${totales.haber.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Saldo por Cobrar
            </span>
            <Wallet className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-2">
            ${totales.saldo.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cartera Vencida
            </span>
            <AlertTriangle className="w-5 h-5 text-red-500" />
          </div>
          <p className="text-2xl font-extrabold text-red-600 dark:text-red-400 mt-2">
            ${totales.montoVencido.toFixed(2)}{' '}
            <span className="text-xs font-normal">({totales.cantVencidas})</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'cuentas', label: 'Documentos (Debe / Haber)', icon: Receipt },
          { id: 'clientes', label: 'Estado de Cuenta por Cliente', icon: Users },
          { id: 'haber', label: `Historial del Haber (${(pagosClientes || []).length})`, icon: Wallet },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setSubvista(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                subvista === tab.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {subvista === 'cuentas' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-lg">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Buscar por documento, cliente, código o vendedor..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: 'pendientes', label: 'Por Cobrar' },
                { id: 'vencidas', label: `Vencidas (${totales.cantVencidas})` },
                { id: 'pagadas', label: 'Pagadas' },
                { id: 'todas', label: 'Todas' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltroEstado(f.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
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

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Doc / Fecha</th>
                    <th className="px-4 py-3">Cliente / Vendedor</th>
                    <th className="px-4 py-3">Plazo y Días</th>
                    <th className="px-4 py-3 text-right">Debe</th>
                    <th className="px-4 py-3 text-right">Haber</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {cuentasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-5 py-8 text-center text-slate-400">
                        No hay cuentas en esta vista.
                      </td>
                    </tr>
                  ) : (
                    cuentasFiltradas.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            {c.numero_documento || `NE-${String(c.id).padStart(5, '0')}`}
                          </p>
                          <p className="text-xs text-slate-500">
                            {new Date(c.fecha).toLocaleDateString('es-VE')}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {c.clientes?.codigo_interno ? `[${c.clientes.codigo_interno}] ` : ''}
                            {c.clientes?.razon_social || 'Cliente General'}
                          </p>
                          <p className="text-xs text-slate-500">
                            Vendedor: {c.perfiles?.nombre || 'Usuario'} · {c.metodo_pago || 'Efectivo'}
                          </p>
                        </td>

                        <td className="px-4 py-3 whitespace-nowrap text-xs">
                          {c.saldo <= 0.01 ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                              Saldada
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <p className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <strong>{c.diasSinPagar}</strong> día(s) sin pagar
                              </p>
                              {c.vencida ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 font-bold">
                                  <AlertTriangle className="w-3 h-3" /> Vencida hace {c.diasMora}d
                                </span>
                              ) : c.diasRestantes !== null ? (
                                <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                                  Vence en {c.diasRestantes}d
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  Por cobrar
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          ${c.debe.toFixed(2)}
                        </td>

                        <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          ${c.haber.toFixed(2)}
                        </td>

                        <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                          <span
                            className={
                              c.saldo > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                            }
                          >
                            ${c.saldo.toFixed(2)}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {c.saldo > 0.01 ? (
                            <button
                              type="button"
                              onClick={() => abrirModalCobro(c)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition"
                            >
                              <PlusCircle className="w-3.5 h-3.5" /> Abonar
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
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

      {subvista === 'clientes' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-5 py-3 text-right">Límite Crédito</th>
                  <th className="px-5 py-3 text-right">Debe</th>
                  <th className="px-5 py-3 text-right">Haber</th>
                  <th className="px-5 py-3 text-right">Saldo</th>
                  <th className="px-5 py-3">Estado Crédito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {resumenPorCliente.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-5 py-8 text-center text-slate-400">
                      Aún no hay movimientos de cuentas por cliente.
                    </td>
                  </tr>
                ) : (
                  resumenPorCliente.map((r) => (
                    <tr
                      key={r.cliente.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          <span className="font-mono text-xs text-amber-700 dark:text-amber-300 mr-1.5">
                            {r.cliente.codigo_interno}
                          </span>
                          {r.cliente.razon_social}
                        </p>
                        <p className="text-xs text-slate-500">
                          {r.pendientes} cuenta(s) pendiente(s)
                          {r.maxDiasSinPagar > 0 && ` · Máx. ${r.maxDiasSinPagar}d sin pagar`}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600 dark:text-slate-300">
                        ${r.limite.toFixed(2)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                        ${r.debe.toFixed(2)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        ${r.haber.toFixed(2)}
                      </td>
                      <td className="px-5 py-3 text-right font-bold text-rose-600 dark:text-rose-400">
                        ${r.saldo.toFixed(2)}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {r.saldo <= 0.01 ? (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full">
                            Solvente
                          </span>
                        ) : r.sinCredito ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 rounded-full">
                            <Ban className="w-3 h-3" /> SIN CRÉDITO · {r.motivoBloqueo}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 rounded-full">
                            Crédito activo (Disp: ${(r.limite - r.saldo).toFixed(2)})
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subvista === 'haber' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Documento</th>
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-5 py-3">Método / Ref.</th>
                  <th className="px-5 py-3">Capture</th>
                  <th className="px-5 py-3">Notas</th>
                  <th className="px-5 py-3 text-right">Monto Cobrado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(pagosClientes || []).length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-5 py-8 text-center text-slate-400">
                      Aún no se han registrado abonos o cobros en el Haber.
                    </td>
                  </tr>
                ) : (
                  pagosClientes.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(p.fecha).toLocaleString('es-VE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {p.ventas?.numero_documento || `#${p.venta_id}`}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-100">
                        {p.clientes?.razon_social || 'Cliente General'}
                      </td>
                      <td className="px-5 py-3 text-xs">
                        <span className="font-semibold">{p.metodo_pago}</span>
                        {p.referencia_pago && (
                          <span className="text-slate-500"> · Ref: {p.referencia_pago}</span>
                        )}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {p.comprobante_url ? (
                          esPdfUrl(p.comprobante_url) ? (
                            <a
                              href={p.comprobante_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100"
                            >
                              <FileText className="w-3.5 h-3.5" /> PDF
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setComprobanteAmpliado(p)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> Ver capture
                            </button>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">{p.notas || '—'}</td>
                      <td className="px-5 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        +${Number(p.monto).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Registrar Cobro (Haber) + Capture de Pago Móvil */}
      {ventaACobrar && (
        <div
          onClick={() => !guardando && cerrarModalCobro()}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarAbono}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-lg text-slate-800 dark:text-white">
                  Registrar Cobro (Haber)
                </h4>
                <p className="text-xs text-slate-500">
                  {ventaACobrar.numero_documento || `#${ventaACobrar.id}`} ·{' '}
                  {ventaACobrar.clientes?.razon_social || 'Cliente General'}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarModalCobro}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                <p className="text-slate-500">Debe</p>
                <p className="font-bold">${ventaACobrar.debe.toFixed(2)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50">
                <p className="text-emerald-700 dark:text-emerald-300">Haber</p>
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  ${ventaACobrar.haber.toFixed(2)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50">
                <p className="text-rose-600 dark:text-rose-400">Saldo</p>
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  ${ventaACobrar.saldo.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Monto recibido ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={ventaACobrar.saldo}
                  required
                  value={montoAbono}
                  onChange={(e) => setMontoAbono(e.target.value)}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Método de Pago
                </label>
                <select
                  value={metodoAbono}
                  onChange={(e) => setMetodoAbono(e.target.value)}
                  className={inputBase}
                >
                  {metodosActivos.map((m) => (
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
                  placeholder="Ej: Pago Móvil #459821"
                  value={refAbono}
                  onChange={(e) => setRefAbono(e.target.value)}
                  className={inputBase}
                />
              </div>

              {/* Subir capture del Pago Móvil / Transferencia */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Capture del Pago Móvil / Comprobante (opcional)
                </label>
                <div className="space-y-2">
                  <label className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-indigo-500 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer transition">
                    <Upload className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="truncate">
                      {archivoComprobante
                        ? archivoComprobante.name
                        : 'Adjuntar capture (Imagen o PDF)'}
                    </span>
                    <input
                      ref={inputComprobanteRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleSeleccionarComprobante}
                      className="hidden"
                    />
                  </label>

                  {archivoComprobante && (
                    <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {previewComprobante ? (
                          <img
                            src={previewComprobante}
                            alt="Capture"
                            className="w-12 h-12 rounded-lg object-cover border border-emerald-300 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200 truncate">
                            Capture listo para subir
                          </p>
                          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 truncate">
                            {archivoComprobante.name}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={limpiarComprobante}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-lg cursor-pointer shrink-0"
                        title="Quitar archivo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  placeholder="Observación opcional"
                  value={notasAbono}
                  onChange={(e) => setNotasAbono(e.target.value)}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={guardando}
                onClick={cerrarModalCobro}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Registrando...' : 'Confirmar Cobro'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Ver Capture Ampliado */}
      {comprobanteAmpliado && (
        <div
          onClick={() => setComprobanteAmpliado(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-bold text-slate-800 dark:text-white text-sm">
                  Capture de Pago — {comprobanteAmpliado.metodo_pago}
                </h4>
                <p className="text-xs text-slate-500">
                  {comprobanteAmpliado.clientes?.razon_social || 'Cliente General'} · $
                  {Number(comprobanteAmpliado.monto).toFixed(2)}
                  {comprobanteAmpliado.referencia_pago
                    ? ` · Ref: ${comprobanteAmpliado.referencia_pago}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComprobanteAmpliado(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-3">
              <img
                src={comprobanteAmpliado.comprobante_url}
                alt="Comprobante de pago"
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
              <span className="text-slate-500">
                {new Date(comprobanteAmpliado.fecha).toLocaleString('es-VE')}
              </span>
              <a
                href={comprobanteAmpliado.comprobante_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Abrir original
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}