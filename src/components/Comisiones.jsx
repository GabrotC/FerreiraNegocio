import { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Percent, Calendar, Download, Printer, Search, Users, DollarSign,
  Banknote, FileText, CheckCircle2, AlertCircle, Save, Receipt, Eye, X,
} from 'lucide-react';

const fmtMonto = (val) =>
  Number(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const fechaLocalISO = (fechaInput) => {
  if (!fechaInput) return '';
  const d = new Date(fechaInput);
  if (isNaN(d.getTime())) return String(fechaInput).slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const hoyISO = () => fechaLocalISO(new Date());

const inicioMesISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const haceDiasISO = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return fechaLocalISO(d);
};

const rangoMesAnterior = () => {
  const d = new Date();
  const ini = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const fin = new Date(d.getFullYear(), d.getMonth(), 0);
  return { desde: fechaLocalISO(ini), hasta: fechaLocalISO(fin) };
};

const escHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export default function Comisiones({
  esAdmin,
  ventas = [],
  pagosClientes = [],
  usuarios = [],
  metodosPago = [],
  config,
  onGuardarConfig,
}) {
  const [subvista, setSubvista] = useState('resumen'); // resumen | detalle
  const [baseCalculo, setBaseCalculo] = useState('ventas'); // ventas | cobros
  const [fechaDesde, setFechaDesde] = useState(() => inicioMesISO());
  const [fechaHasta, setFechaHasta] = useState(() => hoyISO());
  const [filtroVendedor, setFiltroVendedor] = useState('todos');
  const [busqueda, setBusqueda] = useState('');

  // Porcentajes configurables (por defecto 10% USD y 7% Bolívares)
  const [pctUsd, setPctUsd] = useState(() => String(config?.comision_usd_pct ?? 10));
  const [pctBs, setPctBs] = useState(() => String(config?.comision_bs_pct ?? 7));
  const [guardandoPct, setGuardandoPct] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  // Modal de detalle individual de un vendedor
  const [vendedorModal, setVendedorModal] = useState(null);

  useEffect(() => {
    if (config?.comision_usd_pct !== undefined && config?.comision_usd_pct !== null) {
      setPctUsd(String(config.comision_usd_pct));
    }
    if (config?.comision_bs_pct !== undefined && config?.comision_bs_pct !== null) {
      setPctBs(String(config.comision_bs_pct));
    }
  }, [config?.comision_usd_pct, config?.comision_bs_pct]);

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const tasaBcvActual = Math.max(1, Number(config?.tasa_bcv || 1));
  const nombreEmpresa = config?.nombre_empresa || 'INVERSIONES EL EXITO GRANDE, C.A.';
  const comisionUsdPct = Math.max(0, Math.min(100, parseFloat(pctUsd) || 0));
  const comisionBsPct = Math.max(0, Math.min(100, parseFloat(pctBs) || 0));

  // Mapa rápido de métodos de pago -> moneda ('USD' o 'VES')
  const mapaMonedaMetodo = useMemo(() => {
    const mapa = {};
    (metodosPago || []).forEach((m) => {
      if (m.nombre && m.moneda) {
        mapa[m.nombre.trim().toLowerCase()] = m.moneda.toUpperCase();
      }
    });
    return mapa;
  }, [metodosPago]);

  const detectarMoneda = (metodoPago) => {
    const norm = String(metodoPago || '').trim().toLowerCase();
    if (norm && mapaMonedaMetodo[norm]) return mapaMonedaMetodo[norm];
    if (
      /(pago m[oó]vil|punto|transferencia|bol[ií]var|\bbs\b|biopago|banesco|mercantil|bdv|provincial|bancaribe|bnc)/.test(
        norm
      )
    ) {
      return 'VES';
    }
    return 'USD';
  };

  // Mapa de perfiles para mostrar nombre y código interno del vendedor
  const mapaPerfiles = useMemo(() => {
    const mapa = {};
    (usuarios || []).forEach((u) => {
      mapa[u.id] = u;
    });
    (ventas || []).forEach((v) => {
      if (v.vendedor_id && v.perfiles && !mapa[v.vendedor_id]) {
        mapa[v.vendedor_id] = {
          id: v.vendedor_id,
          nombre: v.perfiles.nombre,
          codigo_interno: v.perfiles.codigo_interno || '',
          usuario: v.perfiles.usuario || '',
        };
      }
    });
    return mapa;
  }, [usuarios, ventas]);

  const mapaVentas = useMemo(() => {
    const mapa = {};
    (ventas || []).forEach((v) => {
      mapa[v.id] = v;
    });
    return mapa;
  }, [ventas]);

  const listaVendedoresSelect = useMemo(() => {
    return Object.values(mapaPerfiles).sort((a, b) =>
      String(a.nombre || '').localeCompare(String(b.nombre || ''))
    );
  }, [mapaPerfiles]);

  // Construir filas unificadas según la base elegida (Ventas Aprobadas vs Cobros Recibidos)
  const operacionesCalculadas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const registros = [];

    if (baseCalculo === 'ventas') {
      (ventas || [])
        .filter((v) => v.estado === 'aprobado')
        .forEach((v) => {
          const f = fechaLocalISO(v.fecha);
          if (fechaDesde && f < fechaDesde) return;
          if (fechaHasta && f > fechaHasta) return;
          if (filtroVendedor !== 'todos' && String(v.vendedor_id) !== String(filtroVendedor)) {
            return;
          }

          const metodo = v.metodo_pago || 'Efectivo ($)';
          const moneda = detectarMoneda(metodo);
          const montoUsd = Number(v.total || 0);
          const tasa = Number(v.tasa_bcv_aplicada || 0) > 1 ? Number(v.tasa_bcv_aplicada) : tasaBcvActual;
          const montoBs = moneda === 'VES' ? montoUsd * tasa : 0;
          const pct = moneda === 'VES' ? comisionBsPct : comisionUsdPct;
          const comisionUsd = Number(((montoUsd * pct) / 100).toFixed(2));
          const comisionBs = moneda === 'VES' ? Number(((montoBs * pct) / 100).toFixed(2)) : 0;

          const vend = mapaPerfiles[v.vendedor_id] || v.perfiles || {};
          const item = {
            id: `v_${v.id}`,
            fecha: v.fecha,
            fechaISO: f,
            documento: v.numero_documento || `NE-${String(v.id).padStart(5, '0')}`,
            cliente: v.clientes?.razon_social || 'Cliente General / Mostrador',
            vendedorId: v.vendedor_id || 'sin_vendedor',
            vendedorNombre: vend.nombre || 'Usuario',
            vendedorCodigo: vend.codigo_interno || '',
            metodoPago: metodo,
            referencia: v.condicion_pago === 'credito' ? `Crédito ${v.dias_credito || 0}d` : 'Contado',
            moneda,
            tasaAplicada: tasa,
            montoUsd,
            montoBs,
            pctAplicado: pct,
            comisionUsd,
            comisionBs,
          };

          if (q) {
            const hay =
              item.documento.toLowerCase().includes(q) ||
              item.cliente.toLowerCase().includes(q) ||
              item.vendedorNombre.toLowerCase().includes(q) ||
              item.vendedorCodigo.toLowerCase().includes(q) ||
              item.metodoPago.toLowerCase().includes(q);
            if (!hay) return;
          }

          registros.push(item);
        });
    } else {
      (pagosClientes || []).forEach((p) => {
        const f = fechaLocalISO(p.fecha);
        if (fechaDesde && f < fechaDesde) return;
        if (fechaHasta && f > fechaHasta) return;
        if (filtroVendedor !== 'todos' && String(p.vendedor_id) !== String(filtroVendedor)) {
          return;
        }

        const ventaRel = mapaVentas[p.venta_id];
        const metodo = p.metodo_pago || ventaRel?.metodo_pago || 'Efectivo ($)';
        const moneda = detectarMoneda(metodo);
        const montoUsd = Number(p.monto || 0);
        const tasa =
          Number(ventaRel?.tasa_bcv_aplicada || 0) > 1
            ? Number(ventaRel.tasa_bcv_aplicada)
            : tasaBcvActual;
        const montoBs = moneda === 'VES' ? montoUsd * tasa : 0;
        const pct = moneda === 'VES' ? comisionBsPct : comisionUsdPct;
        const comisionUsd = Number(((montoUsd * pct) / 100).toFixed(2));
        const comisionBs = moneda === 'VES' ? Number(((montoBs * pct) / 100).toFixed(2)) : 0;

        const vend = mapaPerfiles[p.vendedor_id] || ventaRel?.perfiles || {};
        const item = {
          id: `p_${p.id}`,
          fecha: p.fecha,
          fechaISO: f,
          documento: p.ventas?.numero_documento || ventaRel?.numero_documento || `#${p.venta_id}`,
          cliente: p.clientes?.razon_social || ventaRel?.clientes?.razon_social || 'Cliente General',
          vendedorId: p.vendedor_id || 'sin_vendedor',
          vendedorNombre: vend.nombre || 'Usuario',
          vendedorCodigo: vend.codigo_interno || '',
          metodoPago: metodo,
          referencia: p.referencia_pago || 'Abono',
          moneda,
          tasaAplicada: tasa,
          montoUsd,
          montoBs,
          pctAplicado: pct,
          comisionUsd,
          comisionBs,
        };

        if (q) {
          const hay =
            item.documento.toLowerCase().includes(q) ||
            item.cliente.toLowerCase().includes(q) ||
            item.vendedorNombre.toLowerCase().includes(q) ||
            item.vendedorCodigo.toLowerCase().includes(q) ||
            item.metodoPago.toLowerCase().includes(q);
          if (!hay) return;
        }

        registros.push(item);
      });
    }

    return registros.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }, [
    baseCalculo,
    ventas,
    pagosClientes,
    fechaDesde,
    fechaHasta,
    filtroVendedor,
    busqueda,
    mapaMonedaMetodo,
    mapaPerfiles,
    mapaVentas,
    comisionUsdPct,
    comisionBsPct,
    tasaBcvActual,
  ]);

  // Consolidado por vendedor (Reporte General)
  const resumenPorVendedor = useMemo(() => {
    const mapa = {};
    operacionesCalculadas.forEach((op) => {
      if (!mapa[op.vendedorId]) {
        mapa[op.vendedorId] = {
          vendedorId: op.vendedorId,
          nombre: op.vendedorNombre,
          codigo: op.vendedorCodigo,
          operaciones: 0,
          cantUsd: 0,
          vendidoUsd: 0,
          comisionEnUsd: 0,
          cantBs: 0,
          vendidoBsEnUsd: 0,
          vendidoBsMonto: 0,
          comisionDeBsEnUsd: 0,
          comisionDeBsMonto: 0,
          totalVendidoUsd: 0,
          totalComisionUsd: 0,
          detalle: [],
        };
      }
      const r = mapa[op.vendedorId];
      r.operaciones += 1;
      r.totalVendidoUsd += op.montoUsd;
      r.totalComisionUsd += op.comisionUsd;
      r.detalle.push(op);

      if (op.moneda === 'VES') {
        r.cantBs += 1;
        r.vendidoBsEnUsd += op.montoUsd;
        r.vendidoBsMonto += op.montoBs;
        r.comisionDeBsEnUsd += op.comisionUsd;
        r.comisionDeBsMonto += op.comisionBs;
      } else {
        r.cantUsd += 1;
        r.vendidoUsd += op.montoUsd;
        r.comisionEnUsd += op.comisionUsd;
      }
    });

    return Object.values(mapa).sort((a, b) => b.totalComisionUsd - a.totalComisionUsd);
  }, [operacionesCalculadas]);

  const totalesGenerales = useMemo(() => {
    return resumenPorVendedor.reduce(
      (acc, r) => ({
        operaciones: acc.operaciones + r.operaciones,
        vendidoUsd: acc.vendidoUsd + r.vendidoUsd,
        comisionEnUsd: acc.comisionEnUsd + r.comisionEnUsd,
        vendidoBsEnUsd: acc.vendidoBsEnUsd + r.vendidoBsEnUsd,
        vendidoBsMonto: acc.vendidoBsMonto + r.vendidoBsMonto,
        comisionDeBsEnUsd: acc.comisionDeBsEnUsd + r.comisionDeBsEnUsd,
        comisionDeBsMonto: acc.comisionDeBsMonto + r.comisionDeBsMonto,
        totalVendidoUsd: acc.totalVendidoUsd + r.totalVendidoUsd,
        totalComisionUsd: acc.totalComisionUsd + r.totalComisionUsd,
      }),
      {
        operaciones: 0,
        vendidoUsd: 0,
        comisionEnUsd: 0,
        vendidoBsEnUsd: 0,
        vendidoBsMonto: 0,
        comisionDeBsEnUsd: 0,
        comisionDeBsMonto: 0,
        totalVendidoUsd: 0,
        totalComisionUsd: 0,
      }
    );
  }, [resumenPorVendedor]);

  const aplicarRangoRapido = (tipo) => {
    const hoy = hoyISO();
    if (tipo === 'hoy') {
      setFechaDesde(hoy);
      setFechaHasta(hoy);
    } else if (tipo === '7d') {
      setFechaDesde(haceDiasISO(6));
      setFechaHasta(hoy);
    } else if (tipo === '15d') {
      setFechaDesde(haceDiasISO(14));
      setFechaHasta(hoy);
    } else if (tipo === 'mes') {
      setFechaDesde(inicioMesISO());
      setFechaHasta(hoy);
    } else if (tipo === 'mes_ant') {
      const r = rangoMesAnterior();
      setFechaDesde(r.desde);
      setFechaHasta(r.hasta);
    } else {
      setFechaDesde('');
      setFechaHasta('');
    }
  };

  const etiquetaPeriodo =
    fechaDesde && fechaHasta
      ? `${fechaDesde} al ${fechaHasta}`
      : fechaDesde
        ? `Desde ${fechaDesde}`
        : fechaHasta
          ? `Hasta ${fechaHasta}`
          : 'Todo el historial';

  const handleGuardarPorcentajes = async () => {
    if (!esAdmin || !onGuardarConfig || guardandoPct) return;
    setGuardandoPct(true);
    const res = await onGuardarConfig({
      comision_usd_pct: comisionUsdPct,
      comision_bs_pct: comisionBsPct,
    });
    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Porcentajes guardados: ${comisionUsdPct}% en Dólares y ${comisionBsPct}% en Bolívares.`
      );
    } else {
      mostrarAviso('error', res?.error || 'No se pudieron guardar los porcentajes');
    }
    setGuardandoPct(false);
  };

  // ===========================================================================
  // EXPORTAR EXCEL (2 HOJAS: RESUMEN POR VENDEDOR + DETALLE DE OPERACIONES)
  // ===========================================================================
  const exportarExcel = () => {
    const hojaResumen = resumenPorVendedor.map((r) => ({
      Código: r.codigo || '—',
      Vendedor: r.nombre,
      Operaciones: r.operaciones,
      'Vendido en USD ($)': Number(r.vendidoUsd.toFixed(2)),
      [`Comisión USD (${comisionUsdPct}%) ($)`]: Number(r.comisionEnUsd.toFixed(2)),
      'Vendido en Bs (Ref $)': Number(r.vendidoBsEnUsd.toFixed(2)),
      'Vendido en Bs (Bs)': Number(r.vendidoBsMonto.toFixed(2)),
      [`Comisión Bs (${comisionBsPct}%) ($)`]: Number(r.comisionDeBsEnUsd.toFixed(2)),
      [`Comisión Bs (${comisionBsPct}%) (Bs)`]: Number(r.comisionDeBsMonto.toFixed(2)),
      'Total Vendido ($)': Number(r.totalVendidoUsd.toFixed(2)),
      'Total Comisión a Pagar ($)': Number(r.totalComisionUsd.toFixed(2)),
    }));

    const hojaDetalle = operacionesCalculadas.map((op) => ({
      Fecha: new Date(op.fecha).toLocaleDateString('es-VE'),
      Documento: op.documento,
      Vendedor: op.vendedorNombre,
      Cliente: op.cliente,
      'Método de Pago': op.metodoPago,
      Moneda: op.moneda === 'VES' ? 'Bolívares (Bs)' : 'Dólares ($)',
      'Base ($)': Number(op.montoUsd.toFixed(2)),
      'Base (Bs)': op.moneda === 'VES' ? Number(op.montoBs.toFixed(2)) : 0,
      '% Comisión': `${op.pctAplicado}%`,
      'Comisión ($)': Number(op.comisionUsd.toFixed(2)),
      'Comisión (Bs)': op.moneda === 'VES' ? Number(op.comisionBs.toFixed(2)) : 0,
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaResumen), 'Resumen Comisiones');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaDetalle), 'Detalle Operaciones');
    XLSX.writeFile(wb, `reporte_comisiones_${hoyISO()}.xlsx`);
  };

  // ===========================================================================
  // IMPRIMIR / GUARDAR PDF: REPORTE GENERAL DE COMISIONES PARA COBRANZA
  // ===========================================================================
  const imprimirReporteGeneral = () => {
    const ventana = window.open('', '_blank', 'width=1050,height=780');
    if (!ventana) {
      mostrarAviso('error', 'Permite ventanas emergentes para imprimir el reporte.');
      return;
    }

    const filas = resumenPorVendedor
      .map(
        (r) => `
        <tr>
          <td><strong>${escHtml(r.nombre)}</strong>${r.codigo ? ` <small>(${escHtml(r.codigo)})</small>` : ''}</td>
          <td style="text-align:center">${r.operaciones}</td>
          <td style="text-align:right">$ ${fmtMonto(r.vendidoUsd)}</td>
          <td style="text-align:right;color:#047857"><strong>$ ${fmtMonto(r.comisionEnUsd)}</strong></td>
          <td style="text-align:right">$ ${fmtMonto(r.vendidoBsEnUsd)}<br/><small style="color:#64748b">Bs ${fmtMonto(r.vendidoBsMonto)}</small></td>
          <td style="text-align:right;color:#b45309"><strong>$ ${fmtMonto(r.comisionDeBsEnUsd)}</strong><br/><small style="color:#64748b">Bs ${fmtMonto(r.comisionDeBsMonto)}</small></td>
          <td style="text-align:right;font-size:13px"><strong>$ ${fmtMonto(r.totalComisionUsd)}</strong></td>
        </tr>
      `
      )
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Reporte de Comisiones — ${escHtml(nombreEmpresa)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
          .head { display:flex; justify-content:space-between; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          p { margin: 3px 0; font-size: 12px; color: #475569; }
          .kpis { display:grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
          .kpi span { font-size: 10.5px; color: #64748b; display:block; }
          .kpi strong { font-size: 15px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; text-transform: uppercase; font-size: 10px; }
          tfoot td { background: #f8fafc; font-weight: bold; }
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
            <h2 style="margin:0;font-size:16px">REPORTE DE COMISIONES</h2>
            <p><strong>Período:</strong> ${escHtml(etiquetaPeriodo)}</p>
            <p><strong>Base:</strong> ${baseCalculo === 'ventas' ? 'Ventas Aprobadas' : 'Cobros Recibidos (Haber)'}</p>
            <p><strong>Tasas Comisión:</strong> USD ${comisionUsdPct}% · Bolívares ${comisionBsPct}%</p>
          </div>
        </div>
        <div class="no-print" style="text-align:right;margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">Imprimir / Guardar PDF</button>
        </div>
        <div class="kpis">
          <div class="kpi"><span>Vendido en Dólares ($)</span><strong>$ ${fmtMonto(totalesGenerales.vendidoUsd)}</strong></div>
          <div class="kpi"><span>Comisión USD (${comisionUsdPct}%)</span><strong style="color:#047857">$ ${fmtMonto(totalesGenerales.comisionEnUsd)}</strong></div>
          <div class="kpi"><span>Vendido en Bolívares</span><strong>$ ${fmtMonto(totalesGenerales.vendidoBsEnUsd)}</strong><span style="font-size:10px">Bs ${fmtMonto(totalesGenerales.vendidoBsMonto)}</span></div>
          <div class="kpi"><span>Total Comisiones a Pagar</span><strong style="color:#4f46e5">$ ${fmtMonto(totalesGenerales.totalComisionUsd)}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Vendedor</th>
              <th style="text-align:center">Ops.</th>
              <th style="text-align:right">Vendido USD</th>
              <th style="text-align:right">Com. USD (${comisionUsdPct}%)</th>
              <th style="text-align:right">Vendido Bs</th>
              <th style="text-align:right">Com. Bs (${comisionBsPct}%)</th>
              <th style="text-align:right">Total Com. ($)</th>
            </tr>
          </thead>
          <tbody>${filas || '<tr><td colspan="7" style="text-align:center">Sin registros en este período</td></tr>'}</tbody>
          <tfoot>
            <tr>
              <td>TOTAL GENERAL (${resumenPorVendedor.length} vendedores)</td>
              <td style="text-align:center">${totalesGenerales.operaciones}</td>
              <td style="text-align:right">$ ${fmtMonto(totalesGenerales.vendidoUsd)}</td>
              <td style="text-align:right;color:#047857">$ ${fmtMonto(totalesGenerales.comisionEnUsd)}</td>
              <td style="text-align:right">$ ${fmtMonto(totalesGenerales.vendidoBsEnUsd)}<br/><small>Bs ${fmtMonto(totalesGenerales.vendidoBsMonto)}</small></td>
              <td style="text-align:right;color:#b45309">$ ${fmtMonto(totalesGenerales.comisionDeBsEnUsd)}<br/><small>Bs ${fmtMonto(totalesGenerales.comisionDeBsMonto)}</small></td>
              <td style="text-align:right">$ ${fmtMonto(totalesGenerales.totalComisionUsd)}</td>
            </tr>
          </tfoot>
        </table>
        <div class="firmas">
          <div class="firma">Elaborado por (Cobranza)</div>
          <div class="firma">Aprobado por (Administración)</div>
        </div>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  // ===========================================================================
  // IMPRIMIR LIQUIDACIÓN INDIVIDUAL DE UN VENDEDOR
  // ===========================================================================
  const imprimirLiquidacionVendedor = (vend) => {
    const ventana = window.open('', '_blank', 'width=960,height=740');
    if (!ventana) {
      mostrarAviso('error', 'Permite ventanas emergentes para imprimir.');
      return;
    }

    const filas = vend.detalle
      .map(
        (op) => `
        <tr>
          <td>${new Date(op.fecha).toLocaleDateString('es-VE')}</td>
          <td><strong>${escHtml(op.documento)}</strong></td>
          <td>${escHtml(op.cliente)}</td>
          <td>${escHtml(op.metodoPago)}</td>
          <td style="text-align:center">${op.moneda === 'VES' ? `Bs (${op.pctAplicado}%)` : `USD (${op.pctAplicado}%)`}</td>
          <td style="text-align:right">$ ${fmtMonto(op.montoUsd)}${op.moneda === 'VES' ? `<br/><small>Bs ${fmtMonto(op.montoBs)}</small>` : ''}</td>
          <td style="text-align:right;color:#047857"><strong>$ ${fmtMonto(op.comisionUsd)}</strong>${op.moneda === 'VES' ? `<br/><small>Bs ${fmtMonto(op.comisionBs)}</small>` : ''}</td>
        </tr>
      `
      )
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Liquidación Comisiones — ${escHtml(vend.nombre)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
          .head { display:flex; justify-content:space-between; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          p { margin: 3px 0; font-size: 12px; color: #475569; }
          .resumen { display:grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
          .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
          .box span { font-size: 11px; color: #64748b; display:block; }
          .box strong { font-size: 15px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; text-transform: uppercase; font-size: 10px; }
          .firmas { display:flex; justify-content:space-between; margin-top: 50px; font-size: 12px; }
          .firma { width: 42%; border-top: 1px solid #475569; padding-top: 6px; text-align: center; }
          @media print { .no-print { display:none; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h1>${escHtml(nombreEmpresa)}</h1>
            <p>${escHtml([config?.rif_empresa, config?.telefono_empresa].filter(Boolean).join(' · '))}</p>
          </div>
          <div style="text-align:right">
            <h2 style="margin:0;font-size:15px">LIQUIDACIÓN DE COMISIONES</h2>
            <p><strong>Vendedor:</strong> ${escHtml(vend.nombre)} ${vend.codigo ? `(${escHtml(vend.codigo)})` : ''}</p>
            <p><strong>Período:</strong> ${escHtml(etiquetaPeriodo)}</p>
          </div>
        </div>
        <div class="no-print" style="text-align:right;margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">Imprimir / Guardar PDF</button>
        </div>
        <div class="resumen">
          <div class="box"><span>En Dólares (${comisionUsdPct}%)</span><strong>$ ${fmtMonto(vend.comisionEnUsd)}</strong><span style="font-size:10px">Base: $ ${fmtMonto(vend.vendidoUsd)} (${vend.cantUsd} ops)</span></div>
          <div class="box"><span>En Bolívares (${comisionBsPct}%)</span><strong>$ ${fmtMonto(vend.comisionDeBsEnUsd)}</strong><span style="font-size:10px">Bs ${fmtMonto(vend.comisionDeBsMonto)} (Base: Bs ${fmtMonto(vend.vendidoBsMonto)})</span></div>
          <div class="box" style="background:#f0fdf4;border-color:#86efac"><span>TOTAL COMISIÓN A PAGAR</span><strong style="color:#047857;font-size:18px">$ ${fmtMonto(vend.totalComisionUsd)}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Fecha</th><th>Documento</th><th>Cliente</th><th>Método</th><th style="text-align:center">Moneda</th>
              <th style="text-align:right">Base</th><th style="text-align:right">Comisión</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
        </table>
        <div class="firmas">
          <div class="firma">Administración / Cobranza</div>
          <div class="firma">Recibido Conforme: ${escHtml(vend.nombre)}</div>
        </div>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  const inputBase =
    'px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Encabezado + Exportación */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Cálculo y Reporte de Comisiones
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cálculo separado en Dólares ({comisionUsdPct}%) y Bolívares ({comisionBsPct}%) con
            reporte general para Cobranza y liquidación por vendedor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={imprimirReporteGeneral}
            disabled={resumenPorVendedor.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Reporte PDF (Cobranza)
          </button>

          <button
            type="button"
            onClick={exportarExcel}
            disabled={resumenPorVendedor.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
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

      {/* Barra de Configuración de Porcentajes + Base de Cálculo + Fechas */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          {/* Base de cálculo */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500">Calcular sobre:</span>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setBaseCalculo('ventas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  baseCalculo === 'ventas'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Ventas Aprobadas
              </button>
              <button
                type="button"
                onClick={() => setBaseCalculo('cobros')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  baseCalculo === 'cobros'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Cobros Recibidos (Haber)
              </button>
            </div>
          </div>

          {/* Porcentajes USD y Bolívares */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900">
              <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="font-bold text-emerald-800 dark:text-emerald-300">USD:</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={pctUsd}
                onChange={(e) => setPctUsd(e.target.value)}
                className="w-14 px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-lg text-center font-extrabold"
              />
              <span className="font-bold text-emerald-700 dark:text-emerald-300">%</span>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900">
              <Banknote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="font-bold text-amber-800 dark:text-amber-300">Bolívares:</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={pctBs}
                onChange={(e) => setPctBs(e.target.value)}
                className="w-14 px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-lg text-center font-extrabold"
              />
              <span className="font-bold text-amber-700 dark:text-amber-300">%</span>
            </div>

            {esAdmin && onGuardarConfig && (
              <button
                type="button"
                disabled={guardandoPct}
                onClick={handleGuardarPorcentajes}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl cursor-pointer"
                title="Guardar porcentajes como predeterminados"
              >
                <Save className="w-3.5 h-3.5" /> {guardandoPct ? '...' : 'Guardar %'}
              </button>
            )}
          </div>
        </div>

        {/* Atajos de Período */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-slate-500 mr-1">Período:</span>
          {[
            { id: 'hoy', label: 'Hoy' },
            { id: '7d', label: '7 días' },
            { id: '15d', label: 'Quincena' },
            { id: 'mes', label: 'Este mes' },
            { id: 'mes_ant', label: 'Mes anterior' },
            { id: 'todo', label: 'Todo' },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => aplicarRangoRapido(r.id)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 font-semibold cursor-pointer transition"
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Filtros detallados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
            <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span className="text-slate-500 font-semibold">Desde:</span>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="bg-transparent flex-1 focus:outline-none text-xs font-bold"
            />
          </label>

          <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
            <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span className="text-slate-500 font-semibold">Hasta:</span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="bg-transparent flex-1 focus:outline-none text-xs font-bold"
            />
          </label>

          <select
            value={filtroVendedor}
            onChange={(e) => setFiltroVendedor(e.target.value)}
            className={inputBase}
          >
            <option value="todos">Todos los vendedores ({listaVendedoresSelect.length})</option>
            {listaVendedoresSelect.map((v) => (
              <option key={v.id} value={v.id}>
                {v.codigo_interno ? `[${v.codigo_interno}] ` : ''}
                {v.nombre}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Buscar vendedor, doc o cliente..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className={`${inputBase} w-full pl-8`}
            />
          </div>
        </div>
      </div>

      {/* KPIs Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">En Dólares ($)</span>
            <DollarSign className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-2">
            $ {fmtMonto(totalesGenerales.vendidoUsd)}
          </p>
          <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            Comisión ({comisionUsdPct}%): $ {fmtMonto(totalesGenerales.comisionEnUsd)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">En Bolívares (Bs)</span>
            <Banknote className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-2">
            $ {fmtMonto(totalesGenerales.vendidoBsEnUsd)}
          </p>
          <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-1">
            Comisión ({comisionBsPct}%): $ {fmtMonto(totalesGenerales.comisionDeBsEnUsd)} · Bs{' '}
            {fmtMonto(totalesGenerales.comisionDeBsMonto)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">Vendedores Activos</span>
            <Users className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-2">
            {resumenPorVendedor.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {totalesGenerales.operaciones} operación(es) en el período
          </p>
        </div>

        <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 p-5 rounded-2xl text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-indigo-200">
              Total Comisiones a Pagar
            </span>
            <Percent className="w-5 h-5 text-amber-300" />
          </div>
          <p className="text-2xl font-extrabold mt-2">
            $ {fmtMonto(totalesGenerales.totalComisionUsd)}
          </p>
          <p className="text-xs text-indigo-200 mt-1">
            Ref. BCV: Bs {fmtMonto(totalesGenerales.totalComisionUsd * tasaBcvActual)}
          </p>
        </div>
      </div>

      {/* Pestañas Resumen vs Detalle */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubvista('resumen')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subvista === 'resumen'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Users className="w-4 h-4" /> Resumen por Vendedor ({resumenPorVendedor.length})
        </button>
        <button
          type="button"
          onClick={() => setSubvista('detalle')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subvista === 'detalle'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" /> Detalle de Operaciones ({operacionesCalculadas.length})
        </button>
      </div>

      {/* TABLA 1: RESUMEN GENERAL POR VENDEDOR */}
      {subvista === 'resumen' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Vendedor</th>
                  <th className="px-4 py-3 text-center">Ops.</th>
                  <th className="px-4 py-3 text-right">En Dólares ($)</th>
                  <th className="px-4 py-3 text-right">Com. USD ({comisionUsdPct}%)</th>
                  <th className="px-4 py-3 text-right">En Bolívares</th>
                  <th className="px-4 py-3 text-right">Com. Bs ({comisionBsPct}%)</th>
                  <th className="px-4 py-3 text-right">Total Comisión</th>
                  <th className="px-4 py-3 text-right">Liquidación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {resumenPorVendedor.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="px-5 py-10 text-center text-slate-400">
                      No hay {baseCalculo === 'ventas' ? 'ventas aprobadas' : 'cobros registrados'}{' '}
                      en este rango de fechas.
                    </td>
                  </tr>
                ) : (
                  resumenPorVendedor.map((r) => (
                    <tr key={r.vendedorId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-800 dark:text-white">{r.nombre}</p>
                        {r.codigo && (
                          <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                            {r.codigo}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                        {r.operaciones}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          $ {fmtMonto(r.vendidoUsd)}
                        </p>
                        <p className="text-[11px] text-slate-500">{r.cantUsd} op(s)</p>
                      </td>

                      <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        $ {fmtMonto(r.comisionEnUsd)}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          $ {fmtMonto(r.vendidoBsEnUsd)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Bs {fmtMonto(r.vendidoBsMonto)} ({r.cantBs})
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p className="font-bold text-amber-600 dark:text-amber-400">
                          $ {fmtMonto(r.comisionDeBsEnUsd)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Bs {fmtMonto(r.comisionDeBsMonto)}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="inline-block px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-extrabold text-sm">
                          $ {fmtMonto(r.totalComisionUsd)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setVendedorModal(r)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                            title="Ver facturas de este vendedor"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => imprimirLiquidacionVendedor(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                            title="Imprimir liquidación individual PDF"
                          >
                            <Printer className="w-3.5 h-3.5" /> PDF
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
      )}

      {/* TABLA 2: DETALLE DE OPERACIONES */}
      {subvista === 'detalle' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Fecha / Doc</th>
                  <th className="px-4 py-3">Vendedor</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Método / Moneda</th>
                  <th className="px-4 py-3 text-right">Monto Base</th>
                  <th className="px-4 py-3 text-center">%</th>
                  <th className="px-4 py-3 text-right">Comisión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {operacionesCalculadas.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-5 py-10 text-center text-slate-400">
                      No hay operaciones con estos filtros.
                    </td>
                  </tr>
                ) : (
                  operacionesCalculadas.map((op) => (
                    <tr key={op.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {op.documento}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(op.fecha).toLocaleDateString('es-VE')}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                        {op.vendedorNombre}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {op.cliente}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        <span className="font-semibold">{op.metodoPago}</span>
                        <span
                          className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            op.moneda === 'VES'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {op.moneda === 'VES' ? 'Bolívares' : 'Dólares'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p className="font-bold text-slate-800 dark:text-white">
                          $ {fmtMonto(op.montoUsd)}
                        </p>
                        {op.moneda === 'VES' && (
                          <p className="text-[11px] text-slate-500">Bs {fmtMonto(op.montoBs)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-xs text-slate-600 dark:text-slate-300">
                        {op.pctAplicado}%
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p className="font-extrabold text-emerald-600 dark:text-emerald-400">
                          $ {fmtMonto(op.comisionUsd)}
                        </p>
                        {op.moneda === 'VES' && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">
                            Bs {fmtMonto(op.comisionBs)}
                          </p>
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

      {/* MODAL DETALLE INDIVIDUAL DE UN VENDEDOR */}
      {vendedorModal && (
        <div
          onClick={() => setVendedorModal(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-extrabold text-base text-slate-800 dark:text-white">
                  Detalle de Comisiones — {vendedorModal.nombre}
                </h4>
                <p className="text-xs text-slate-500">
                  Período: {etiquetaPeriodo} · Total a pagar:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    $ {fmtMonto(vendedorModal.totalComisionUsd)}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => imprimirLiquidacionVendedor(vendedorModal)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir PDF
                </button>
                <button
                  type="button"
                  onClick={() => setVendedorModal(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                  <p className="text-emerald-700 dark:text-emerald-300 font-semibold">
                    Comisión USD ({comisionUsdPct}%)
                  </p>
                  <p className="text-lg font-extrabold text-emerald-800 dark:text-emerald-200">
                    $ {fmtMonto(vendedorModal.comisionEnUsd)}
                  </p>
                  <p className="text-[11px] text-emerald-700/80">
                    Base: $ {fmtMonto(vendedorModal.vendidoUsd)}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
                  <p className="text-amber-800 dark:text-amber-300 font-semibold">
                    Comisión Bs ({comisionBsPct}%)
                  </p>
                  <p className="text-lg font-extrabold text-amber-900 dark:text-amber-200">
                    $ {fmtMonto(vendedorModal.comisionDeBsEnUsd)}
                  </p>
                  <p className="text-[11px] text-amber-700/80">
                    Bs {fmtMonto(vendedorModal.comisionDeBsMonto)}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900">
                  <p className="text-indigo-700 dark:text-indigo-300 font-semibold">
                    Total a Pagar
                  </p>
                  <p className="text-lg font-extrabold text-indigo-800 dark:text-indigo-200">
                    $ {fmtMonto(vendedorModal.totalComisionUsd)}
                  </p>
                  <p className="text-[11px] text-indigo-700/80">
                    {vendedorModal.operaciones} operación(es)
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                    <tr>
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Doc</th>
                      <th className="px-3 py-2">Cliente</th>
                      <th className="px-3 py-2">Método</th>
                      <th className="px-3 py-2 text-right">Base</th>
                      <th className="px-3 py-2 text-right">Comisión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {vendedorModal.detalle.map((op) => (
                      <tr key={op.id}>
                        <td className="px-3 py-2 text-slate-500">
                          {new Date(op.fecha).toLocaleDateString('es-VE')}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {op.documento}
                        </td>
                        <td className="px-3 py-2">{op.cliente}</td>
                        <td className="px-3 py-2">
                          {op.metodoPago}{' '}
                          <span className="text-[10px] font-bold text-slate-400">
                            ({op.pctAplicado}%)
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          $ {fmtMonto(op.montoUsd)}
                        </td>
                        <td className="px-3 py-2 text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                          $ {fmtMonto(op.comisionUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}