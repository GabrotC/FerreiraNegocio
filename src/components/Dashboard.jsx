import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  LayoutDashboard, TrendingUp, Wallet, Package, Clock, AlertTriangle,
  Download, Printer, Calendar, Search, Trophy, BarChart3, FileText,
  ShoppingCart, Trash2, ArrowUpRight, Users, DollarSign,
} from 'lucide-react';
import { imprimirDocumento } from '../lib/documentosPrint';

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

const escHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export default function Dashboard({
  ventas = [],
  productos = [],
  usuarios = [],
  comprasProveedores = [],
  config,
  onEliminarVenta,
  onIrACola,
  onIrACobranzas,
  onIrAInventario,
  onIrAPos,
}) {
  const [subvista, setSubvista] = useState('resumen'); // resumen | reporte-ventas | mas-vendidos

  // Filtros compartidos para Reportes
  const [fechaDesde, setFechaDesde] = useState(() => inicioMesISO());
  const [fechaHasta, setFechaHasta] = useState(() => hoyISO());
  const [filtroVendedor, setFiltroVendedor] = useState('todos');
  const [filtroMetodo, setFiltroMetodo] = useState('todos');
  const [filtroCondicion, setFiltroCondicion] = useState('todas');
  const [busquedaReporte, setBusquedaReporte] = useState('');
  const [ordenTopProductos, setOrdenTopProductos] = useState('cantidad'); // cantidad | ingresos

  const nombreEmpresa = config?.nombre_empresa || 'INVERSIONES EL EXITO GRANDE, C.A.';
  const tasaBcv = Number(config?.tasa_bcv || 1);

  const ventasAprobadas = useMemo(
    () => (ventas || []).filter((v) => v.estado === 'aprobado'),
    [ventas]
  );

  // ===========================================================================
  // MÉTRICAS GENERALES DEL PANEL EJECUTIVO
  // ===========================================================================
  const resumenGeneral = useMemo(() => {
    const hoy = hoyISO();
    const inicioMes = inicioMesISO();
    const ahoraMs = Date.now();

    let ventasHoy = 0;
    let cantHoy = 0;
    let ventasMes = 0;
    let cantMes = 0;
    let totalFacturado = 0;
    let totalCobrado = 0;
    let totalPorCobrar = 0;
    let vencidasCount = 0;
    let vencidasMonto = 0;

    ventasAprobadas.forEach((v) => {
      const f = fechaLocalISO(v.fecha);
      const total = Number(v.total || 0);
      const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
      const saldo = Math.max(0, total - pagado);

      totalFacturado += total;
      totalCobrado += pagado;
      totalPorCobrar += saldo;

      if (f === hoy) {
        ventasHoy += total;
        cantHoy += 1;
      }
      if (f >= inicioMes) {
        ventasMes += total;
        cantMes += 1;
      }
      if (saldo > 0.01 && v.fecha_vencimiento && new Date(v.fecha_vencimiento).getTime() < ahoraMs) {
        vencidasCount += 1;
        vencidasMonto += saldo;
      }
    });

    const enCola = (ventas || []).filter((v) => v.estado === 'en_cola').length;
    const stockBajo = (productos || []).filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;
    const agotados = (productos || []).filter((p) => p.stock === 0).length;
    const comprasPorPagar = (comprasProveedores || []).reduce((acc, c) => {
      const saldo = Math.max(0, Number(c.monto_total || 0) - Number(c.monto_pagado || 0));
      return acc + saldo;
    }, 0);

    return {
      ventasHoy,
      cantHoy,
      ventasMes,
      cantMes,
      totalFacturado,
      totalCobrado,
      totalPorCobrar,
      vencidasCount,
      vencidasMonto,
      enCola,
      stockBajo,
      agotados,
      comprasPorPagar,
    };
  }, [ventas, ventasAprobadas, productos, comprasProveedores]);

  // Gráfica de barras: últimos 14 días
  const serieUltimos14Dias = useMemo(() => {
    const mapa = {};
    const dias = [];
    for (let i = 13; i >= 0; i--) {
      const iso = haceDiasISO(i);
      const [, mm, dd] = iso.split('-');
      const item = { iso, etiqueta: `${dd}/${mm}`, total: 0, cantidad: 0 };
      mapa[iso] = item;
      dias.push(item);
    }

    ventasAprobadas.forEach((v) => {
      const iso = fechaLocalISO(v.fecha);
      if (mapa[iso]) {
        mapa[iso].total += Number(v.total || 0);
        mapa[iso].cantidad += 1;
      }
    });

    const maxTotal = Math.max(1, ...dias.map((d) => d.total));
    return { dias, maxTotal };
  }, [ventasAprobadas]);

  // Ranking rápido de vendedores (mes actual)
  const rankingVendedores = useMemo(() => {
    const mapa = {};
    const inicioMes = inicioMesISO();
    ventasAprobadas.forEach((v) => {
      if (fechaLocalISO(v.fecha) < inicioMes) return;
      const key = v.vendedor_id || 'desconocido';
      if (!mapa[key]) {
        mapa[key] = {
          nombre: v.perfiles?.nombre || 'Usuario',
          codigo: v.perfiles?.codigo_interno || '',
          total: 0,
          cobrado: 0,
          ventas: 0,
        };
      }
      const tot = Number(v.total || 0);
      const pag = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      mapa[key].total += tot;
      mapa[key].cobrado += pag;
      mapa[key].ventas += 1;
    });
    return Object.values(mapa).sort((a, b) => b.total - a.total);
  }, [ventasAprobadas]);

  // ===========================================================================
  // DATOS FILTRADOS PARA REPORTE DE VENTAS Y PRODUCTOS MÁS VENDIDOS
  // ===========================================================================
  const metodosDisponibles = useMemo(() => {
    const set = new Set(ventasAprobadas.map((v) => v.metodo_pago).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [ventasAprobadas]);

  const vendedoresDisponibles = useMemo(() => {
    const mapa = {};
    (usuarios || []).forEach((u) => {
      mapa[u.id] = u.nombre;
    });
    ventasAprobadas.forEach((v) => {
      if (v.vendedor_id && v.perfiles?.nombre) mapa[v.vendedor_id] = v.perfiles.nombre;
    });
    return Object.entries(mapa)
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [usuarios, ventasAprobadas]);

  const ventasReporte = useMemo(() => {
    const q = busquedaReporte.trim().toLowerCase();
    return ventasAprobadas.filter((v) => {
      const f = fechaLocalISO(v.fecha);
      if (fechaDesde && f < fechaDesde) return false;
      if (fechaHasta && f > fechaHasta) return false;
      if (filtroVendedor !== 'todos' && String(v.vendedor_id) !== String(filtroVendedor)) {
        return false;
      }
      if (filtroMetodo !== 'todos' && (v.metodo_pago || '') !== filtroMetodo) return false;
      if (filtroCondicion !== 'todas' && (v.condicion_pago || 'contado') !== filtroCondicion) {
        return false;
      }
      if (!q) return true;
      return (
        (v.numero_documento || '').toLowerCase().includes(q) ||
        (v.clientes?.razon_social || '').toLowerCase().includes(q) ||
        (v.clientes?.codigo_interno || '').toLowerCase().includes(q) ||
        (v.perfiles?.nombre || '').toLowerCase().includes(q) ||
        (v.metodo_pago || '').toLowerCase().includes(q)
      );
    });
  }, [
    ventasAprobadas,
    fechaDesde,
    fechaHasta,
    filtroVendedor,
    filtroMetodo,
    filtroCondicion,
    busquedaReporte,
  ]);

  const totalesReporteVentas = useMemo(() => {
    let total = 0;
    let cobrado = 0;
    let porCobrar = 0;
    let descuentos = 0;
    let unidades = 0;
    const porMetodo = {};

    ventasReporte.forEach((v) => {
      const t = Number(v.total || 0);
      const p = v.estado_pago === 'pagado' ? t : Number(v.monto_pagado || 0);
      const s = Math.max(0, t - p);
      total += t;
      cobrado += p;
      porCobrar += s;
      descuentos += Number(v.descuento_total || 0);

      (v.detalle_ventas || []).forEach((d) => {
        unidades += Number(d.cantidad || 0);
      });

      const m = v.metodo_pago || 'Efectivo ($)';
      porMetodo[m] = (porMetodo[m] || 0) + t;
    });

    return {
      total,
      cobrado,
      porCobrar,
      descuentos,
      unidades,
      ticketPromedio: ventasReporte.length > 0 ? total / ventasReporte.length : 0,
      porMetodo: Object.entries(porMetodo).sort((a, b) => b[1] - a[1]),
    };
  }, [ventasReporte]);

  // Ranking de Productos Más Vendidos (respetando el rango de fechas y vendedor)
  const rankingProductos = useMemo(() => {
    const mapa = {};
    const q = busquedaReporte.trim().toLowerCase();

    ventasAprobadas.forEach((v) => {
      const f = fechaLocalISO(v.fecha);
      if (fechaDesde && f < fechaDesde) return;
      if (fechaHasta && f > fechaHasta) return;
      if (filtroVendedor !== 'todos' && String(v.vendedor_id) !== String(filtroVendedor)) return;

      (v.detalle_ventas || []).forEach((d) => {
        const prod = d.productos || {};
        const nombre = prod.nombre || 'Producto';
        const codigo = prod.codigo_interno || '';
        const referencia = prod.referencia || '';
        const marca = prod.marca || '';
        const unidad = prod.unidad_medida || 'uds';
        const clave = `${codigo.toUpperCase()}|${nombre.toLowerCase()}`;

        if (!mapa[clave]) {
          mapa[clave] = {
            clave,
            codigo,
            referencia,
            nombre,
            marca,
            unidad,
            cantidad: 0,
            ingresos: 0,
            facturas: 0,
          };
        }

        const cant = Number(d.cantidad || 0);
        const sub = Number(d.subtotal || Number(d.precio_unitario || 0) * cant);
        mapa[clave].cantidad += cant;
        mapa[clave].ingresos += sub;
        mapa[clave].facturas += 1;
      });
    });

    let lista = Object.values(mapa);
    if (q) {
      lista = lista.filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.codigo.toLowerCase().includes(q) ||
          p.referencia.toLowerCase().includes(q) ||
          p.marca.toLowerCase().includes(q)
      );
    }

    lista.sort((a, b) =>
      ordenTopProductos === 'ingresos'
        ? b.ingresos - a.ingresos || b.cantidad - a.cantidad
        : b.cantidad - a.cantidad || b.ingresos - a.ingresos
    );

    const totalUnidades = lista.reduce((a, p) => a + p.cantidad, 0);
    const totalIngresos = lista.reduce((a, p) => a + p.ingresos, 0);
    const maxValor = Math.max(
      1,
      ...lista.map((p) => (ordenTopProductos === 'ingresos' ? p.ingresos : p.cantidad))
    );

    return { lista, totalUnidades, totalIngresos, maxValor };
  }, [ventasAprobadas, fechaDesde, fechaHasta, filtroVendedor, busquedaReporte, ordenTopProductos]);

  const aplicarRangoRapido = (tipo) => {
    const hoy = hoyISO();
    if (tipo === 'hoy') {
      setFechaDesde(hoy);
      setFechaHasta(hoy);
    } else if (tipo === '7d') {
      setFechaDesde(haceDiasISO(6));
      setFechaHasta(hoy);
    } else if (tipo === 'mes') {
      setFechaDesde(inicioMesISO());
      setFechaHasta(hoy);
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

  // ===========================================================================
  // EXPORTACIONES EXCEL Y PDF: REPORTE DE VENTAS
  // ===========================================================================
  const exportarExcelVentas = () => {
    const filas = ventasReporte.map((v) => {
      const total = Number(v.total || 0);
      const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
      const saldo = Math.max(0, total - pagado);
      const cantArt = (v.detalle_ventas || []).reduce((a, d) => a + Number(d.cantidad || 0), 0);
      return {
        Documento: v.numero_documento || `NE-${String(v.id).padStart(5, '0')}`,
        Fecha: new Date(v.fecha).toLocaleString('es-VE'),
        Cliente: v.clientes?.razon_social || 'Cliente General / Mostrador',
        Vendedor: v.perfiles?.nombre || 'Usuario',
        Condición: v.condicion_pago === 'credito' ? `Crédito (${v.dias_credito || 0}d)` : 'Contado',
        'Método de Pago': v.metodo_pago || 'Efectivo ($)',
        'Unidades': cantArt,
        'Descuento ($)': Number(Number(v.descuento_total || 0).toFixed(2)),
        'Total ($)': Number(total.toFixed(2)),
        'Cobrado ($)': Number(pagado.toFixed(2)),
        'Saldo ($)': Number(saldo.toFixed(2)),
      };
    });
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ReporteVentas');
    XLSX.writeFile(wb, `reporte_ventas_${hoyISO()}.xlsx`);
  };

  const imprimirReporteVentas = () => {
    const ventana = window.open('', '_blank', 'width=1020,height=760');
    if (!ventana) return;

    const filasHtml = ventasReporte
      .map((v) => {
        const total = Number(v.total || 0);
        const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
        const saldo = Math.max(0, total - pagado);
        return `
          <tr>
            <td><strong>${escHtml(v.numero_documento || `#${v.id}`)}</strong></td>
            <td>${new Date(v.fecha).toLocaleDateString('es-VE')}</td>
            <td>${escHtml(v.clientes?.razon_social || 'Mostrador')}</td>
            <td>${escHtml(v.perfiles?.nombre || '—')}</td>
            <td>${escHtml(v.metodo_pago || 'Efectivo')}</td>
            <td style="text-align:right">$ ${fmtMonto(total)}</td>
            <td style="text-align:right;color:#047857">$ ${fmtMonto(pagado)}</td>
            <td style="text-align:right;color:${saldo > 0.01 ? '#dc2626' : '#64748b'}">$ ${fmtMonto(saldo)}</td>
          </tr>
        `;
      })
      .join('');

    const metodosHtml = totalesReporteVentas.porMetodo
      .map(([m, val]) => `<span class="chip">${escHtml(m)}: <strong>$ ${fmtMonto(val)}</strong></span>`)
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Reporte de Ventas — ${escHtml(nombreEmpresa)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
          .head { display:flex; justify-content:space-between; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          p { margin: 3px 0; font-size: 12px; color: #475569; }
          .kpis { display:grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
          .kpi span { font-size: 11px; color: #64748b; display:block; }
          .kpi strong { font-size: 16px; }
          .chips { display:flex; flex-wrap:wrap; gap: 6px; margin-bottom: 14px; }
          .chip { font-size: 11px; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 4px 8px; border-radius: 99px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; }
          th { background: #f1f5f9; text-transform: uppercase; font-size: 10.5px; }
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
            <h2 style="margin:0;font-size:16px">REPORTE DE VENTAS</h2>
            <p><strong>Período:</strong> ${escHtml(etiquetaPeriodo)}</p>
            <p><strong>Emitido:</strong> ${new Date().toLocaleString('es-VE')}</p>
          </div>
        </div>
        <div class="no-print" style="text-align:right;margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">Imprimir / Guardar PDF</button>
        </div>
        <div class="kpis">
          <div class="kpi"><span>Ventas Totales (${ventasReporte.length})</span><strong>$ ${fmtMonto(totalesReporteVentas.total)}</strong></div>
          <div class="kpi"><span>Total Cobrado</span><strong style="color:#047857">$ ${fmtMonto(totalesReporteVentas.cobrado)}</strong></div>
          <div class="kpi"><span>Saldo por Cobrar</span><strong style="color:#dc2626">$ ${fmtMonto(totalesReporteVentas.porCobrar)}</strong></div>
          <div class="kpi"><span>Unidades Despachadas</span><strong>${totalesReporteVentas.unidades}</strong></div>
        </div>
        ${metodosHtml ? `<div class="chips">${metodosHtml}</div>` : ''}
        <table>
          <thead>
            <tr>
              <th>Documento</th><th>Fecha</th><th>Cliente</th><th>Vendedor</th><th>Método</th>
              <th style="text-align:right">Total</th><th style="text-align:right">Cobrado</th><th style="text-align:right">Saldo</th>
            </tr>
          </thead>
          <tbody>${filasHtml || '<tr><td colspan="8" style="text-align:center">Sin ventas en este período</td></tr>'}</tbody>
        </table>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  // ===========================================================================
  // EXPORTACIONES EXCEL Y PDF: PRODUCTOS MÁS VENDIDOS
  // ===========================================================================
  const exportarExcelMasVendidos = () => {
    const filas = rankingProductos.lista.map((p, idx) => ({
      '#': idx + 1,
      'Código Interno': p.codigo,
      Referencia: p.referencia,
      Producto: p.nombre,
      Marca: p.marca,
      'Unidades Vendidas': p.cantidad,
      'Veces Facturado': p.facturas,
      'Precio Promedio ($)': Number((p.cantidad > 0 ? p.ingresos / p.cantidad : 0).toFixed(2)),
      'Total Vendido ($)': Number(p.ingresos.toFixed(2)),
      '% Participación': `${rankingProductos.totalIngresos > 0 ? ((p.ingresos / rankingProductos.totalIngresos) * 100).toFixed(1) : '0.0'}%`,
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MasVendidos');
    XLSX.writeFile(wb, `productos_mas_vendidos_${hoyISO()}.xlsx`);
  };

  const imprimirMasVendidos = () => {
    const ventana = window.open('', '_blank', 'width=980,height=740');
    if (!ventana) return;

    const filasHtml = rankingProductos.lista
      .map((p, idx) => {
        const prom = p.cantidad > 0 ? p.ingresos / p.cantidad : 0;
        const pct =
          rankingProductos.totalIngresos > 0
            ? ((p.ingresos / rankingProductos.totalIngresos) * 100).toFixed(1)
            : '0.0';
        return `
          <tr>
            <td style="text-align:center"><strong>${idx + 1}</strong></td>
            <td>${escHtml(p.codigo || p.referencia || '—')}</td>
            <td><strong>${escHtml(p.nombre)}</strong>${p.marca ? ` <small>(${escHtml(p.marca)})</small>` : ''}</td>
            <td style="text-align:right"><strong>${p.cantidad}</strong> ${escHtml(p.unidad)}</td>
            <td style="text-align:center">${p.facturas}</td>
            <td style="text-align:right">$ ${fmtMonto(prom)}</td>
            <td style="text-align:right;color:#047857"><strong>$ ${fmtMonto(p.ingresos)}</strong></td>
            <td style="text-align:right">${pct}%</td>
          </tr>
        `;
      })
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Productos Más Vendidos — ${escHtml(nombreEmpresa)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; }
          .head { display:flex; justify-content:space-between; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          p { margin: 3px 0; font-size: 12px; color: #475569; }
          .kpis { display:grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
          .kpi span { font-size: 11px; color: #64748b; display:block; }
          .kpi strong { font-size: 16px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; }
          th { background: #f1f5f9; text-transform: uppercase; font-size: 10.5px; }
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
            <h2 style="margin:0;font-size:16px">PRODUCTOS MÁS VENDIDOS</h2>
            <p><strong>Período:</strong> ${escHtml(etiquetaPeriodo)}</p>
            <p><strong>Orden:</strong> ${ordenTopProductos === 'ingresos' ? 'Mayor ingreso ($)' : 'Más unidades vendidas'}</p>
          </div>
        </div>
        <div class="no-print" style="text-align:right;margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">Imprimir / Guardar PDF</button>
        </div>
        <div class="kpis">
          <div class="kpi"><span>Productos Distintos Vendidos</span><strong>${rankingProductos.lista.length}</strong></div>
          <div class="kpi"><span>Total Unidades Vendidas</span><strong>${rankingProductos.totalUnidades}</strong></div>
          <div class="kpi"><span>Ingresos Totales del Ranking</span><strong style="color:#047857">$ ${fmtMonto(rankingProductos.totalIngresos)}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="text-align:center">#</th><th>Código</th><th>Producto</th>
              <th style="text-align:right">Unidades</th><th style="text-align:center">Facturas</th>
              <th style="text-align:right">Precio Prom.</th><th style="text-align:right">Total ($)</th>
              <th style="text-align:right">%</th>
            </tr>
          </thead>
          <tbody>${filasHtml || '<tr><td colspan="8" style="text-align:center">Sin productos vendidos en este período</td></tr>'}</tbody>
        </table>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  const handleEliminarVenta = async (venta) => {
    if (
      !confirm(
        `¿Eliminar la venta ${venta.numero_documento || `#${venta.id}`} por $${fmtMonto(venta.total)} y devolver el stock al inventario?`
      )
    ) {
      return;
    }
    await onEliminarVenta(venta.id, true);
  };

  const inputBase =
    'px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Encabezado + Selector de Vistas (Panel / Reporte de Ventas / Más Vendidos) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            {subvista === 'resumen'
              ? 'Panel Ejecutivo'
              : subvista === 'reporte-ventas'
                ? 'Reporte de Ventas'
                : 'Productos Más Vendidos'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {nombreEmpresa}
            {config?.rif_empresa ? ` · RIF ${config.rif_empresa}` : ''}
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1.5 rounded-2xl bg-white dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800 shadow-xs self-start">
          {[
            { id: 'resumen', label: 'Panel General', icon: LayoutDashboard },
            { id: 'reporte-ventas', label: 'Reporte de Ventas', icon: FileText },
            { id: 'mas-vendidos', label: 'Más Vendidos', icon: Trophy },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubvista(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  subvista === tab.id
                    ? tab.id === 'mas-vendidos'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SUBVISTA 1: PANEL EJECUTIVO                                           */}
      {/* ===================================================================== */}
      {subvista === 'resumen' && (
        <div className="space-y-6">
          {/* Alertas operativas rápidas */}
          {(resumenGeneral.enCola > 0 ||
            resumenGeneral.vencidasCount > 0 ||
            resumenGeneral.agotados > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {resumenGeneral.enCola > 0 && (
                <button
                  type="button"
                  onClick={onIrACola}
                  className="flex items-center justify-between p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-left hover:shadow-sm transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                        {resumenGeneral.enCola} pedido(s) en cola
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        Requieren autorización por mora o crédito
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-amber-600 shrink-0" />
                </button>
              )}

              {resumenGeneral.vencidasCount > 0 && (
                <button
                  type="button"
                  onClick={onIrACobranzas}
                  className="flex items-center justify-between p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-left hover:shadow-sm transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                    <div>
                      <p className="text-xs font-extrabold text-red-800 dark:text-red-200">
                        {resumenGeneral.vencidasCount} cuenta(s) vencida(s)
                      </p>
                      <p className="text-[11px] text-red-700 dark:text-red-300">
                        $ {fmtMonto(resumenGeneral.vencidasMonto)} en mora
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-red-600 shrink-0" />
                </button>
              )}

              {resumenGeneral.agotados > 0 && (
                <button
                  type="button"
                  onClick={onIrAInventario}
                  className="flex items-center justify-between p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 text-left hover:shadow-sm transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Package className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <p className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                        {resumenGeneral.agotados} agotado(s) · {resumenGeneral.stockBajo} bajos
                      </p>
                      <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                        Revisar reposición de almacén
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-indigo-600 shrink-0" />
                </button>
              )}
            </div>
          )}

          {/* KPIs principales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Ventas de Hoy
                </span>
                <TrendingUp className="w-5 h-5 text-emerald-500" />
              </div>
              <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-2">
                $ {fmtMonto(resumenGeneral.ventasHoy)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {resumenGeneral.cantHoy} operación(es)
                {tasaBcv > 1 && ` · Bs ${fmtMonto(resumenGeneral.ventasHoy * tasaBcv)}`}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Ventas del Mes
                </span>
                <BarChart3 className="w-5 h-5 text-indigo-500" />
              </div>
              <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-2">
                $ {fmtMonto(resumenGeneral.ventasMes)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {resumenGeneral.cantMes} ventas aprobadas este mes
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Por Cobrar (Clientes)
                </span>
                <Wallet className="w-5 h-5 text-amber-500" />
              </div>
              <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-2">
                $ {fmtMonto(resumenGeneral.totalPorCobrar)}
              </p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
                Cobrado total: $ {fmtMonto(resumenGeneral.totalCobrado)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Por Pagar (Compras)
                </span>
                <DollarSign className="w-5 h-5 text-rose-500" />
              </div>
              <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
                $ {fmtMonto(resumenGeneral.comprasPorPagar)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {productos.length} repuestos en catálogo
              </p>
            </div>
          </div>

          {/* Gráfica 14 días + Top Vendedores + Accesos rápidos a Reportes */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white text-sm">
                    Tendencia de Ventas — Últimos 14 Días
                  </h3>
                  <p className="text-xs text-slate-500">Montos facturados en dólares ($)</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSubvista('reporte-ventas')}
                    className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold rounded-xl hover:bg-indigo-100 cursor-pointer"
                  >
                    Ver Reporte de Ventas
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubvista('mas-vendidos')}
                    className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-bold rounded-xl hover:bg-amber-100 cursor-pointer"
                  >
                    Top Productos
                  </button>
                </div>
              </div>

              <div className="h-52 flex items-end gap-1.5 sm:gap-2 pt-4">
                {serieUltimos14Dias.dias.map((d) => {
                  const pct = Math.max(4, Math.round((d.total / serieUltimos14Dias.maxTotal) * 100));
                  return (
                    <div
                      key={d.iso}
                      className="flex-1 flex flex-col items-center gap-1.5 group min-w-0"
                    >
                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 opacity-0 group-hover:opacity-100 transition truncate">
                        ${d.total.toFixed(0)}
                      </span>
                      <div className="w-full h-36 flex items-end justify-center">
                        <div
                          title={`${d.etiqueta}: $${fmtMonto(d.total)} (${d.cantidad} ventas)`}
                          style={{ height: `${d.total > 0 ? pct : 3}%` }}
                          className={`w-full max-w-[32px] rounded-t-lg transition-all ${
                            d.total > 0
                              ? 'bg-gradient-to-t from-indigo-600 to-indigo-400 group-hover:from-amber-500 group-hover:to-amber-400'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">{d.etiqueta}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 dark:text-white text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-500" /> Ventas por Vendedor (Mes)
                </h3>
                <button
                  type="button"
                  onClick={onIrAPos}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  + Nueva venta
                </button>
              </div>

              {rankingVendedores.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  Sin ventas aprobadas en lo que va de mes.
                </p>
              ) : (
                <div className="space-y-3">
                  {rankingVendedores.slice(0, 6).map((vend, idx) => {
                    const maxV = rankingVendedores[0]?.total || 1;
                    const ancho = Math.max(8, Math.round((vend.total / maxV) * 100));
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {vend.nombre}{' '}
                            <span className="text-slate-400 font-normal">({vend.ventas})</span>
                          </span>
                          <strong className="text-emerald-600 dark:text-emerald-400 shrink-0">
                            $ {fmtMonto(vend.total)}
                          </strong>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-2 bg-indigo-600 rounded-full"
                            style={{ width: `${ancho}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Últimas Ventas Aprobadas */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 dark:text-white text-sm">
                Últimas Ventas Realizadas
              </h3>
              <button
                type="button"
                onClick={() => setSubvista('reporte-ventas')}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Abrir Reporte Completo →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Documento</th>
                    <th className="px-4 py-3">Cliente / Vendedor</th>
                    <th className="px-4 py-3">Pago</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {ventasAprobadas.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                        Aún no hay ventas aprobadas.
                      </td>
                    </tr>
                  ) : (
                    ventasAprobadas.slice(0, 10).map((v) => {
                      const total = Number(v.total || 0);
                      const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
                      const saldo = Math.max(0, total - pagado);
                      return (
                        <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                              {v.numero_documento || `NE-${String(v.id).padStart(5, '0')}`}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {new Date(v.fecha).toLocaleString('es-VE', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              {v.clientes?.razon_social || 'Cliente General / Mostrador'}
                            </p>
                            <p className="text-xs text-slate-500">
                              Vendedor: {v.perfiles?.nombre || 'Usuario'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="font-semibold">{v.metodo_pago || 'Efectivo ($)'}</span>
                            <span
                              className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                saldo <= 0.01
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {saldo <= 0.01 ? 'Pagado' : `Debe $${fmtMonto(saldo)}`}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            $ {fmtMonto(total)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => imprimirDocumento({ venta: v, config })}
                                className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                                title="Imprimir Nota de Entrega"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEliminarVenta(v)}
                                className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                                title="Anular y devolver stock"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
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
      {/* SUBVISTA 2: REPORTE DE VENTAS                                         */}
      {/* ===================================================================== */}
      {subvista === 'reporte-ventas' && (
        <div className="space-y-5">
          {/* Barra de Filtros y Exportación */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 mr-1">Período rápido:</span>
                {[
                  { id: 'hoy', label: 'Hoy' },
                  { id: '7d', label: '7 días' },
                  { id: 'mes', label: 'Este mes' },
                  { id: 'todo', label: 'Todo' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => aplicarRangoRapido(r.id)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={imprimirReporteVentas}
                  disabled={ventasReporte.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={exportarExcelVentas}
                  disabled={ventasReporte.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Exportar Excel
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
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
                <option value="todos">Todos los vendedores</option>
                {vendedoresDisponibles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                  </option>
                ))}
              </select>

              <select
                value={filtroMetodo}
                onChange={(e) => setFiltroMetodo(e.target.value)}
                className={inputBase}
              >
                <option value="todos">Todos los métodos</option>
                {metodosDisponibles.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={filtroCondicion}
                onChange={(e) => setFiltroCondicion(e.target.value)}
                className={inputBase}
              >
                <option value="todas">Contado y Crédito</option>
                <option value="contado">Solo Contado</option>
                <option value="credito">Solo Crédito</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar doc o cliente..."
                  value={busquedaReporte}
                  onChange={(e) => setBusquedaReporte(e.target.value)}
                  className={`${inputBase} w-full pl-8`}
                />
              </div>
            </div>
          </div>

          {/* KPIs del Reporte de Ventas */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Total Vendido ({ventasReporte.length})</p>
              <p className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
                $ {fmtMonto(totalesReporteVentas.total)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Cobrado (Haber)</p>
              <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                $ {fmtMonto(totalesReporteVentas.cobrado)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Por Cobrar</p>
              <p className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                $ {fmtMonto(totalesReporteVentas.porCobrar)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Ticket Promedio</p>
              <p className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
                $ {fmtMonto(totalesReporteVentas.ticketPromedio)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Unidades Vendidas</p>
              <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                {totalesReporteVentas.unidades}
              </p>
            </div>
          </div>

          {/* Desglose por método de pago */}
          {totalesReporteVentas.porMetodo.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {totalesReporteVentas.porMetodo.map(([metodo, monto]) => (
                <span
                  key={metodo}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs"
                >
                  {metodo}:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    $ {fmtMonto(monto)}
                  </strong>
                </span>
              ))}
            </div>
          )}

          {/* Tabla Detallada de Ventas */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Doc / Fecha</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Vendedor</th>
                    <th className="px-4 py-3">Condición / Método</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Cobrado</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {ventasReporte.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="px-5 py-10 text-center text-slate-400">
                        No hay ventas aprobadas en este rango de fechas y filtros.
                      </td>
                    </tr>
                  ) : (
                    ventasReporte.map((v) => {
                      const total = Number(v.total || 0);
                      const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
                      const saldo = Math.max(0, total - pagado);
                      return (
                        <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                              {v.numero_documento || `NE-${String(v.id).padStart(5, '0')}`}
                            </p>
                            <p className="text-xs text-slate-500">
                              {new Date(v.fecha).toLocaleString('es-VE', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                            {v.clientes?.razon_social || 'Cliente General / Mostrador'}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {v.perfiles?.nombre || 'Usuario'}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="font-semibold">{v.metodo_pago || 'Efectivo ($)'}</span>
                            <span className="text-slate-500">
                              {' '}
                              · {v.condicion_pago === 'credito' ? `Crédito ${v.dias_credito}d` : 'Contado'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-800 dark:text-white whitespace-nowrap">
                            $ {fmtMonto(total)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            $ {fmtMonto(pagado)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                            <span className={saldo > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                              $ {fmtMonto(saldo)}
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
      )}

      {/* ===================================================================== */}
      {/* SUBVISTA 3: REPORTE DE PRODUCTOS MÁS VENDIDOS                         */}
      {/* ===================================================================== */}
      {subvista === 'mas-vendidos' && (
        <div className="space-y-5">
          {/* Controles de filtro, orden y exportación */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 mr-1">Período:</span>
                {[
                  { id: 'hoy', label: 'Hoy' },
                  { id: '7d', label: '7 días' },
                  { id: 'mes', label: 'Este mes' },
                  { id: 'todo', label: 'Todo' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => aplicarRangoRapido(r.id)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={imprimirMasVendidos}
                  disabled={rankingProductos.lista.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={exportarExcelMasVendidos}
                  disabled={rankingProductos.lista.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Exportar Excel
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
                <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="text-slate-500 font-semibold">Desde:</span>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="bg-transparent flex-1 focus:outline-none text-xs font-bold"
                />
              </label>

              <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs">
                <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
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
                <option value="todos">Todos los vendedores</option>
                {vendedoresDisponibles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                  </option>
                ))}
              </select>

              <select
                value={ordenTopProductos}
                onChange={(e) => setOrdenTopProductos(e.target.value)}
                className={inputBase}
              >
                <option value="cantidad">Ordenar por: Más unidades</option>
                <option value="ingresos">Ordenar por: Mayor ingreso ($)</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar producto o código..."
                  value={busquedaReporte}
                  onChange={(e) => setBusquedaReporte(e.target.value)}
                  className={`${inputBase} w-full pl-8`}
                />
              </div>
            </div>
          </div>

          {/* KPIs del Ranking */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Repuestos Distintos</p>
                <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-0.5">
                  {rankingProductos.lista.length}
                </p>
              </div>
              <Package className="w-6 h-6 text-indigo-500" />
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Unidades Vendidas</p>
                <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                  {rankingProductos.totalUnidades}
                </p>
              </div>
              <ShoppingCart className="w-6 h-6 text-amber-500" />
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Total Ingresos del Ranking</p>
                <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  $ {fmtMonto(rankingProductos.totalIngresos)}
                </p>
              </div>
              <Trophy className="w-6 h-6 text-emerald-500" />
            </div>
          </div>

          {/* Tabla Ranking de Productos Más Vendidos */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3 w-12 text-center">#</th>
                    <th className="px-4 py-3">Producto / Código</th>
                    <th className="px-4 py-3 w-48">Desempeño</th>
                    <th className="px-4 py-3 text-right">Unidades</th>
                    <th className="px-4 py-3 text-center">Facturas</th>
                    <th className="px-4 py-3 text-right">Precio Prom.</th>
                    <th className="px-4 py-3 text-right">Total Vendido</th>
                    <th className="px-4 py-3 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {rankingProductos.lista.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="px-5 py-10 text-center text-slate-400">
                        No se encontraron productos vendidos en este período.
                      </td>
                    </tr>
                  ) : (
                    rankingProductos.lista.map((p, idx) => {
                      const valorBarra =
                        ordenTopProductos === 'ingresos' ? p.ingresos : p.cantidad;
                      const ancho = Math.max(5, Math.round((valorBarra / rankingProductos.maxValor) * 100));
                      const prom = p.cantidad > 0 ? p.ingresos / p.cantidad : 0;
                      const pct =
                        rankingProductos.totalIngresos > 0
                          ? ((p.ingresos / rankingProductos.totalIngresos) * 100).toFixed(1)
                          : '0.0';

                      return (
                        <tr key={p.clave} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-extrabold ${
                                idx === 0
                                  ? 'bg-amber-400 text-slate-950'
                                  : idx === 1
                                    ? 'bg-slate-300 text-slate-900'
                                    : idx === 2
                                      ? 'bg-orange-400 text-slate-950'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {idx + 1}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {p.codigo && (
                                <span className="font-mono text-[11px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                                  {p.codigo}
                                </span>
                              )}
                              {p.marca && (
                                <span className="text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 rounded">
                                  {p.marca}
                                </span>
                              )}
                            </div>
                            <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                              {p.nombre}
                            </p>
                          </td>

                          <td className="px-4 py-3">
                            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-2.5 bg-gradient-to-r from-indigo-600 to-amber-500 rounded-full"
                                style={{ width: `${ancho}%` }}
                              />
                            </div>
                          </td>

                          <td className="px-4 py-3 text-right font-extrabold text-slate-800 dark:text-white whitespace-nowrap">
                            {p.cantidad}{' '}
                            <span className="text-xs font-normal text-slate-500">{p.unidad}</span>
                          </td>

                          <td className="px-4 py-3 text-center text-xs text-slate-600 dark:text-slate-300">
                            {p.facturas}
                          </td>

                          <td className="px-4 py-3 text-right text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            $ {fmtMonto(prom)}
                          </td>

                          <td className="px-4 py-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            $ {fmtMonto(p.ingresos)}
                          </td>

                          <td className="px-4 py-3 text-right text-xs font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            {pct}%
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
    </div>
  );
}