import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Landmark, Plus, ArrowDownLeft, ArrowUpRight, CheckCircle2, AlertCircle,
  Search, Calendar, Download, Printer, Trash2, Check, X, CheckSquare,
  Square, DollarSign, Banknote, Building2, FileText,
} from 'lucide-react';

const CATEGORIAS_INGRESO = [
  'Pago de Factura / Cliente',
  'Abono de Cobranza',
  'Venta de Contado',
  'Transferencia Recibida',
  'Aporte / Capital',
  'Otros Ingresos',
];

const CATEGORIAS_EGRESO = [
  'Pago a Proveedor',
  'Pago de Servicios (Luz / Internet / Agua)',
  'Nómina y Comisiones',
  'Alquiler / Condominio',
  'Impuestos / SENIAT',
  'Gastos Operativos / Transporte',
  'Transferencia Enviada',
  'Otros Egresos',
];

const fmtMonto = (val) =>
  Number(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const simboloMoneda = (moneda) => (moneda === 'VES' ? 'Bs ' : '$ ');

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const mesActualYM = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const rangoDeMes = (ym) => {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return { desde: '', hasta: '' };
  const [y, m] = ym.split('-').map(Number);
  const ultimoDia = new Date(y, m, 0).getDate();
  return {
    desde: `${y}-${String(m).padStart(2, '0')}-01`,
    hasta: `${y}-${String(m).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`,
  };
};

const escHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export default function Bancos({
  cuentas = [],
  movimientos = [],
  ventas = [],
  comprasProveedores = [],
  config,
  onCrearCuenta,
  onDesactivarCuenta,
  onRegistrarMovimiento,
  onToggleConciliado,
  onConciliarLote,
  onEliminarMovimiento,
}) {
  const rangoInicial = rangoDeMes(mesActualYM());
  const [cuentaSeleccionadaId, setCuentaSeleccionadaId] = useState('todas');
  const [mesFiltro, setMesFiltro] = useState(() => mesActualYM());
  const [fechaDesde, setFechaDesde] = useState(rangoInicial.desde);
  const [fechaHasta, setFechaHasta] = useState(rangoInicial.hasta);
  const [filtroTipo, setFiltroTipo] = useState('todos'); // todos | ingreso | egreso
  const [filtroConciliado, setFiltroConciliado] = useState('todos'); // todos | conciliado | pendiente
  const [busqueda, setBusqueda] = useState('');

  // Comparador opcional contra estado de cuenta real del banco para cierre de mes
  const [saldoEstadoCuenta, setSaldoEstadoCuenta] = useState('');

  // Modal Nueva Cuenta Bancaria
  const [modalCuenta, setModalCuenta] = useState(false);
  const [formCuenta, setFormCuenta] = useState({
    nombre: '',
    banco: '',
    numero_cuenta: '',
    moneda: 'VES',
    saldo_inicial: '0',
  });

  // Modal Registrar Movimiento (Ingreso / Egreso)
  const [modalMovimiento, setModalMovimiento] = useState(false);
  const [formMov, setFormMov] = useState({
    cuenta_id: '',
    tipo: 'ingreso',
    categoria: CATEGORIAS_INGRESO[0],
    concepto: '',
    referencia: '',
    monto: '',
    fecha: hoyISO(),
    conciliado: false,
    venta_id: '',
    compra_id: '',
    notas: '',
  });

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const nombreEmpresa = config?.nombre_empresa || 'INVERSIONES EL EXITO GRANDE, C.A.';
  const tasaBcv = Math.max(1, Number(config?.tasa_bcv || 1));

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  // Mapa rápido de cuentas con saldos reales y conciliados
  const cuentasConSaldo = useMemo(() => {
    const movsPorCuenta = {};
    (movimientos || []).forEach((m) => {
      if (!movsPorCuenta[m.cuenta_id]) movsPorCuenta[m.cuenta_id] = [];
      movsPorCuenta[m.cuenta_id].push(m);
    });

    return (cuentas || []).map((c) => {
      const lista = movsPorCuenta[c.id] || [];
      let ingresosTot = 0;
      let egresosTot = 0;
      let ingresosConc = 0;
      let egresosConc = 0;
      let pendientesCount = 0;

      lista.forEach((m) => {
        const val = Number(m.monto || 0);
        if (m.tipo === 'ingreso') {
          ingresosTot += val;
          if (m.conciliado) ingresosConc += val;
        } else {
          egresosTot += val;
          if (m.conciliado) egresosConc += val;
        }
        if (!m.conciliado) pendientesCount += 1;
      });

      const saldoInicial = Number(c.saldo_inicial || 0);
      const saldoActual = Number((saldoInicial + ingresosTot - egresosTot).toFixed(2));
      const saldoConciliado = Number((saldoInicial + ingresosConc - egresosConc).toFixed(2));
      const enTransito = Number((saldoActual - saldoConciliado).toFixed(2));

      return {
        ...c,
        saldoInicial,
        saldoActual,
        saldoConciliado,
        enTransito,
        pendientesCount,
        totalMovimientos: lista.length,
      };
    });
  }, [cuentas, movimientos]);

  const mapaCuentas = useMemo(() => {
    const mapa = {};
    cuentasConSaldo.forEach((c) => {
      mapa[String(c.id)] = c;
    });
    return mapa;
  }, [cuentasConSaldo]);

  const cuentaActivaObj =
    cuentaSeleccionadaId !== 'todas' ? mapaCuentas[String(cuentaSeleccionadaId)] || null : null;

  const totalesGlobalesPorMoneda = useMemo(() => {
    let saldoUsd = 0;
    let saldoVes = 0;
    let concUsd = 0;
    let concVes = 0;
    cuentasConSaldo.forEach((c) => {
      if (c.moneda === 'VES') {
        saldoVes += c.saldoActual;
        concVes += c.saldoConciliado;
      } else {
        saldoUsd += c.saldoActual;
        concUsd += c.saldoConciliado;
      }
    });
    return { saldoUsd, saldoVes, concUsd, concVes };
  }, [cuentasConSaldo]);

  // Movimientos filtrados por cuenta, rango de fechas, tipo, conciliación y búsqueda
  const movimientosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (movimientos || [])
      .filter((m) => {
        if (
          cuentaSeleccionadaId !== 'todas' &&
          String(m.cuenta_id) !== String(cuentaSeleccionadaId)
        ) {
          return false;
        }
        const f = String(m.fecha || '').slice(0, 10);
        if (fechaDesde && f < fechaDesde) return false;
        if (fechaHasta && f > fechaHasta) return false;
        if (filtroTipo !== 'todos' && m.tipo !== filtroTipo) return false;
        if (filtroConciliado === 'conciliado' && !m.conciliado) return false;
        if (filtroConciliado === 'pendiente' && m.conciliado) return false;

        if (!q) return true;
        const cta = mapaCuentas[String(m.cuenta_id)];
        return (
          (m.concepto || '').toLowerCase().includes(q) ||
          (m.categoria || '').toLowerCase().includes(q) ||
          (m.referencia || '').toLowerCase().includes(q) ||
          (m.notas || '').toLowerCase().includes(q) ||
          (cta?.nombre || '').toLowerCase().includes(q) ||
          (cta?.banco || '').toLowerCase().includes(q) ||
          (m.ventas?.numero_documento || '').toLowerCase().includes(q) ||
          (m.compras_proveedores?.numero_factura || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmpFecha = String(b.fecha || '').localeCompare(String(a.fecha || ''));
        if (cmpFecha !== 0) return cmpFecha;
        return Number(b.id) - Number(a.id);
      });
  }, [
    movimientos,
    cuentaSeleccionadaId,
    fechaDesde,
    fechaHasta,
    filtroTipo,
    filtroConciliado,
    busqueda,
    mapaCuentas,
  ]);

  // Resumen de conciliación del período visible
  const resumenPeriodo = useMemo(() => {
    const res = {
      USD: { ingresos: 0, egresos: 0, conciliadoIng: 0, conciliadoEgr: 0, pendientes: 0 },
      VES: { ingresos: 0, egresos: 0, conciliadoIng: 0, conciliadoEgr: 0, pendientes: 0 },
      totalConciliados: 0,
      totalPendientes: 0,
    };

    movimientosFiltrados.forEach((m) => {
      const cta = mapaCuentas[String(m.cuenta_id)];
      const mon = cta?.moneda === 'VES' ? 'VES' : 'USD';
      const val = Number(m.monto || 0);

      if (m.tipo === 'ingreso') {
        res[mon].ingresos += val;
        if (m.conciliado) res[mon].conciliadoIng += val;
      } else {
        res[mon].egresos += val;
        if (m.conciliado) res[mon].conciliadoEgr += val;
      }

      if (m.conciliado) {
        res.totalConciliados += 1;
      } else {
        res[mon].pendientes += 1;
        res.totalPendientes += 1;
      }
    });

    return res;
  }, [movimientosFiltrados, mapaCuentas]);

  const ventasAprobadas = useMemo(
    () => (ventas || []).filter((v) => v.estado === 'aprobado').slice(0, 80),
    [ventas]
  );

  const comprasLista = useMemo(() => (comprasProveedores || []).slice(0, 80), [comprasProveedores]);

  const handleCambiarMes = (nuevoMes) => {
    setMesFiltro(nuevoMes);
    if (!nuevoMes) {
      setFechaDesde('');
      setFechaHasta('');
    } else {
      const { desde, hasta } = rangoDeMes(nuevoMes);
      setFechaDesde(desde);
      setFechaHasta(hasta);
    }
  };

  // ===========================================================================
  // CREAR / DESACTIVAR CUENTA BANCARIA
  // ===========================================================================
  const handleCrearCuenta = async (e) => {
    e.preventDefault();
    if (!formCuenta.nombre.trim() || guardando) return;
    setGuardando(true);
    const res = await onCrearCuenta({
      nombre: formCuenta.nombre.trim(),
      banco: formCuenta.banco.trim(),
      numero_cuenta: formCuenta.numero_cuenta.trim(),
      moneda: formCuenta.moneda,
      saldo_inicial: parseFloat(formCuenta.saldo_inicial) || 0,
    });
    if (res?.ok) {
      mostrarAviso('ok', `Cuenta "${formCuenta.nombre.trim()}" creada correctamente.`);
      setModalCuenta(false);
      setFormCuenta({ nombre: '', banco: '', numero_cuenta: '', moneda: 'VES', saldo_inicial: '0' });
    } else {
      mostrarAviso('error', res?.error || 'No se pudo crear la cuenta bancaria');
    }
    setGuardando(false);
  };

  const handleEliminarCuenta = async (cta) => {
    if (
      !confirm(
        `¿Ocultar la cuenta "${cta.nombre}"? Sus movimientos históricos seguirán guardados en la base de datos.`
      )
    ) {
      return;
    }
    await onDesactivarCuenta(cta.id);
    if (String(cuentaSeleccionadaId) === String(cta.id)) {
      setCuentaSeleccionadaId('todas');
    }
    mostrarAviso('ok', `Cuenta "${cta.nombre}" archivada.`);
  };

  // ===========================================================================
  // REGISTRAR MOVIMIENTO (INGRESO / EGRESO)
  // ===========================================================================
  const abrirNuevoMovimiento = (tipoInicial = 'ingreso') => {
    if (cuentasConSaldo.length === 0) {
      mostrarAviso('error', 'Primero crea al menos una cuenta bancaria para registrar movimientos.');
      setModalCuenta(true);
      return;
    }
    const ctaDefault =
      cuentaSeleccionadaId !== 'todas'
        ? String(cuentaSeleccionadaId)
        : String(cuentasConSaldo[0].id);

    setFormMov({
      cuenta_id: ctaDefault,
      tipo: tipoInicial,
      categoria: tipoInicial === 'ingreso' ? CATEGORIAS_INGRESO[0] : CATEGORIAS_EGRESO[0],
      concepto: '',
      referencia: '',
      monto: '',
      fecha: hoyISO(),
      conciliado: false,
      venta_id: '',
      compra_id: '',
      notas: '',
    });
    setModalMovimiento(true);
  };

  const cambiarTipoFormMov = (nuevoTipo) => {
    setFormMov((prev) => ({
      ...prev,
      tipo: nuevoTipo,
      categoria: nuevoTipo === 'ingreso' ? CATEGORIAS_INGRESO[0] : CATEGORIAS_EGRESO[0],
      venta_id: nuevoTipo === 'ingreso' ? prev.venta_id : '',
      compra_id: nuevoTipo === 'egreso' ? prev.compra_id : '',
    }));
  };

  const handleSeleccionarVenta = (ventaId) => {
    const v = ventasAprobadas.find((x) => String(x.id) === String(ventaId));
    const cta = mapaCuentas[String(formMov.cuenta_id)];
    if (!v) {
      setFormMov((prev) => ({ ...prev, venta_id: '' }));
      return;
    }
    const montoUsd = Number(v.total || 0);
    const montoSugerido = cta?.moneda === 'VES' ? (montoUsd * tasaBcv).toFixed(2) : montoUsd.toFixed(2);
    const clienteNom = v.clientes?.razon_social || 'Cliente General';
    const doc = v.numero_documento || `#${v.id}`;

    setFormMov((prev) => ({
      ...prev,
      venta_id: String(v.id),
      concepto: prev.concepto || `Pago factura ${doc} - ${clienteNom}`,
      monto: prev.monto || montoSugerido,
    }));
  };

  const handleSeleccionarCompra = (compraId) => {
    const c = comprasLista.find((x) => String(x.id) === String(compraId));
    const cta = mapaCuentas[String(formMov.cuenta_id)];
    if (!c) {
      setFormMov((prev) => ({ ...prev, compra_id: '' }));
      return;
    }
    const saldoUsd = Math.max(0, Number(c.monto_total || 0) - Number(c.monto_pagado || 0));
    const baseUsd = saldoUsd > 0 ? saldoUsd : Number(c.monto_total || 0);
    const montoSugerido = cta?.moneda === 'VES' ? (baseUsd * tasaBcv).toFixed(2) : baseUsd.toFixed(2);
    const provNom = c.proveedores?.nombre || 'Proveedor';
    const num = c.numero_factura || `#${c.id}`;

    setFormMov((prev) => ({
      ...prev,
      compra_id: String(c.id),
      concepto: prev.concepto || `Pago compra ${num} - ${provNom}`,
      monto: prev.monto || montoSugerido,
    }));
  };

  const handleGuardarMovimiento = async (e) => {
    e.preventDefault();
    if (!formMov.cuenta_id || !formMov.concepto.trim() || guardando) return;
    const monto = parseFloat(formMov.monto);
    if (isNaN(monto) || monto <= 0) {
      mostrarAviso('error', 'El monto debe ser mayor a 0.');
      return;
    }

    setGuardando(true);
    const res = await onRegistrarMovimiento({
      cuenta_id: Number(formMov.cuenta_id),
      tipo: formMov.tipo,
      categoria: formMov.categoria,
      concepto: formMov.concepto.trim(),
      referencia: formMov.referencia.trim(),
      monto,
      fecha: formMov.fecha,
      conciliado: Boolean(formMov.conciliado),
      venta_id: formMov.venta_id ? Number(formMov.venta_id) : null,
      compra_id: formMov.compra_id ? Number(formMov.compra_id) : null,
      notas: formMov.notas.trim(),
    });

    if (res?.ok) {
      mostrarAviso(
        'ok',
        `${formMov.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'} registrado correctamente.`
      );
      setModalMovimiento(false);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar el movimiento');
    }
    setGuardando(false);
  };

  const handleConciliarPendientesVisibles = async () => {
    const pendientes = movimientosFiltrados.filter((m) => !m.conciliado).map((m) => m.id);
    if (pendientes.length === 0 || guardando) return;
    if (
      !confirm(
        `¿Marcar como CONCILIADOS los ${pendientes.length} movimiento(s) pendientes mostrados en esta vista?`
      )
    ) {
      return;
    }
    setGuardando(true);
    const res = await onConciliarLote(pendientes, true);
    if (res?.ok) {
      mostrarAviso('ok', `${pendientes.length} movimiento(s) conciliados correctamente.`);
    } else {
      mostrarAviso('error', res?.error || 'No se pudieron conciliar los movimientos');
    }
    setGuardando(false);
  };

  // ===========================================================================
  // EXPORTAR EXCEL Y PDF DE CONCILIACIÓN BANCARIA
  // ===========================================================================
  const etiquetaPeriodo =
    fechaDesde && fechaHasta
      ? `${fechaDesde} al ${fechaHasta}`
      : fechaDesde
        ? `Desde ${fechaDesde}`
        : fechaHasta
          ? `Hasta ${fechaHasta}`
          : 'Todo el historial';

  const exportarExcelBancos = () => {
    const hojaCuentas = cuentasConSaldo.map((c) => ({
      Cuenta: c.nombre,
      Banco: c.banco || '—',
      Número: c.numero_cuenta || '—',
      Moneda: c.moneda,
      'Saldo Inicial': Number(c.saldoInicial.toFixed(2)),
      'Saldo Actual': Number(c.saldoActual.toFixed(2)),
      'Saldo Conciliado': Number(c.saldoConciliado.toFixed(2)),
      'En Tránsito (Sin Conciliar)': Number(c.enTransito.toFixed(2)),
      'Movs. Sin Conciliar': c.pendientesCount,
    }));

    const hojaMovs = movimientosFiltrados.map((m) => {
      const cta = mapaCuentas[String(m.cuenta_id)];
      return {
        Fecha: m.fecha,
        Cuenta: cta?.nombre || 'Cuenta',
        Moneda: cta?.moneda || 'USD',
        Tipo: m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso',
        Categoría: m.categoria,
        Concepto: m.concepto,
        Referencia: m.referencia || '',
        Documento:
          m.ventas?.numero_documento || m.compras_proveedores?.numero_factura || '',
        Ingreso: m.tipo === 'ingreso' ? Number(Number(m.monto).toFixed(2)) : 0,
        Egreso: m.tipo === 'egreso' ? Number(Number(m.monto).toFixed(2)) : 0,
        Conciliado: m.conciliado ? 'SÍ' : 'NO',
        Notas: m.notas || '',
      };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaCuentas), 'Cuentas Bancarias');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaMovs), 'Conciliacion');
    XLSX.writeFile(wb, `conciliacion_bancaria_${mesFiltro || hoyISO()}.xlsx`);
  };

  const imprimirConciliacionPDF = () => {
    const ventana = window.open('', '_blank', 'width=1040,height=780');
    if (!ventana) {
      mostrarAviso('error', 'Permite ventanas emergentes para imprimir la conciliación.');
      return;
    }

    const filas = movimientosFiltrados
      .map((m) => {
        const cta = mapaCuentas[String(m.cuenta_id)];
        const sim = simboloMoneda(cta?.moneda);
        const doc =
          m.ventas?.numero_documento || m.compras_proveedores?.numero_factura || m.referencia || '—';
        return `
          <tr>
            <td>${escHtml(m.fecha)}</td>
            <td><strong>${escHtml(cta?.nombre || 'Cuenta')}</strong></td>
            <td>${escHtml(m.categoria)}</td>
            <td>${escHtml(m.concepto)}${m.notas ? `<br/><small style="color:#64748b">${escHtml(m.notas)}</small>` : ''}</td>
            <td>${escHtml(doc)}</td>
            <td style="text-align:right;color:#047857">${m.tipo === 'ingreso' ? `${sim}${fmtMonto(m.monto)}` : '—'}</td>
            <td style="text-align:right;color:#dc2626">${m.tipo === 'egreso' ? `${sim}${fmtMonto(m.monto)}` : '—'}</td>
            <td style="text-align:center;font-weight:bold;color:${m.conciliado ? '#047857' : '#d97706'}">${m.conciliado ? '✓ SÍ' : 'Pendiente'}</td>
          </tr>
        `;
      })
      .join('');

    const saldoBancoNum = parseFloat(saldoEstadoCuenta);
    const bloqueComparador =
      cuentaActivaObj && !isNaN(saldoBancoNum)
        ? `
        <div class="box-cuadre">
          <div><strong>Saldo Conciliado en Sistema:</strong> ${simboloMoneda(cuentaActivaObj.moneda)}${fmtMonto(cuentaActivaObj.saldoConciliado)}</div>
          <div><strong>Saldo según Estado de Cuenta del Banco:</strong> ${simboloMoneda(cuentaActivaObj.moneda)}${fmtMonto(saldoBancoNum)}</div>
          <div><strong>Diferencia:</strong> <strong style="color:${Math.abs(cuentaActivaObj.saldoConciliado - saldoBancoNum) < 0.01 ? '#047857' : '#dc2626'}">${simboloMoneda(cuentaActivaObj.moneda)}${fmtMonto(cuentaActivaObj.saldoConciliado - saldoBancoNum)}</strong></div>
        </div>
      `
        : '';

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Conciliación Bancaria — ${escHtml(nombreEmpresa)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
          .head { display:flex; justify-content:space-between; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          p { margin: 3px 0; font-size: 12px; color: #475569; }
          .kpis { display:grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
          .kpi span { font-size: 10.5px; color: #64748b; display:block; }
          .kpi strong { font-size: 14px; }
          .box-cuadre { border: 1px solid #818cf8; background: #eef2ff; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; display:flex; justify-content:space-between; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 7px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; text-transform: uppercase; font-size: 10px; }
          .firmas { display:flex; justify-content:space-between; margin-top: 48px; font-size: 12px; }
          .firma { width: 42%; border-top: 1px solid #475569; padding-top: 6px; text-align: center; }
          @media print { .no-print { display:none; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h1>${escHtml(nombreEmpresa)}</h1>
            <p>${escHtml([config?.rif_empresa, config?.telefono_empresa].filter(Boolean).join(' · '))}</p>
            <p>${escHtml(config?.direccion_empresa || '')}</p>
          </div>
          <div style="text-align:right">
            <h2 style="margin:0;font-size:16px">CONCILIACIÓN BANCARIA</h2>
            <p><strong>Cuenta:</strong> ${escHtml(cuentaActivaObj ? `${cuentaActivaObj.nombre} (${cuentaActivaObj.moneda})` : 'Todas las cuentas')}</p>
            <p><strong>Período:</strong> ${escHtml(etiquetaPeriodo)}</p>
          </div>
        </div>
        <div class="no-print" style="text-align:right;margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">Imprimir / Guardar PDF</button>
        </div>
        <div class="kpis">
          <div class="kpi"><span>Ingresos Período (USD)</span><strong style="color:#047857">$ ${fmtMonto(resumenPeriodo.USD.ingresos)}</strong></div>
          <div class="kpi"><span>Egresos Período (USD)</span><strong style="color:#dc2626">$ ${fmtMonto(resumenPeriodo.USD.egresos)}</strong></div>
          <div class="kpi"><span>Ingresos Período (Bs)</span><strong style="color:#047857">Bs ${fmtMonto(resumenPeriodo.VES.ingresos)}</strong></div>
          <div class="kpi"><span>Egresos Período (Bs)</span><strong style="color:#dc2626">Bs ${fmtMonto(resumenPeriodo.VES.egresos)}</strong></div>
        </div>
        ${bloqueComparador}
        <table>
          <thead>
            <tr>
              <th>Fecha</th><th>Cuenta</th><th>Categoría</th><th>Concepto</th><th>Ref / Doc</th>
              <th style="text-align:right">Ingreso</th><th style="text-align:right">Egreso</th>
              <th style="text-align:center">Conciliado</th>
            </tr>
          </thead>
          <tbody>${filas || '<tr><td colspan="8" style="text-align:center">Sin movimientos en este período</td></tr>'}</tbody>
        </table>
        <div class="firmas">
          <div class="firma">Revisado / Conciliado por</div>
          <div class="firma">Aprobado (Administración)</div>
        </div>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  const cuentaMovSeleccionada = mapaCuentas[String(formMov.cuenta_id)] || null;
  const saldoBancoNum = parseFloat(saldoEstadoCuenta);
  const diferenciaCuadre =
    cuentaActivaObj && !isNaN(saldoBancoNum)
      ? Number((cuentaActivaObj.saldoConciliado - saldoBancoNum).toFixed(2))
      : null;

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Encabezado y Acciones Principales */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Bancos y Conciliación Bancaria
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control de cuentas en Dólares y Bolívares, ingresos por facturas, pagos a proveedores o
            servicios y conciliación mensual
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => abrirNuevoMovimiento('ingreso')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-xs cursor-pointer transition"
          >
            <ArrowDownLeft className="w-4 h-4" /> + Ingreso
          </button>

          <button
            type="button"
            onClick={() => abrirNuevoMovimiento('egreso')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold rounded-xl shadow-xs cursor-pointer transition"
          >
            <ArrowUpRight className="w-4 h-4" /> - Egreso
          </button>

          <button
            type="button"
            onClick={() => setModalCuenta(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition"
          >
            <Plus className="w-4 h-4" /> Nueva Cuenta
          </button>

          <button
            type="button"
            onClick={imprimirConciliacionPDF}
            disabled={movimientosFiltrados.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-indigo-500" /> PDF
          </button>

          <button
            type="button"
            onClick={exportarExcelBancos}
            disabled={cuentasConSaldo.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-400" /> Excel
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

      {/* Saldos Consolidados Globales (USD y VES) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Saldo Total Dólares</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            $ {fmtMonto(totalesGlobalesPorMoneda.saldoUsd)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Conciliado: $ {fmtMonto(totalesGlobalesPorMoneda.concUsd)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Saldo Total Bolívares</span>
            <Banknote className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1.5">
            Bs {fmtMonto(totalesGlobalesPorMoneda.saldoVes)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Conciliado: Bs {fmtMonto(totalesGlobalesPorMoneda.concVes)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Conciliados (Período)</span>
            <CheckSquare className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1.5">
            {resumenPeriodo.totalConciliados}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            De {movimientosFiltrados.length} movimiento(s)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Sin Conciliar</span>
            <Square className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1.5">
            {resumenPeriodo.totalPendientes}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Por validar contra estado de cuenta
          </p>
        </div>
      </div>

      {/* Tarjetas de Cuentas Bancarias (clic para filtrar por cuenta) */}
      {cuentasConSaldo.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
          <Landmark className="w-10 h-10 text-indigo-400 mx-auto" />
          <h3 className="font-bold text-slate-800 dark:text-white text-base">
            Crea tu primera cuenta bancaria o caja
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Puedes registrar cuentas como Banesco (Bs), Mercantil (Bs), Zelle ($), Binance ($) o
            Caja Efectivo ($) para llevar ingresos, egresos y conciliación de fin de mes.
          </p>
          <button
            type="button"
            onClick={() => setModalCuenta(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Crear Primera Cuenta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setCuentaSeleccionadaId('todas');
              setSaldoEstadoCuenta('');
            }}
            className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
              cuentaSeleccionadaId === 'todas'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                Vista General
              </span>
              <Landmark className="w-4 h-4 opacity-80" />
            </div>
            <div className="mt-3">
              <p className="text-base font-extrabold">Todas las cuentas</p>
              <p className="text-xs opacity-80 mt-0.5">{cuentasConSaldo.length} cuenta(s) activa(s)</p>
            </div>
          </button>

          {cuentasConSaldo.map((cta) => {
            const seleccionada = String(cuentaSeleccionadaId) === String(cta.id);
            const sim = simboloMoneda(cta.moneda);
            return (
              <div
                key={cta.id}
                onClick={() => {
                  setCuentaSeleccionadaId(String(cta.id));
                  setSaldoEstadoCuenta('');
                }}
                className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                  seleccionada
                    ? 'bg-slate-900 text-white border-amber-400 ring-2 ring-amber-400/50 shadow-md'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        cta.moneda === 'VES'
                          ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                          : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                      }`}
                    >
                      {cta.moneda === 'VES' ? 'Bolívares (Bs)' : 'Dólares ($)'}
                    </span>
                    <h4 className="font-extrabold text-sm mt-1 truncate">{cta.nombre}</h4>
                    <p className="text-[11px] opacity-70 truncate">
                      {[cta.banco, cta.numero_cuenta].filter(Boolean).join(' · ') || 'Cuenta registrada'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEliminarCuenta(cta);
                    }}
                    className="p-1 text-slate-400 hover:text-red-500 rounded-lg cursor-pointer shrink-0"
                    title="Archivar cuenta"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-200/20">
                  <p className="text-lg font-extrabold leading-none">
                    {sim}
                    {fmtMonto(cta.saldoActual)}
                  </p>
                  <div className="flex items-center justify-between text-[11px] opacity-75 mt-1">
                    <span>Conc: {sim}{fmtMonto(cta.saldoConciliado)}</span>
                    {cta.pendientesCount > 0 && (
                      <span className="font-bold text-amber-400">
                        {cta.pendientesCount} pend.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cuadro de Cierre / Comparador de Conciliación cuando hay una cuenta seleccionada */}
      {cuentaActivaObj && (
        <div className="bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-900 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <div>
            <p className="text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
              Conciliación — {cuentaActivaObj.nombre}
            </p>
            <p className="text-sm font-extrabold text-slate-800 dark:text-white mt-0.5">
              Conciliado: {simboloMoneda(cuentaActivaObj.moneda)}
              {fmtMonto(cuentaActivaObj.saldoConciliado)}
            </p>
            <p className="text-[11px] text-slate-500">
              En tránsito (sin conciliar): {simboloMoneda(cuentaActivaObj.moneda)}
              {fmtMonto(cuentaActivaObj.enTransito)}
            </p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Saldo según Estado de Cuenta del Banco ({cuentaActivaObj.moneda}) para cuadrar cierre:
            </label>
            <input
              type="number"
              step="0.01"
              placeholder={`Ingresa el saldo real del banco en ${cuentaActivaObj.moneda}...`}
              value={saldoEstadoCuenta}
              onChange={(e) => setSaldoEstadoCuenta(e.target.value)}
              className={inputBase}
            />
          </div>

          <div className="text-left md:text-right">
            <p className="text-[11px] font-bold uppercase text-slate-500">Diferencia de Cuadre</p>
            {diferenciaCuadre === null ? (
              <p className="text-xs text-slate-400 mt-1">Ingresa el saldo del banco</p>
            ) : Math.abs(diferenciaCuadre) < 0.01 ? (
              <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                CUADRADO ($0.00)
              </p>
            ) : (
              <p className="text-base font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                {diferenciaCuadre > 0 ? '+' : ''}
                {simboloMoneda(cuentaActivaObj.moneda)}
                {fmtMonto(diferenciaCuadre)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Barra de Filtros de Período y Conciliación */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center">
          <label className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
            <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span className="text-slate-500 font-semibold">Mes:</span>
            <input
              type="month"
              value={mesFiltro}
              onChange={(e) => handleCambiarMes(e.target.value)}
              className="bg-transparent flex-1 focus:outline-none text-xs font-bold"
            />
          </label>

          <label className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
            <span className="text-slate-500 font-semibold">Desde:</span>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => {
                setMesFiltro('');
                setFechaDesde(e.target.value);
              }}
              className="bg-transparent flex-1 focus:outline-none text-xs font-bold"
            />
          </label>

          <label className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
            <span className="text-slate-500 font-semibold">Hasta:</span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => {
                setMesFiltro('');
                setFechaHasta(e.target.value);
              }}
              className="bg-transparent flex-1 focus:outline-none text-xs font-bold"
            />
          </label>

          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Ingresos y Egresos</option>
            <option value="ingreso">Solo Ingresos (+)</option>
            <option value="egreso">Solo Egresos (-)</option>
          </select>

          <select
            value={filtroConciliado}
            onChange={(e) => setFiltroConciliado(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos los estados</option>
            <option value="pendiente">Sin conciliar</option>
            <option value="conciliado">Conciliados</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Buscar concepto o ref..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs"
            />
          </div>
        </div>

        {/* Resumen rápido del flujo filtrado + botón de conciliación masiva */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {(resumenPeriodo.USD.ingresos > 0 || resumenPeriodo.USD.egresos > 0) && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">
                USD:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  +${fmtMonto(resumenPeriodo.USD.ingresos)}
                </strong>{' '}
                /{' '}
                <strong className="text-rose-600 dark:text-rose-400">
                  -${fmtMonto(resumenPeriodo.USD.egresos)}
                </strong>
              </span>
            )}
            {(resumenPeriodo.VES.ingresos > 0 || resumenPeriodo.VES.egresos > 0) && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">
                Bs:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  +Bs {fmtMonto(resumenPeriodo.VES.ingresos)}
                </strong>{' '}
                /{' '}
                <strong className="text-rose-600 dark:text-rose-400">
                  -Bs {fmtMonto(resumenPeriodo.VES.egresos)}
                </strong>
              </span>
            )}
          </div>

          {resumenPeriodo.totalPendientes > 0 && (
            <button
              type="button"
              disabled={guardando}
              onClick={handleConciliarPendientesVisibles}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Conciliar {resumenPeriodo.totalPendientes}{' '}
              pendiente(s)
            </button>
          )}
        </div>
      </div>

      {/* Tabla de Movimientos Bancarios */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-4 py-3 text-center w-20">Conc.</th>
                <th className="px-4 py-3">Fecha / Cuenta</th>
                <th className="px-4 py-3">Categoría y Concepto</th>
                <th className="px-4 py-3">Referencia / Doc</th>
                <th className="px-4 py-3 text-right">Ingreso (+)</th>
                <th className="px-4 py-3 text-right">Egreso (-)</th>
                <th className="px-4 py-3 text-right w-14"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {movimientosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-slate-400">
                    No hay movimientos bancarios registrados en este período.
                  </td>
                </tr>
              ) : (
                movimientosFiltrados.map((m) => {
                  const cta = mapaCuentas[String(m.cuenta_id)];
                  const sim = simboloMoneda(cta?.moneda);
                  const docRel =
                    m.ventas?.numero_documento || m.compras_proveedores?.numero_factura || '';

                  return (
                    <tr
                      key={m.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                        m.conciliado ? 'bg-emerald-50/30 dark:bg-emerald-950/10' : ''
                      }`}
                    >
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleConciliado(m.id, !m.conciliado)}
                          title={m.conciliado ? 'Marcar como pendiente' : 'Marcar como conciliado'}
                          className={`inline-flex items-center justify-center p-1.5 rounded-lg transition cursor-pointer ${
                            m.conciliado
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-indigo-500'
                          }`}
                        >
                          {m.conciliado ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-xs font-bold text-slate-800 dark:text-white">
                          {cta?.nombre || 'Cuenta'}
                        </p>
                        <p className="text-[11px] text-slate-500">{m.fecha}</p>
                      </td>

                      <td className="px-4 py-3 max-w-md">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md mb-1 ${
                            m.tipo === 'ingreso'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {m.categoria}
                        </span>
                        <p className="font-semibold text-slate-800 dark:text-slate-100 text-xs leading-snug">
                          {m.concepto}
                        </p>
                        {m.notas && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{m.notas}</p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {docRel && (
                          <p className="font-mono font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                            <FileText className="w-3 h-3" /> {docRel}
                          </p>
                        )}
                        {m.referencia && (
                          <p className="text-slate-500 font-mono">Ref: {m.referencia}</p>
                        )}
                        {!docRel && !m.referencia && <span className="text-slate-400">—</span>}
                      </td>

                      <td className="px-4 py-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {m.tipo === 'ingreso' ? `${sim}${fmtMonto(m.monto)}` : '—'}
                      </td>

                      <td className="px-4 py-3 text-right font-extrabold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        {m.tipo === 'egreso' ? `${sim}${fmtMonto(m.monto)}` : '—'}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`¿Eliminar el movimiento "${m.concepto}"?`)) {
                              onEliminarMovimiento(m.id);
                            }
                          }}
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                          title="Eliminar movimiento"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* ===================================================================== */}
      {/* MODAL: NUEVA CUENTA BANCARIA                                          */}
      {/* ===================================================================== */}
      {modalCuenta && (
        <div
          onClick={() => !guardando && setModalCuenta(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCrearCuenta}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h4 className="font-extrabold text-base text-slate-800 dark:text-white">
                  Nueva Cuenta Bancaria / Caja
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setModalCuenta(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre de la Cuenta *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Banesco Principal, Zelle Empresa, Binance, Caja..."
                  value={formCuenta.nombre}
                  onChange={(e) => setFormCuenta({ ...formCuenta, nombre: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Banco / Plataforma
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Banesco / Mercantil / Zelle"
                    value={formCuenta.banco}
                    onChange={(e) => setFormCuenta({ ...formCuenta, banco: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Moneda *
                  </label>
                  <select
                    value={formCuenta.moneda}
                    onChange={(e) => setFormCuenta({ ...formCuenta, moneda: e.target.value })}
                    className={inputBase}
                  >
                    <option value="VES">Bolívares (Bs)</option>
                    <option value="USD">Dólares ($)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Nro. de Cuenta (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="0134-0000-..."
                    value={formCuenta.numero_cuenta}
                    onChange={(e) =>
                      setFormCuenta({ ...formCuenta, numero_cuenta: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Saldo Inicial ({formCuenta.moneda})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={formCuenta.saldo_inicial}
                    onChange={(e) =>
                      setFormCuenta({ ...formCuenta, saldo_inicial: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setModalCuenta(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-5 py-2 text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Guardando...' : 'Crear Cuenta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: REGISTRAR MOVIMIENTO BANCARIO (INGRESO / EGRESO)               */}
      {/* ===================================================================== */}
      {modalMovimiento && (
        <div
          onClick={() => !guardando && setModalMovimiento(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGuardarMovimiento}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h4 className="font-extrabold text-base text-slate-800 dark:text-white">
                Registrar Movimiento Bancario
              </h4>
              <button
                type="button"
                onClick={() => setModalMovimiento(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Selector Ingreso vs Egreso */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => cambiarTipoFormMov('ingreso')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                  formMov.tipo === 'ingreso'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" /> Ingreso (Entrada)
              </button>
              <button
                type="button"
                onClick={() => cambiarTipoFormMov('egreso')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                  formMov.tipo === 'egreso'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" /> Egreso (Salida)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Cuenta Bancaria *
                </label>
                <select
                  required
                  value={formMov.cuenta_id}
                  onChange={(e) => setFormMov({ ...formMov, cuenta_id: e.target.value })}
                  className={inputBase}
                >
                  {cuentasConSaldo.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} ({c.moneda})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Fecha *
                </label>
                <input
                  type="date"
                  required
                  value={formMov.fecha}
                  onChange={(e) => setFormMov({ ...formMov, fecha: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Categoría
                </label>
                <select
                  value={formMov.categoria}
                  onChange={(e) => setFormMov({ ...formMov, categoria: e.target.value })}
                  className={inputBase}
                >
                  {(formMov.tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_EGRESO).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Monto ({cuentaMovSeleccionada?.moneda === 'VES' ? 'Bs' : '$'}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={formMov.monto}
                  onChange={(e) => setFormMov({ ...formMov, monto: e.target.value })}
                  className={`${inputBase} font-bold`}
                />
              </div>
            </div>

            {/* Vincular opcionalmente a una factura (si es Ingreso) o compra (si es Egreso) */}
            {formMov.tipo === 'ingreso' && ventasAprobadas.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vincular a Factura / Nota de Entrega (opcional)
                </label>
                <select
                  value={formMov.venta_id}
                  onChange={(e) => handleSeleccionarVenta(e.target.value)}
                  className={inputBase}
                >
                  <option value="">-- Movimiento sin factura vinculada --</option>
                  {ventasAprobadas.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.numero_documento || `#${v.id}`} ·{' '}
                      {v.clientes?.razon_social || 'Mostrador'} ($ {fmtMonto(v.total)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {formMov.tipo === 'egreso' && comprasLista.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vincular a Compra de Proveedor (opcional)
                </label>
                <select
                  value={formMov.compra_id}
                  onChange={(e) => handleSeleccionarCompra(e.target.value)}
                  className={inputBase}
                >
                  <option value="">-- Gasto / Servicio sin compra vinculada --</option>
                  {comprasLista.map((c) => (
                    <option key={c.id} value={c.id}>
                      Compra #{c.numero_factura || c.id} ·{' '}
                      {c.proveedores?.nombre || 'Proveedor'} ($ {fmtMonto(c.monto_total)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Concepto / Descripción *
              </label>
              <input
                type="text"
                required
                placeholder={
                  formMov.tipo === 'ingreso'
                    ? 'Ej: Entró pago de factura NE-00012 (Cliente X)'
                    : 'Ej: Pago a proveedor / Pago de internet / Pago de luz...'
                }
                value={formMov.concepto}
                onChange={(e) => setFormMov({ ...formMov, concepto: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Referencia Bancaria
                </label>
                <input
                  type="text"
                  placeholder="Ej: #459821"
                  value={formMov.referencia}
                  onChange={(e) => setFormMov({ ...formMov, referencia: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Observación adicional..."
                  value={formMov.notas}
                  onChange={(e) => setFormMov({ ...formMov, notas: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={formMov.conciliado}
                onChange={(e) => setFormMov({ ...formMov, conciliado: e.target.checked })}
                className="accent-emerald-600 w-4 h-4 cursor-pointer"
              />
              <span>Marcar como ya conciliado con el estado de cuenta del banco</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setModalMovimiento(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className={`px-5 py-2 text-xs font-extrabold text-white rounded-xl cursor-pointer ${
                  formMov.tipo === 'ingreso'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {guardando ? 'Guardando...' : 'Guardar Movimiento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}