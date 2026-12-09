import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Truck, Plus, Search, Calendar, Trash2, CheckCircle2, AlertCircle, X,
  Wallet, DollarSign, Building2, Download, Printer, ShoppingBag, Receipt,
  Tag, Check, Clock, Phone, Mail, MapPin,
} from 'lucide-react';

const fmtMonto = (val) =>
  Number(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const fmtFechaHora = (compra) => {
  const base = compra.created_at || compra.fecha_compra;
  if (!base) return '—';
  const d = new Date(base);
  if (isNaN(d.getTime())) return String(compra.fecha_compra || '');
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return compra.created_at ? `${dd}-${mm}-${yyyy} ${hh}:${min}` : `${dd}-${mm}-${yyyy}`;
};

export default function Proveedores({
  proveedores = [],
  comprasProveedores = [],
  pagosProveedores = [],
  metodosPago = [],
  onCrearProveedor,
  onEliminarProveedor,
  onCrearCompraProveedor,
  onEliminarCompraProveedor,
  onRegistrarPagoProveedor,
}) {
  const [subvista, setSubvista] = useState('compras'); // compras | proveedores | pagos

  // Filtros de Compras (estilo captura del cliente)
  const [busquedaCodigo, setBusquedaCodigo] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filtroEstatus, setFiltroEstatus] = useState('todas'); // todas | pendiente | parcial | pagado

  // Modal Nueva Compra
  const [modalNuevaCompra, setModalNuevaCompra] = useState(false);
  const [formCompra, setFormCompra] = useState({
    numero_factura: '',
    proveedor_id: '',
    forma_pago: 'Pago Móvil Banesco',
    monto_bruto: '',
    descuento_general: '0',
    estatus_inicial: 'pendiente', // pendiente | pagado | parcial
    pago_inicial: '',
    referencia: '',
    fecha_compra: new Date().toISOString().slice(0, 10),
    fecha_vencimiento: '',
    descripcion: '',
  });

  // Alta rápida de proveedor dentro del modal de compra
  const [creandoProvRapido, setCreandoProvRapido] = useState(false);
  const [nombreProvRapido, setNombreProvRapido] = useState('');

  // Modal Registrar Pago / Abono a Proveedor
  const [compraAPagar, setCompraAPagar] = useState(null);
  const [formPago, setFormPago] = useState({
    monto: '',
    metodoPago: 'Pago Móvil Banesco',
    referencia: '',
    fechaPago: new Date().toISOString().slice(0, 10),
    notas: '',
  });

  // Formulario de Nuevo Proveedor (pestaña Proveedores)
  const [busquedaProv, setBusquedaProv] = useState('');
  const [formProv, setFormProv] = useState({
    codigo_interno: '',
    nombre: '',
    rif: '',
    telefono: '',
    correo: '',
    direccion: '',
  });

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  // Sugerencias de formas de pago (métodos configurados + bancos comunes)
  const formasPagoSugeridas = useMemo(() => {
    const base = [
      'Pago Móvil Banesco',
      'Pago Móvil Mercantil',
      'Pago Móvil BDV',
      'Transferencia Banesco',
      'Efectivo ($)',
      'Zelle',
      'Binance',
    ];
    const set = new Set([
      ...(metodosPago || []).filter((m) => m.activo !== false).map((m) => m.nombre),
      ...base,
      ...comprasProveedores.map((c) => c.forma_pago).filter(Boolean),
    ]);
    return [...set];
  }, [metodosPago, comprasProveedores]);

  // Siguiente número correlativo de compra (0001, 0002, ...)
  const siguienteNumeroCompra = useMemo(() => {
    const nums = comprasProveedores
      .map((c) => parseInt(String(c.numero_factura || '').replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n));
    const next = (nums.length > 0 ? Math.max(...nums) : comprasProveedores.length) + 1;
    return String(next).padStart(4, '0');
  }, [comprasProveedores]);

  const siguienteCodigoProveedor = useMemo(() => {
    const nums = proveedores
      .map((p) => parseInt(String(p.codigo_interno || '').replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n));
    const next = (nums.length > 0 ? Math.max(...nums) : proveedores.length) + 1;
    return `PROV-${String(next).padStart(3, '0')}`;
  }, [proveedores]);

  // Enriquecer compras con saldo y estatus calculado
  const comprasEnriquecidas = useMemo(() => {
    const hoy = new Date().toISOString().slice(0, 10);
    return (comprasProveedores || []).map((c) => {
      const total = Number(c.monto_total || 0);
      const pagado = Number(c.monto_pagado || 0);
      const descuento = Number(c.descuento_general || 0);
      const saldo = Math.max(0, Number((total - pagado).toFixed(2)));
      const estatus = saldo <= 0.01 ? 'pagado' : pagado > 0.01 ? 'parcial' : 'pendiente';
      const vencida =
        saldo > 0.01 && Boolean(c.fecha_vencimiento) && String(c.fecha_vencimiento) < hoy;
      const fechaISO = String(c.fecha_compra || c.created_at || '').slice(0, 10);

      return {
        ...c,
        numeroDisplay: c.numero_factura || String(c.id).padStart(4, '0'),
        total,
        pagado,
        descuento,
        saldo,
        estatus,
        vencida,
        fechaISO,
      };
    });
  }, [comprasProveedores]);

  const comprasFiltradas = useMemo(() => {
    const q = busquedaCodigo.trim().toLowerCase();
    return comprasEnriquecidas.filter((c) => {
      if (filtroEstatus !== 'todas' && c.estatus !== filtroEstatus) return false;
      if (fechaDesde && c.fechaISO && c.fechaISO < fechaDesde) return false;
      if (fechaHasta && c.fechaISO && c.fechaISO > fechaHasta) return false;

      if (!q) return true;
      return (
        c.numeroDisplay.toLowerCase().includes(q) ||
        (c.proveedores?.nombre || '').toLowerCase().includes(q) ||
        (c.proveedores?.codigo_interno || '').toLowerCase().includes(q) ||
        (c.forma_pago || '').toLowerCase().includes(q) ||
        (c.descripcion || '').toLowerCase().includes(q)
      );
    });
  }, [comprasEnriquecidas, filtroEstatus, fechaDesde, fechaHasta, busquedaCodigo]);

  const totales = useMemo(() => {
    const totalCompras = comprasFiltradas.reduce((a, c) => a + c.total, 0);
    const totalPagado = comprasFiltradas.reduce((a, c) => a + c.pagado, 0);
    const totalPorPagar = comprasFiltradas.reduce((a, c) => a + c.saldo, 0);
    const totalDescuentos = comprasFiltradas.reduce((a, c) => a + c.descuento, 0);
    return { totalCompras, totalPagado, totalPorPagar, totalDescuentos };
  }, [comprasFiltradas]);

  // Resumen financiero por proveedor
  const resumenPorProveedor = useMemo(() => {
    const mapa = {};
    comprasEnriquecidas.forEach((c) => {
      if (!c.proveedor_id) return;
      if (!mapa[c.proveedor_id]) mapa[c.proveedor_id] = { total: 0, pagado: 0, saldo: 0, cant: 0 };
      mapa[c.proveedor_id].total += c.total;
      mapa[c.proveedor_id].pagado += c.pagado;
      mapa[c.proveedor_id].saldo += c.saldo;
      mapa[c.proveedor_id].cant += 1;
    });
    return mapa;
  }, [comprasEnriquecidas]);

  const abrirNuevaCompra = () => {
    setFormCompra({
      numero_factura: siguienteNumeroCompra,
      proveedor_id: proveedores[0]?.id ? String(proveedores[0].id) : '',
      forma_pago: 'Pago Móvil Banesco',
      monto_bruto: '',
      descuento_general: '0',
      estatus_inicial: 'pendiente',
      pago_inicial: '',
      referencia: '',
      fecha_compra: new Date().toISOString().slice(0, 10),
      fecha_vencimiento: '',
      descripcion: '',
    });
    setCreandoProvRapido(proveedores.length === 0);
    setNombreProvRapido('');
    setModalNuevaCompra(true);
  };

  const montoBrutoNum = Math.max(0, parseFloat(formCompra.monto_bruto) || 0);
  const descuentoNum = Math.max(0, parseFloat(formCompra.descuento_general) || 0);
  const montoTotalCalculado = Math.max(0, Number((montoBrutoNum - descuentoNum).toFixed(2)));

  const handleCrearProvRapido = async () => {
    const nombre = nombreProvRapido.trim();
    if (!nombre || guardando) return;
    setGuardando(true);
    const res = await onCrearProveedor({
      codigo_interno: siguienteCodigoProveedor,
      nombre,
      rif: '',
      telefono: '',
      correo: '',
      direccion: '',
    });
    if (res?.ok) {
      setNombreProvRapido('');
      setCreandoProvRapido(false);
      mostrarAviso('ok', `Proveedor "${nombre}" creado. Selecciónalo en la lista.`);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo crear el proveedor');
    }
    setGuardando(false);
  };

  const handleGuardarCompra = async (e) => {
    e.preventDefault();
    if (guardando) return;
    if (!formCompra.proveedor_id) {
      mostrarAviso('error', 'Selecciona o crea un proveedor primero.');
      return;
    }
    if (montoTotalCalculado <= 0) {
      mostrarAviso('error', 'El monto total de la compra debe ser mayor a $0.00.');
      return;
    }

    let pagoInicial = 0;
    if (formCompra.estatus_inicial === 'pagado') {
      pagoInicial = montoTotalCalculado;
    } else if (formCompra.estatus_inicial === 'parcial') {
      pagoInicial = Math.min(
        montoTotalCalculado,
        Math.max(0, parseFloat(formCompra.pago_inicial) || 0)
      );
    }

    setGuardando(true);
    const res = await onCrearCompraProveedor({
      proveedor_id: Number(formCompra.proveedor_id),
      numero_factura: (formCompra.numero_factura.trim() || siguienteNumeroCompra).toUpperCase(),
      descripcion: formCompra.descripcion.trim(),
      forma_pago: formCompra.forma_pago.trim() || 'Transferencia',
      descuento_general: descuentoNum,
      monto_total: montoTotalCalculado,
      fecha_compra: formCompra.fecha_compra,
      fecha_vencimiento: formCompra.fecha_vencimiento || null,
      pago_inicial: pagoInicial,
      metodo_pago: formCompra.forma_pago.trim() || 'Transferencia',
      referencia: formCompra.referencia.trim(),
    });

    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Compra #${formCompra.numero_factura.trim() || siguienteNumeroCompra} registrada por $${fmtMonto(montoTotalCalculado)}.`
      );
      setModalNuevaCompra(false);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar la compra');
    }
    setGuardando(false);
  };

  const abrirModalPago = (compra) => {
    setCompraAPagar(compra);
    setFormPago({
      monto: compra.saldo.toFixed(2),
      metodoPago: compra.forma_pago || 'Pago Móvil Banesco',
      referencia: '',
      fechaPago: new Date().toISOString().slice(0, 10),
      notas: '',
    });
  };

  const handleConfirmarPago = async (e) => {
    e.preventDefault();
    if (!compraAPagar || guardando) return;
    const monto = parseFloat(formPago.monto);
    if (isNaN(monto) || monto <= 0) {
      mostrarAviso('error', 'Ingresa un monto válido mayor a 0.');
      return;
    }
    setGuardando(true);
    const res = await onRegistrarPagoProveedor({
      compraId: compraAPagar.id,
      monto,
      metodoPago: formPago.metodoPago.trim() || 'Transferencia',
      referencia: formPago.referencia.trim(),
      fechaPago: formPago.fechaPago,
      notas: formPago.notas.trim(),
    });
    if (res?.ok) {
      mostrarAviso('ok', `Pago de $${fmtMonto(monto)} aplicado a la compra #${compraAPagar.numeroDisplay}.`);
      setCompraAPagar(null);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar el pago');
    }
    setGuardando(false);
  };

  const handleCrearProveedor = async (e) => {
    e.preventDefault();
    if (!formProv.nombre.trim() || guardando) return;
    setGuardando(true);
    const cod = (formProv.codigo_interno.trim() || siguienteCodigoProveedor).toUpperCase();
    const res = await onCrearProveedor({
      codigo_interno: cod,
      nombre: formProv.nombre.trim(),
      rif: formProv.rif.trim().toUpperCase(),
      telefono: formProv.telefono.trim(),
      correo: formProv.correo.trim().toLowerCase(),
      direccion: formProv.direccion.trim(),
    });
    if (res?.ok) {
      mostrarAviso('ok', `Proveedor "${formProv.nombre.trim()}" (${cod}) registrado.`);
      setFormProv({
        codigo_interno: '',
        nombre: '',
        rif: '',
        telefono: '',
        correo: '',
        direccion: '',
      });
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar el proveedor');
    }
    setGuardando(false);
  };

  const exportarExcelCompras = () => {
    const filas = comprasFiltradas.map((c) => ({
      Número: c.numeroDisplay,
      Fecha: fmtFechaHora(c),
      Proveedor: c.proveedores?.nombre || 'Proveedor',
      'Forma de Pago': c.forma_pago || 'Transferencia',
      'Descuento General ($)': Number(c.descuento.toFixed(2)),
      'Monto Total ($)': Number(c.total.toFixed(2)),
      'Pagado ($)': Number(c.pagado.toFixed(2)),
      'Por Pagar ($)': Number(c.saldo.toFixed(2)),
      Estatus: c.estatus === 'pagado' ? 'Pagada' : c.estatus === 'parcial' ? 'Parcial' : 'Por pagar',
      Descripción: c.descripcion || '',
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Compras');
    XLSX.writeFile(wb, `reporte_compras_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const imprimirComprobanteCompra = (compra) => {
    const ventana = window.open('', '_blank', 'width=760,height=620');
    if (!ventana) {
      mostrarAviso('error', 'Permite ventanas emergentes para imprimir.');
      return;
    }
    const estatusTxt =
      compra.estatus === 'pagado' ? 'PAGADA' : compra.estatus === 'parcial' ? 'ABONO PARCIAL' : 'POR PAGAR';

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Compra #${compra.numeroDisplay}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 28px; color: #0f172a; }
          .card { border: 1px solid #cbd5e1; border-radius: 14px; padding: 22px; max-width: 620px; margin: 0 auto; }
          h1 { margin: 0 0 6px; font-size: 20px; }
          .sub { color: #64748b; font-size: 12px; margin-bottom: 18px; }
          .row { display:flex; justify-content:space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
          .row:last-child { border-bottom: none; }
          .status { font-weight: bold; color: ${compra.estatus === 'pagado' ? '#047857' : '#dc2626'}; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="text-align:right;max-width:620px;margin:0 auto 12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">Imprimir / PDF</button>
        </div>
        <div class="card">
          <h1>Comprobante de Compra #${compra.numeroDisplay}</h1>
          <div class="sub">Fecha: ${fmtFechaHora(compra)}</div>
          <div class="row"><span>Proveedor:</span><strong>${compra.proveedores?.nombre || '—'}</strong></div>
          <div class="row"><span>Forma de Pago:</span><strong>${compra.forma_pago || 'Transferencia'}</strong></div>
          <div class="row"><span>Descuento General:</span><strong>$ ${fmtMonto(compra.descuento)}</strong></div>
          <div class="row"><span>Monto Total:</span><strong>$ ${fmtMonto(compra.total)}</strong></div>
          <div class="row"><span>Pagado:</span><strong>$ ${fmtMonto(compra.pagado)}</strong></div>
          <div class="row"><span>Saldo Pendiente:</span><strong>$ ${fmtMonto(compra.saldo)}</strong></div>
          <div class="row"><span>Estatus:</span><span class="status">${estatusTxt}</span></div>
          ${compra.descripcion ? `<div class="row"><span>Notas:</span><span>${compra.descripcion}</span></div>` : ''}
        </div>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  const proveedoresFiltrados = useMemo(() => {
    const q = busquedaProv.trim().toLowerCase();
    if (!q) return proveedores;
    return proveedores.filter(
      (p) =>
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.codigo_interno || '').toLowerCase().includes(q) ||
        (p.rif || '').toLowerCase().includes(q) ||
        (p.telefono || '').toLowerCase().includes(q)
    );
  }, [proveedores, busquedaProv]);

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Encabezado Principal + Pestañas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Compras y Proveedores
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control de compras por código y fechas, formas de pago, descuentos generales y cuentas
            por pagar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 shadow-xs">
            {[
              { id: 'compras', label: `Compras (${comprasEnriquecidas.length})`, icon: ShoppingBag },
              { id: 'proveedores', label: `Proveedores (${proveedores.length})`, icon: Building2 },
              { id: 'pagos', label: `Pagos (${pagosProveedores.length})`, icon: Receipt },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubvista(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    subvista === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {subvista === 'compras' && (
            <button
              type="button"
              onClick={exportarExcelCompras}
              disabled={comprasFiltradas.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <Download className="w-4 h-4" /> Excel
            </button>
          )}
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

      {/* Datalist global de formas de pago */}
      <datalist id="lista-formas-pago-compras">
        {formasPagoSugeridas.map((fp) => (
          <option key={fp} value={fp} />
        ))}
      </datalist>

      {/* ===================================================================== */}
      {/* SUBVISTA 1: COMPRAS (DISEÑO SOLICITADO POR EL CLIENTE)                */}
      {/* ===================================================================== */}
      {subvista === 'compras' && (
        <div className="space-y-5">
          {/* Barra superior estilo app móvil: Buscar por Código + Desde / Hasta */}
          <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-5 text-white shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-blue-200" />
                <h3 className="text-base font-extrabold tracking-wide uppercase">Compras</h3>
              </div>
              <button
                type="button"
                onClick={abrirNuevaCompra}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-950 hover:bg-slate-900 text-white text-xs font-extrabold shadow-md cursor-pointer transition"
              >
                <Plus className="w-4 h-4" /> Nueva compra
              </button>
            </div>

            {/* Buscador por Código */}
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar por Código, proveedor o forma de pago..."
                value={busquedaCodigo}
                onChange={(e) => setBusquedaCodigo(e.target.value)}
                className="w-full pl-4 pr-11 py-3 rounded-2xl bg-white text-slate-800 placeholder:text-slate-400 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <Search className="w-5 h-5 text-slate-500 absolute right-3.5 top-3" />
            </div>

            {/* Botones de Rango de Fechas: Desde / Hasta */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-slate-950/75 hover:bg-slate-950/90 border border-white/10 cursor-pointer transition">
                <Calendar className="w-4 h-4 text-blue-300 shrink-0" />
                <span className="text-xs font-bold text-blue-200 shrink-0">Desde</span>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="bg-transparent text-white text-xs font-semibold flex-1 focus:outline-none [color-scheme:dark]"
                />
              </label>

              <label className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-slate-950/75 hover:bg-slate-950/90 border border-white/10 cursor-pointer transition">
                <Calendar className="w-4 h-4 text-blue-300 shrink-0" />
                <span className="text-xs font-bold text-blue-200 shrink-0">Hasta</span>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="bg-transparent text-white text-xs font-semibold flex-1 focus:outline-none [color-scheme:dark]"
                />
              </label>
            </div>

            {/* Filtros de Estatus + Limpiar fechas */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'todas', label: `Todas (${comprasEnriquecidas.length})` },
                  {
                    id: 'pendiente',
                    label: `Por pagar (${comprasEnriquecidas.filter((c) => c.estatus === 'pendiente').length})`,
                  },
                  {
                    id: 'parcial',
                    label: `Parcial (${comprasEnriquecidas.filter((c) => c.estatus === 'parcial').length})`,
                  },
                  {
                    id: 'pagado',
                    label: `Pagadas (${comprasEnriquecidas.filter((c) => c.estatus === 'pagado').length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroEstatus(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                      filtroEstatus === f.id
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {(fechaDesde || fechaHasta || busquedaCodigo) && (
                <button
                  type="button"
                  onClick={() => {
                    setFechaDesde('');
                    setFechaHasta('');
                    setBusquedaCodigo('');
                    setFiltroEstatus('todas');
                  }}
                  className="text-xs font-bold text-amber-300 hover:underline cursor-pointer"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          {/* KPIs del rango filtrado */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Total Compras</p>
              <p className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
                $ {fmtMonto(totales.totalCompras)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Total Pagado</p>
              <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                $ {fmtMonto(totales.totalPagado)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Por Pagar</p>
              <p className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                $ {fmtMonto(totales.totalPorPagar)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Descuentos Generales</p>
              <p className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
                $ {fmtMonto(totales.totalDescuentos)}
              </p>
            </div>
          </div>

          {/* Lista de Tarjetas de Compras (idéntico enfoque claro de la captura) */}
          {comprasFiltradas.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm text-slate-500">
                No hay compras registradas con estos filtros.
              </p>
              <button
                type="button"
                onClick={abrirNuevaCompra}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold rounded-full cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Registrar primera compra
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {comprasFiltradas.map((c) => {
                const estatusLabel =
                  c.estatus === 'pagado'
                    ? 'Pagada'
                    : c.estatus === 'parcial'
                      ? `Parcial (Falta $ ${fmtMonto(c.saldo)})`
                      : 'Por pagar';

                const estatusColor =
                  c.estatus === 'pagado'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : c.estatus === 'parcial'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400';

                return (
                  <div
                    key={c.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-slate-800 dark:text-white font-bold text-base">
                          Número:{' '}
                          <span className="font-mono text-blue-600 dark:text-blue-400">
                            {c.numeroDisplay}
                          </span>
                        </p>
                        {c.vencida && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300">
                            <Clock className="w-3 h-3" /> Vencida
                          </span>
                        )}
                      </div>

                      <p className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Fecha:{' '}
                        </span>
                        {fmtFechaHora(c)}
                      </p>

                      <p className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Proveedor:{' '}
                        </span>
                        <strong className="text-slate-800 dark:text-slate-100">
                          {c.proveedores?.nombre || 'Sin proveedor'}
                        </strong>
                      </p>

                      <p className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Forma de Pago:{' '}
                        </span>
                        {c.forma_pago || 'Transferencia'}
                      </p>

                      <p className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Descuento General:{' '}
                        </span>
                        <span className="font-semibold">$ {fmtMonto(c.descuento)}</span>
                      </p>

                      <p className="text-slate-800 dark:text-white">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Monto Total:{' '}
                        </span>
                        <strong className="text-base">$ {fmtMonto(c.total)}</strong>
                      </p>

                      <p className="pt-0.5">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Estatus:{' '}
                        </span>
                        <strong className={estatusColor}>{estatusLabel}</strong>
                      </p>

                      {c.descripcion && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 italic">
                          {c.descripcion}
                        </p>
                      )}
                    </div>

                    {/* Acciones de la tarjeta */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-400">
                        {c.fecha_vencimiento ? `Vence: ${c.fecha_vencimiento}` : 'Sin vencimiento'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {c.saldo > 0.01 && (
                          <button
                            type="button"
                            onClick={() => abrirModalPago(c)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition"
                          >
                            <Wallet className="w-3.5 h-3.5" /> Pagar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => imprimirComprobanteCompra(c)}
                          className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-xl cursor-pointer"
                          title="Imprimir comprobante"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`¿Eliminar la compra #${c.numeroDisplay}?`)) {
                              onEliminarCompraProveedor(c.id);
                            }
                          }}
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl cursor-pointer"
                          title="Eliminar compra"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Botón flotante inferior centrado "Nueva compra" (igual que en la captura) */}
          <div className="fixed bottom-5 left-1/2 md:left-[calc(50%+8rem)] -translate-x-1/2 z-20">
            <button
              type="button"
              onClick={abrirNuevaCompra}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-slate-950 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-sm font-extrabold shadow-2xl border border-white/15 cursor-pointer transition"
            >
              <ShoppingBag className="w-4 h-4" /> Nueva compra
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 2: DIRECTORIO DE PROVEEDORES                                 */}
      {/* ===================================================================== */}
      {subvista === 'proveedores' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCrearProveedor}
            className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
          >
            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
              <Truck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h3>Registrar Nuevo Proveedor</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Código Interno
                </label>
                <input
                  type="text"
                  placeholder={`Auto (${siguienteCodigoProveedor})`}
                  value={formProv.codigo_interno}
                  onChange={(e) => setFormProv({ ...formProv, codigo_interno: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre / Razón Social *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Distribuidora Speed Parts C.A."
                  value={formProv.nombre}
                  onChange={(e) => setFormProv({ ...formProv, nombre: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  RIF
                </label>
                <input
                  type="text"
                  placeholder="J-00000000-0"
                  value={formProv.rif}
                  onChange={(e) => setFormProv({ ...formProv, rif: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Teléfono
                </label>
                <input
                  type="text"
                  placeholder="0414-0000000"
                  value={formProv.telefono}
                  onChange={(e) => setFormProv({ ...formProv, telefono: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Correo
                </label>
                <input
                  type="email"
                  placeholder="proveedor@correo.com"
                  value={formProv.correo}
                  onChange={(e) => setFormProv({ ...formProv, correo: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Dirección
                </label>
                <input
                  type="text"
                  placeholder="Zona / Dirección comercial"
                  value={formProv.direccion}
                  onChange={(e) => setFormProv({ ...formProv, direccion: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-bold rounded-xl cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {guardando ? 'Guardando...' : 'Guardar Proveedor'}
              </button>
            </div>
          </form>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar proveedor por código, nombre o RIF..."
              value={busquedaProv}
              onChange={(e) => setBusquedaProv(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Proveedor</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3 text-right">Comprado</th>
                    <th className="px-4 py-3 text-right">Por Pagar</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {proveedoresFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                        No hay proveedores registrados.
                      </td>
                    </tr>
                  ) : (
                    proveedoresFiltrados.map((p) => {
                      const res = resumenPorProveedor[p.id] || { total: 0, saldo: 0, cant: 0 };
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              {p.codigo_interno && (
                                <span className="font-mono text-[11px] font-bold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded">
                                  {p.codigo_interno}
                                </span>
                              )}
                              {p.rif && (
                                <span className="font-mono text-[11px] bg-slate-800 text-white px-1.5 py-0.5 rounded">
                                  {p.rif}
                                </span>
                              )}
                            </div>
                            <p className="font-bold text-slate-800 dark:text-white mt-1">
                              {p.nombre}
                            </p>
                            {p.direccion && (
                              <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 shrink-0" /> {p.direccion}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                            {p.telefono && (
                              <p className="flex items-center gap-1">
                                <Phone className="w-3 h-3 text-slate-400" /> {p.telefono}
                              </p>
                            )}
                            {p.correo && (
                              <p className="flex items-center gap-1">
                                <Mail className="w-3 h-3 text-slate-400" /> {p.correo}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <p className="font-bold text-slate-800 dark:text-white">
                              $ {fmtMonto(res.total)}
                            </p>
                            <p className="text-[11px] text-slate-500">{res.cant} compra(s)</p>
                          </td>
                          <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                            <span
                              className={
                                res.saldo > 0.01
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }
                            >
                              $ {fmtMonto(res.saldo)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`¿Desactivar al proveedor "${p.nombre}"?`)) {
                                  onEliminarProveedor(p.id);
                                }
                              }}
                              className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                              title="Eliminar proveedor"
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
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 3: HISTORIAL DE PAGOS A PROVEEDORES                          */}
      {/* ===================================================================== */}
      {subvista === 'pagos' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Compra #</th>
                  <th className="px-4 py-3">Proveedor</th>
                  <th className="px-4 py-3">Forma de Pago / Ref.</th>
                  <th className="px-4 py-3">Notas</th>
                  <th className="px-4 py-3 text-right">Monto Pagado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {pagosProveedores.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-5 py-8 text-center text-slate-400">
                      Aún no hay pagos registrados a proveedores.
                    </td>
                  </tr>
                ) : (
                  pagosProveedores.map((pg) => (
                    <tr key={pg.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {pg.fecha_pago}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        {pg.compras_proveedores?.numero_factura || `#${pg.compra_id}`}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                        {pg.proveedores?.nombre || 'Proveedor'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold">{pg.metodo_pago}</span>
                        {pg.referencia && (
                          <span className="text-slate-500"> · Ref: {pg.referencia}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{pg.notas || '—'}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        $ {fmtMonto(pg.monto)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: NUEVA COMPRA                                                   */}
      {/* ===================================================================== */}
      {modalNuevaCompra && (
        <div
          onClick={() => !guardando && setModalNuevaCompra(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGuardarCompra}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-600 text-white">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-base text-slate-800 dark:text-white">
                    Nueva Compra
                  </h4>
                  <p className="text-xs text-slate-500">
                    Registra el código, forma de pago, descuento y estatus
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalNuevaCompra(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Número / Código *
                </label>
                <input
                  type="text"
                  required
                  value={formCompra.numero_factura}
                  onChange={(e) =>
                    setFormCompra({ ...formCompra, numero_factura: e.target.value })
                  }
                  placeholder={siguienteNumeroCompra}
                  className={`${inputBase} font-mono font-bold`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Fecha de Compra *
                </label>
                <input
                  type="date"
                  required
                  value={formCompra.fecha_compra}
                  onChange={(e) => setFormCompra({ ...formCompra, fecha_compra: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            {/* Selector de proveedor + botón rápido + */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Proveedor *
                </label>
                <button
                  type="button"
                  onClick={() => setCreandoProvRapido(!creandoProvRapido)}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {creandoProvRapido ? 'Cancelar alta rápida' : '+ Crear proveedor rápido'}
                </button>
              </div>

              <select
                required
                value={formCompra.proveedor_id}
                onChange={(e) => setFormCompra({ ...formCompra, proveedor_id: e.target.value })}
                className={inputBase}
              >
                <option value="">-- Selecciona un proveedor --</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo_interno ? `[${p.codigo_interno}] ` : ''}
                    {p.nombre}
                  </option>
                ))}
              </select>

              {creandoProvRapido && (
                <div className="flex gap-2 p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900">
                  <input
                    type="text"
                    placeholder="Nombre del proveedor nuevo..."
                    value={nombreProvRapido}
                    onChange={(e) => setNombreProvRapido(e.target.value)}
                    className={`flex-1 ${inputBase}`}
                  />
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={handleCrearProvRapido}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer shrink-0"
                  >
                    Añadir
                  </button>
                </div>
              )}
            </div>

            {/* Forma de Pago */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Forma de Pago *
              </label>
              <input
                type="text"
                required
                list="lista-formas-pago-compras"
                placeholder="Ej: Pago Móvil Banesco, Transferencia, Efectivo ($)..."
                value={formCompra.forma_pago}
                onChange={(e) => setFormCompra({ ...formCompra, forma_pago: e.target.value })}
                className={inputBase}
              />
            </div>

            {/* Monto Bruto, Descuento General y Total Calculado */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Monto Bruto ($) *
                </label>
                <div className="relative">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="150.00"
                    value={formCompra.monto_bruto}
                    onChange={(e) => setFormCompra({ ...formCompra, monto_bruto: e.target.value })}
                    className={`${inputBase} pl-8`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Descuento General ($)
                </label>
                <div className="relative">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formCompra.descuento_general}
                    onChange={(e) =>
                      setFormCompra({ ...formCompra, descuento_general: e.target.value })
                    }
                    className={`${inputBase} pl-8`}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                Monto Total de Compra
              </span>
              <span className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                $ {fmtMonto(montoTotalCalculado)}
              </span>
            </div>

            {/* Estatus Inicial + Fecha de Vencimiento */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Estatus Inicial
                </label>
                <select
                  value={formCompra.estatus_inicial}
                  onChange={(e) =>
                    setFormCompra({ ...formCompra, estatus_inicial: e.target.value })
                  }
                  className={inputBase}
                >
                  <option value="pendiente">Por pagar</option>
                  <option value="pagado">Pagada</option>
                  <option value="parcial">Abono parcial</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vencimiento (opcional)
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

            {formCompra.estatus_inicial === 'parcial' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Abono Inicial ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={montoTotalCalculado}
                    required
                    value={formCompra.pago_inicial}
                    onChange={(e) => setFormCompra({ ...formCompra, pago_inicial: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Referencia de Pago
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Ref #123456"
                    value={formCompra.referencia}
                    onChange={(e) => setFormCompra({ ...formCompra, referencia: e.target.value })}
                    className={inputBase}
                  />
                </div>
              </div>
            )}

            {formCompra.estatus_inicial === 'pagado' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Referencia de Pago (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Pago Móvil #987654"
                  value={formCompra.referencia}
                  onChange={(e) => setFormCompra({ ...formCompra, referencia: e.target.value })}
                  className={inputBase}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Descripción / Mercancía (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: Lote de filtros, bujías y accesorios..."
                value={formCompra.descripcion}
                onChange={(e) => setFormCompra({ ...formCompra, descripcion: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setModalNuevaCompra(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-5 py-2 text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Guardando...' : 'Guardar Compra'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: REGISTRAR PAGO A PROVEEDOR                                     */}
      {/* ===================================================================== */}
      {compraAPagar && (
        <div
          onClick={() => !guardando && setCompraAPagar(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarPago}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-lg text-slate-800 dark:text-white">
                  Pagar Compra #{compraAPagar.numeroDisplay}
                </h4>
                <p className="text-xs text-slate-500">
                  {compraAPagar.proveedores?.nombre || 'Proveedor'}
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
                <p className="font-bold">$ {fmtMonto(compraAPagar.total)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50">
                <p className="text-emerald-700 dark:text-emerald-300">Pagado</p>
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  $ {fmtMonto(compraAPagar.pagado)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50">
                <p className="text-rose-600 dark:text-rose-400">Por Pagar</p>
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  $ {fmtMonto(compraAPagar.saldo)}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Monto a pagar ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={compraAPagar.saldo}
                  required
                  value={formPago.monto}
                  onChange={(e) => setFormPago({ ...formPago, monto: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Forma de Pago
                </label>
                <input
                  type="text"
                  list="lista-formas-pago-compras"
                  value={formPago.metodoPago}
                  onChange={(e) => setFormPago({ ...formPago, metodoPago: e.target.value })}
                  className={inputBase}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Referencia
                  </label>
                  <input
                    type="text"
                    placeholder="#123456"
                    value={formPago.referencia}
                    onChange={(e) => setFormPago({ ...formPago, referencia: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Fecha Pago
                  </label>
                  <input
                    type="date"
                    value={formPago.fechaPago}
                    onChange={(e) => setFormPago({ ...formPago, fechaPago: e.target.value })}
                    className={inputBase}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  placeholder="Observación opcional"
                  value={formPago.notas}
                  onChange={(e) => setFormPago({ ...formPago, notas: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={guardando}
                onClick={() => setCompraAPagar(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Registrando...' : 'Confirmar Pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}