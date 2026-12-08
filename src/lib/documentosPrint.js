const esc = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function imprimirDocumento({ venta, config, tipoForzado = null }) {
  const ventana = window.open('', '_blank', 'width=960,height=820');
  if (!ventana) {
    alert('Tu navegador bloqueó la ventana emergente. Permite ventanas emergentes para imprimir.');
    return;
  }

  const tipoReal = tipoForzado || venta.tipo_documento || 'nota_entrega';
  const esPresupuesto = tipoReal === 'presupuesto';
  const esPedido = tipoReal === 'pedido';

  const tituloDoc = esPresupuesto
    ? 'PRESUPUESTO'
    : esPedido
      ? 'ORDEN DE PEDIDO (EN COLA)'
      : 'NOTA DE ENTREGA';

  const empresa = config?.nombre_empresa || 'La Chispa Speed 7';
  const rifEmpresa = config?.rif_empresa || '';
  const telEmpresa = config?.telefono_empresa || '';
  const dirEmpresa = config?.direccion_empresa || '';

  const numDoc =
    venta.numero_documento ||
    `${esPresupuesto ? 'PRE' : esPedido ? 'PED' : 'NE'}-${String(venta.id).padStart(5, '0')}`;

  const fechaEmision = new Date(venta.fecha_aprobacion || venta.fecha).toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const fechaVenc = venta.fecha_vencimiento
    ? new Date(venta.fecha_vencimiento).toLocaleDateString('es-VE')
    : null;

  const cliente = venta.clientes || null;
  const vendedor = venta.perfiles || null;

  const subtotal = Number(venta.subtotal || venta.total || 0);
  const descMetodoPct = Number(venta.descuento_metodo_pct || 0);
  const descAdicPct = Number(venta.descuento_adicional_pct || 0);
  const descTotal = Number(venta.descuento_total || 0);
  const total = Number(venta.total || 0);
  const pagado = venta.estado_pago === 'pagado' ? total : Number(venta.monto_pagado || 0);
  const saldo = Math.max(0, total - pagado);

  const tasaBcv = Number(venta.tasa_bcv_aplicada || config?.tasa_bcv || 1);
  const tasaBinance = Number(venta.tasa_binance_aplicada || config?.tasa_binance || 1);

  const filas = (venta.detalle_ventas || [])
    .map((item, idx) => {
      const p = item.productos || {};
      const nombreCompleto = [
        p.nombre || 'Producto',
        p.marca ? `(${p.marca})` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <tr>
          <td class="c">${idx + 1}</td>
          <td class="mono">${esc(p.codigo_interno || p.referencia || '—')}</td>
          <td>
            <strong>${esc(nombreCompleto)}</strong>
            ${p.referencia && p.codigo_interno ? `<div class="sub">Ref: ${esc(p.referencia)}</div>` : ''}
          </td>
          <td class="c">${esc(p.unidad_medida || 'Unidad')}</td>
          <td class="c"><strong>${item.cantidad}</strong></td>
          <td class="r">$${Number(item.precio_unitario || 0).toFixed(2)}</td>
          <td class="r"><strong>$${Number(item.subtotal || 0).toFixed(2)}</strong></td>
        </tr>
      `;
    })
    .join('');

  const condicionTxt =
    venta.condicion_pago === 'credito'
      ? `CRÉDITO (${venta.dias_credito || 0} días)${fechaVenc ? ` — Vence: ${fechaVenc}` : ''}`
      : 'CONTADO';

  const estadoPagoTxt =
    venta.estado_pago === 'pagado'
      ? 'PAGADO'
      : venta.estado_pago === 'parcial'
        ? `ABONO PARCIAL ($${pagado.toFixed(2)})`
        : 'POR COBRAR';

  ventana.document.write(`
    <!doctype html>
    <html lang="es">
    <head>
      <meta charset="utf-8" />
      <title>${esc(tituloDoc)} ${esc(numDoc)} — ${esc(empresa)}</title>
      <style>
        * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
        body { margin: 0; padding: 26px; color: #0f172a; background: #fff; font-size: 12px; }
        .toolbar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 18px; }
        .btn { padding: 9px 18px; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
        .btn-primary { background: #4f46e5; color: #fff; }
        .btn-close { background: #e2e8f0; color: #1e293b; }
        .sheet { max-width: 820px; margin: 0 auto; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 24px; }
        .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; gap: 16px; }
        .brand h1 { margin: 0; font-size: 22px; letter-spacing: -0.3px; }
        .brand p { margin: 3px 0 0; color: #475569; font-size: 11px; }
        .doc-box { text-align: right; background: #f8fafc; border: 1.5px solid #0f172a; border-radius: 8px; padding: 10px 14px; min-width: 210px; }
        .doc-type { font-size: 13px; font-weight: 800; color: ${esPresupuesto ? '#b45309' : '#4f46e5'}; letter-spacing: 0.5px; }
        .doc-num { font-size: 17px; font-weight: 800; font-family: monospace; margin-top: 2px; }
        .doc-date { font-size: 10px; color: #475569; margin-top: 3px; }
        .grid-info { display: grid; grid-template-columns: 1.35fr 1fr; gap: 12px; margin-bottom: 16px; }
        .panel { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #fcfcfd; }
        .panel h4 { margin: 0 0 6px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.6px; color: #64748b; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
        .panel p { margin: 3px 0; font-size: 11.5px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
        th { background: #0f172a; color: #fff; font-size: 10.5px; text-transform: uppercase; padding: 8px 7px; text-align: left; }
        td { border-bottom: 1px solid #e2e8f0; padding: 8px 7px; vertical-align: top; }
        tr:nth-child(even) td { background: #f8fafc; }
        .c { text-align: center; }
        .r { text-align: right; }
        .mono { font-family: monospace; font-size: 11px; }
        .sub { font-size: 10px; color: #64748b; margin-top: 2px; }
        .bottom { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 16px; align-items: start; }
        .obs { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; min-height: 92px; }
        .obs h4 { margin: 0 0 6px; font-size: 10px; text-transform: uppercase; color: #64748b; }
        .totals { border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; background: #f8fafc; }
        .t-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 12px; }
        .t-row.discount { color: #b45309; }
        .t-row.grand { border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 800; color: #047857; }
        .t-row.bs { font-size: 11px; color: #475569; padding-top: 2px; }
        .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 42px; padding-top: 10px; }
        .sig-line { border-top: 1px solid #334155; padding-top: 6px; text-align: center; font-size: 11px; color: #475569; }
        .foot-note { margin-top: 18px; text-align: center; font-size: 10px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
        @media print {
          body { padding: 0; }
          .toolbar { display: none; }
          .sheet { border: none; padding: 8px; max-width: 100%; }
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <button class="btn btn-primary" onclick="window.print()">Imprimir / Guardar PDF</button>
        <button class="btn btn-close" onclick="window.close()">Cerrar</button>
      </div>

      <div class="sheet">
        <div class="top">
          <div class="brand">
            <h1>${esc(empresa)}</h1>
            ${rifEmpresa ? `<p><strong>RIF:</strong> ${esc(rifEmpresa)}</p>` : ''}
            ${telEmpresa ? `<p><strong>Tel:</strong> ${esc(telEmpresa)}</p>` : ''}
            ${dirEmpresa ? `<p>${esc(dirEmpresa)}</p>` : ''}
          </div>
          <div class="doc-box">
            <div class="doc-type">${esc(tituloDoc)}</div>
            <div class="doc-num">${esc(numDoc)}</div>
            <div class="doc-date">Fecha: ${esc(fechaEmision)}</div>
          </div>
        </div>

        <div class="grid-info">
          <div class="panel">
            <h4>Datos del Cliente</h4>
            <p><strong>Razón Social:</strong> ${esc(cliente?.razon_social || 'Cliente General / Mostrador')}</p>
            <p>
              <strong>Código:</strong> ${esc(cliente?.codigo_interno || 'S/C')}
              &nbsp;|&nbsp;
              <strong>RIF:</strong> ${esc(cliente?.rif || 'N/A')}
            </p>
            ${cliente?.representante ? `<p><strong>Representante:</strong> ${esc(cliente.representante)}</p>` : ''}
            <p>
              <strong>Zona:</strong> ${esc(cliente?.zona || 'N/A')}
              ${cliente?.telefono ? `&nbsp;|&nbsp; <strong>Tel:</strong> ${esc(cliente.telefono)}` : ''}
            </p>
            ${cliente?.direccion ? `<p><strong>Dirección:</strong> ${esc(cliente.direccion)}</p>` : ''}
          </div>

          <div class="panel">
            <h4>Condiciones y Vendedor</h4>
            <p><strong>Vendedor:</strong> ${esc(vendedor?.nombre || 'N/A')} ${vendedor?.codigo_interno ? `(${esc(vendedor.codigo_interno)})` : ''}</p>
            <p><strong>Condición:</strong> ${esc(condicionTxt)}</p>
            <p><strong>Método de Pago:</strong> ${esc(venta.metodo_pago || 'Efectivo ($)')}</p>
            ${!esPresupuesto ? `<p><strong>Estado de Pago:</strong> ${esc(estadoPagoTxt)}</p>` : ''}
            ${tasaBcv > 1 ? `<p><strong>Tasa BCV Ref:</strong> Bs ${tasaBcv.toFixed(2)} ${tasaBinance > 1 ? `| Binance: Bs ${tasaBinance.toFixed(2)}` : ''}</p>` : ''}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="c" style="width:32px">#</th>
              <th style="width:105px">Código / Ref</th>
              <th>Descripción del Repuesto</th>
              <th class="c" style="width:72px">Medida</th>
              <th class="c" style="width:55px">Cant.</th>
              <th class="r" style="width:82px">P. Unit ($)</th>
              <th class="r" style="width:92px">Subtotal ($)</th>
            </tr>
          </thead>
          <tbody>
            ${filas || '<tr><td colspan="7" class="c">Sin artículos</td></tr>'}
          </tbody>
        </table>

        <div class="bottom">
          <div class="obs">
            <h4>Observaciones</h4>
            <p>${esc(venta.observaciones || (esPresupuesto ? 'Presupuesto sujeto a disponibilidad de inventario y variación de tasas.' : 'Mercancía revisada y entregada a conformidad.'))}</p>
          </div>

          <div class="totals">
            <div class="t-row">
              <span>Subtotal:</span>
              <span>$${subtotal.toFixed(2)}</span>
            </div>
            ${
              descMetodoPct > 0
                ? `<div class="t-row discount">
                    <span>Desc. Método (${esc(venta.metodo_pago)} ${descMetodoPct}%):</span>
                    <span>-$${((subtotal * descMetodoPct) / 100).toFixed(2)}</span>
                  </div>`
                : ''
            }
            ${
              descAdicPct > 0
                ? `<div class="t-row discount">
                    <span>Desc. Adicional (${descAdicPct}%):</span>
                    <span>-$${((subtotal * descAdicPct) / 100).toFixed(2)}</span>
                  </div>`
                : ''
            }
            ${
              descTotal > 0 && descMetodoPct === 0 && descAdicPct === 0
                ? `<div class="t-row discount">
                    <span>Descuento Total:</span>
                    <span>-$${descTotal.toFixed(2)}</span>
                  </div>`
                : ''
            }
            <div class="t-row grand">
              <span>TOTAL A PAGAR:</span>
              <span>$${total.toFixed(2)}</span>
            </div>
            ${
              tasaBcv > 1
                ? `<div class="t-row bs">
                    <span>Equivalente BCV (Bs ${tasaBcv.toFixed(2)}):</span>
                    <strong>Bs ${(total * tasaBcv).toFixed(2)}</strong>
                  </div>`
                : ''
            }
            ${
              !esPresupuesto && saldo > 0.01
                ? `<div class="t-row" style="color:#be123c;font-weight:700;margin-top:4px;border-top:1px dashed #cbd5e1;padding-top:4px;">
                    <span>Saldo Pendiente:</span>
                    <span>$${saldo.toFixed(2)}</span>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="signatures">
          <div class="sig-line">
            <strong>Entregado / Emitido por</strong><br />
            ${esc(empresa)}
          </div>
          <div class="sig-line">
            <strong>Recibido Conforme (Nombre, C.I. y Firma)</strong><br />
            ${esc(cliente?.razon_social || 'Cliente')}
          </div>
        </div>

        <div class="foot-note">
          ${esPresupuesto ? 'Documento de presupuesto — No descuenta inventario hasta su aprobación.' : 'Documento administrativo interno de control de despacho y cobranza.'}
        </div>
      </div>
    </body>
    </html>
  `);
  ventana.document.close();
}