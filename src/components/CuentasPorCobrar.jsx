import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Wallet, AlertTriangle, CheckCircle2, AlertCircle, Search, PlusCircle,
  Clock, Ban, Download, X, Receipt, ArrowDownRight, ArrowUpRight, Users,
} from 'lucide-react';

export default function CuentasPorCobrar({
  esAdmin,
  ventas,
  pagosClientes,
  clientes,
  metodosPago,
  onRegistrarAbono,
}) {
  const [subvista, setSubvista] = useState('cuentas'); // cuentas | clientes | haber
  const [filtroEstado, setFiltroEstado] = useState('pendientes'); // pendientes | vencidas | pagadas | todas
  const [busqueda, setBusqueda] = useState('');

  const [ventaACobrar, setVentaACobrar] = useState(null);
  const [montoAbono, setMontoAbono] = useState('');
  const [metodoAbono, setMetodoAbono] = useState('Efectivo ($)');
  const [refAbono, setRefAbono] = useState('');
  const [notasAbono, setNotasAbono] = useState('');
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

  // Enriquecer ventas aprobadas con Debe, Haber, Saldo, Días sin pagar y Mora
  const cuentasEnriquecidas = useMemo(() => {
    const ahora = Date.now();
    return (ventas || [])
      .filter((v) => v.estado === 'aprobado')
      .map((v) => {
        const debe = Number(v.total || 0);
        const haber = v.estado_pago === 'pagado' ? debe : Number(v.monto_pagado || 0);
        const saldo = Math.max(0, Number((debe - haber).toFixed(2)));

        const fechaBase = new Date(v.fecha_aprobacion || v.fecha).getTime();
        const diasSinPagar = saldo > 0.01 ? Math.max(0, Math.floor((ahora - fechaBase) / 86400000)) : 0;

        let diasMora = 0;
        let diasRestantes = null;
        if (v.fecha_vencimiento && saldo > 0.01) {
          const diff = Math.floor((ahora - new Date(v.fecha_vencimiento).getTime()) / 86400000);
          if (diff > 0) {
            diasMora = diff;
          } else {
            diasRestantes = Math.abs(diff);
          }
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

  // Resumen global Debe / Haber / Saldo
  const totales = useMemo(() => {
    const debe = cuentasEnriquecidas.reduce((a, c) => a + c.debe, 0);
    const haber = cuentasEnriquecidas.reduce((a, c) => a + c.haber, 0);
    const saldo = cuentasEnriquecidas.reduce((a, c) => a + c.saldo, 0);
    const vencidas = cuentasEnriquecidas.filter((c) => c.vencida);
    const montoVencido = vencidas.reduce((a, c) => a + c.saldo, 0);
    return { debe, haber, saldo, cantVencidas: vencidas.length, montoVencido };
  }, [cuentasEnriquecidas]);

  // Resumen Debe/Haber agrupado por Cliente (para saber quién ya no tiene crédito)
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
          item.vencidas > 0 || (limite > 0 && item.saldo >= limite) || (limite === 0 && item.saldo > 0);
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

  const abrirModalCobro = (cuenta) => {
    setVentaACobrar(cuenta);
    setMontoAbono(cuenta.saldo.toFixed(2));
    setMetodoAbono(metodosActivos[0] || 'Efectivo ($)');
    setRefAbono('');
    setNotasAbono('');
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
    });

    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Cobro de $${monto.toFixed(2)} registrado en el Haber para ${ventaACobrar.numero_documento || `#${ventaACobrar.id}`}.`
      );
      setVentaACobrar(null);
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

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Cuentas por Cobrar (Debe y Haber)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {esAdmin
              ? 'Control total de cartera: montos por cobrar, abonos recibidos, días de mora y estado de crédito'
              : 'Seguimiento de tus ventas cobradas (Haber) y saldos pendientes por cobrar (Debe)'}
          </p>
        </div>

        <button
          type="button"
          onClick={exportarExcelCxC}
          disabled={cuentasFiltradas.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 disabled:bg-slate-400 cursor-pointer self-start lg:self-auto"
        >
          <Download className="w-4 h-4" /> Exportar Reporte Excel
        </button>
      </div>

      {/* Alertas de morosidad y clientes sin crédito */}
      {(totales.cantVencidas > 0 || clientesSinCredito.length > 0) && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-4 space-y-2">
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

      {/* Tarjetas Debe / Haber / Saldo / Vencido */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Debe (Facturado)
            </span>
            <ArrowUpRight className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 dark:text-white mt-2">
            ${totales.debe.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Total Haber (Ya Cobrado)
            </span>
            <ArrowDownRight className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            ${totales.haber.toFixed(2)}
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
            ${totales.saldo.toFixed(2)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Cartera Vencida
            </span>
            <AlertTriangle className="w-5 h-5 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-2">
            ${totales.montoVencido.toFixed(2)}{' '}
            <span className="text-xs font-normal">({totales.cantVencidas})</span>
          </p>
        </div>
      </div>

      {/* Pestañas de vista */}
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
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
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

      {/* SUBVISTA 1: DOCUMENTOS (DEBE / HABER) */}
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
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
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

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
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
                              c.saldo > 0.01
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-400'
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
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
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

      {/* SUBVISTA 2: ESTADO DE CUENTA POR CLIENTE */}
      {subvista === 'clientes' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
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

      {/* SUBVISTA 3: HISTORIAL DEL HABER (PAGOS RECIBIDOS) */}
      {subvista === 'haber' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Documento</th>
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-5 py-3">Método / Ref.</th>
                  <th className="px-5 py-3">Notas</th>
                  <th className="px-5 py-3 text-right">Monto Cobrado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(pagosClientes || []).length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-5 py-8 text-center text-slate-400">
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

      {/* Modal Registrar Abono / Cobro */}
      {ventaACobrar && (
        <div
          onClick={() => !guardando && setVentaACobrar(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarAbono}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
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
                onClick={() => setVentaACobrar(null)}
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
                onClick={() => setVentaACobrar(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Registrando...' : 'Confirmar Cobro'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}