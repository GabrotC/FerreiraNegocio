import { useState, useMemo, useEffect } from 'react';
import {
  Search, ShoppingCart, Plus, Minus, Trash2, CheckCircle2, AlertCircle,
  Image as ImageIcon, X, FileText, Send, ShieldAlert, Car, CheckCheck,
  Percent, Printer, Zap, Building2, Clock, UserCheck, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { imprimirDocumento } from '../lib/documentosPrint';

const POR_PAGINA_POS = 30;

export default function PuntoVenta({
  esAdmin,
  productos = [],
  clientes = [],
  ventas = [],
  estadoCreditoClientes = [],
  metodosPago = [],
  config,
  usuarioActual,
  onCrearPedidoOPresupuesto,
  onIrAPedidos,
}) {
  const [modoVenta, setModoVenta] = useState('rapida');

  const [busqueda, setBusqueda] = useState('');
  const [filtroMarca, setFiltroMarca] = useState('todas');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [paginaPos, setPaginaPos] = useState(1);
  const [carrito, setCarrito] = useState([]);

  const [nombreCompradorRapido, setNombreCompradorRapido] = useState('');

  const [tipoDocumento, setTipoDocumento] = useState('pedido');
  const [clienteId, setClienteId] = useState('');
  const [condicionPago, setCondicionPago] = useState('contado');
  const [diasCredito, setDiasCredito] = useState('15');
  const [estaPagado, setEstaPagado] = useState(true);
  const [autorizarMoraAdmin, setAutorizarMoraAdmin] = useState(false);

  const [metodoPago, setMetodoPago] = useState('Efectivo ($)');
  const [descuentoAdicional, setDescuentoAdicional] = useState('0');
  const [observaciones, setObservaciones] = useState('');

  const [procesando, setProcesando] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState(null);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '', ventaCreada: null });

  const tasaBcv = Number(config?.tasa_bcv || 1);
  const descBinanceRef = Number(config?.descuento_binance_pct || 0);

  const esRapida = modoVenta === 'rapida';
  const esPresupuesto = !esRapida && tipoDocumento === 'presupuesto';

  const metodosActivos = useMemo(() => {
    const lista = (metodosPago || []).filter((m) => m.activo !== false);
    if (lista.length > 0) return lista;
    return [
      { id: 1, nombre: 'Pago Móvil', descuento_pct: 0 },
      { id: 2, nombre: 'Punto de Venta', descuento_pct: 0 },
      { id: 3, nombre: 'Efectivo ($)', descuento_pct: 0 },
      { id: 4, nombre: 'Zelle', descuento_pct: 0 },
      { id: 5, nombre: 'Transferencia', descuento_pct: 0 },
      { id: 6, nombre: 'Binance', descuento_pct: 0 },
    ];
  }, [metodosPago]);

  const metodoSeleccionadoObj = useMemo(
    () => metodosActivos.find((m) => m.nombre === metodoPago) || metodosActivos[0],
    [metodosActivos, metodoPago]
  );

  const marcasDisponibles = useMemo(
    () =>
      [...new Set(productos.map((p) => (p.marca || '').trim()).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [productos]
  );

  const categoriasDisponibles = useMemo(
    () => [...new Set(productos.map((p) => (p.categoria || '').trim()).filter(Boolean))].sort(),
    [productos]
  );

  const clienteObj = useMemo(
    () => (clientes || []).find((c) => String(c.id) === String(clienteId)) || null,
    [clientes, clienteId]
  );

  const estadoCreditoCliente = useMemo(() => {
    if (!clienteObj) return null;

    const desdeRpc = (estadoCreditoClientes || []).find(
      (r) => String(r.cliente_id) === String(clienteObj.id)
    );
    if (desdeRpc) {
      return {
        deuda: Number(desdeRpc.deuda_actual || 0),
        vencidas: Number(desdeRpc.cuotas_vencidas || 0),
        maxMora: Number(desdeRpc.max_dias_mora || 0),
        limite: Number(desdeRpc.limite_credito || 0),
        disponible: Number(desdeRpc.credito_disponible || 0),
      };
    }

    const hoy = Date.now();
    let deuda = 0;
    let vencidas = 0;
    let maxMora = 0;
    (ventas || []).forEach((v) => {
      if (v.estado !== 'aprobado' || String(v.cliente_id) !== String(clienteObj.id)) return;
      const tot = Number(v.total || 0);
      const pag = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      const pend = Math.max(0, tot - pag);
      if (pend > 0.01) {
        deuda += pend;
        if (v.fecha_vencimiento) {
          const dias = Math.floor((hoy - new Date(v.fecha_vencimiento).getTime()) / 86400000);
          if (dias > 0) {
            vencidas += 1;
            maxMora = Math.max(maxMora, dias);
          }
        }
      }
    });

    const limite = Number(clienteObj.limite_credito || 0);
    return { deuda, vencidas, maxMora, limite, disponible: Math.max(0, limite - deuda) };
  }, [clienteObj, estadoCreditoClientes, ventas]);

  const handleSeleccionarCliente = (nuevoId) => {
    setClienteId(nuevoId);
    setAutorizarMoraAdmin(false);
    const cli = (clientes || []).find((c) => String(c.id) === String(nuevoId));
    if (cli && cli.dias_credito_default !== undefined) {
      setDiasCredito(String(cli.dias_credito_default || 15));
    }
  };

  const cambiarModo = (nuevoModo) => {
    setModoVenta(nuevoModo);
    setMensaje({ tipo: '', texto: '', ventaCreada: null });
    if (nuevoModo === 'rapida') {
      setTipoDocumento('pedido');
      setCondicionPago('contado');
      setEstaPagado(true);
    }
  };

  const q = busqueda.trim().toLowerCase();
  const productosFiltrados = useMemo(() => {
    return productos.filter((p) => {
      const coincideTexto =
        !q ||
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.codigo_interno || '').toLowerCase().includes(q) ||
        (p.referencia || '').toLowerCase().includes(q) ||
        (p.marca || '').toLowerCase().includes(q) ||
        (p.categoria || '').toLowerCase().includes(q) ||
        (p.vehiculos_compatibles || '').toLowerCase().includes(q) ||
        (p.descripcion || '').toLowerCase().includes(q);

      if (!coincideTexto) return false;
      if (filtroMarca !== 'todas' && (p.marca || '').trim() !== filtroMarca) return false;
      if (filtroCategoria !== 'todas' && (p.categoria || '').trim() !== filtroCategoria) return false;
      return true;
    });
  }, [productos, q, filtroMarca, filtroCategoria]);

  useEffect(() => {
    setPaginaPos(1);
  }, [q, filtroMarca, filtroCategoria]);

  const totalPagsPos = Math.max(1, Math.ceil(productosFiltrados.length / POR_PAGINA_POS));
  const pagPosSegura = Math.min(paginaPos, totalPagsPos);
  const productosPosPagina = useMemo(() => {
    const ini = (pagPosSegura - 1) * POR_PAGINA_POS;
    return productosFiltrados.slice(ini, ini + POR_PAGINA_POS);
  }, [productosFiltrados, pagPosSegura]);

  const agregarAlCarrito = (producto) => {
    if (!esPresupuesto && producto.stock <= 0) return;
    setCarrito((prev) => {
      const existe = prev.find((i) => i.producto.id === producto.id);
      if (existe) {
        if (!esPresupuesto && existe.cantidad >= producto.stock) return prev;
        return prev.map((i) =>
          i.producto.id === producto.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [...prev, { producto, cantidad: 1 }];
    });
  };

  const ajustarCantidad = (productoId, delta) => {
    setCarrito((prev) =>
      prev
        .map((item) => {
          if (item.producto.id !== productoId) return item;
          const nuevaCant = item.cantidad + delta;
          if (!esPresupuesto && nuevaCant > item.producto.stock) return item;
          return { ...item, cantidad: nuevaCant };
        })
        .filter((item) => item.cantidad > 0)
    );
  };

  const subtotalCarrito = carrito.reduce(
    (acc, item) => acc + Number(item.producto.precio) * item.cantidad,
    0
  );
  const descMetodoPct = Number(metodoSeleccionadoObj?.descuento_pct || 0);
  const descAdicPct = Math.max(0, Math.min(100, parseFloat(descuentoAdicional) || 0));
  const pctTotal = Math.min(100, descMetodoPct + descAdicPct);
  const descuentoTotal = Number(((subtotalCarrito * pctTotal) / 100).toFixed(2));
  const totalFinal = Math.max(0, Number((subtotalCarrito - descuentoTotal).toFixed(2)));

  const motivoAutorizacion = useMemo(() => {
    if (esRapida || esPresupuesto || !clienteObj || !estadoCreditoCliente) return null;

    if (estadoCreditoCliente.vencidas > 0) {
      return `Este cliente tiene ${estadoCreditoCliente.vencidas} cuota(s) vencida(s) (${estadoCreditoCliente.maxMora} día(s) de mora). El administrador debe decidir si autoriza venderle.`;
    }
    if (condicionPago === 'credito') {
      if (estadoCreditoCliente.limite <= 0) {
        return 'Este cliente no tiene línea de crédito habilitada. Al pedir a crédito, pasará a la cola del administrador para autorización.';
      }
      if (estadoCreditoCliente.deuda + totalFinal > estadoCreditoCliente.limite + 0.01) {
        return esAdmin
          ? `Supera el límite de crédito ($${estadoCreditoCliente.disponible.toFixed(2)} disponibles de $${estadoCreditoCliente.limite.toFixed(2)}).`
          : 'Este pedido supera el límite de crédito del cliente. Pasará a la cola del administrador para autorización.';
      }
    }
    return null;
  }, [esRapida, esPresupuesto, clienteObj, estadoCreditoCliente, condicionPago, totalFinal, esAdmin]);

  const vaACola = Boolean(motivoAutorizacion) && !(esAdmin && autorizarMoraAdmin);

  const confirmarOperacion = async () => {
    if (carrito.length === 0 || procesando) return;

    if (!esRapida && !clienteId) {
      setMensaje({
        tipo: 'error',
        texto:
          'Selecciona un cliente habitual de la lista (o cambia al menú "Venta Rápida" para una persona no registrada).',
        ventaCreada: null,
      });
      return;
    }

    setProcesando(true);
    setMensaje({ tipo: '', texto: '', ventaCreada: null });

    const obsFinal = esRapida
      ? [
          nombreCompradorRapido.trim()
            ? `Comprador mostrador: ${nombreCompradorRapido.trim()}`
            : 'Venta rápida mostrador',
          observaciones.trim(),
        ]
          .filter(Boolean)
          .join(' | ')
      : observaciones.trim();

    const res = await onCrearPedidoOPresupuesto({
      carrito,
      clienteId: esRapida ? null : Number(clienteId),
      tipoDocumento: esRapida ? 'pedido' : tipoDocumento,
      condicionPago: esRapida ? 'contado' : condicionPago,
      diasCredito: !esRapida && condicionPago === 'credito' ? parseInt(diasCredito || '0', 10) : 0,
      metodoPago: metodoSeleccionadoObj?.nombre || metodoPago,
      descuentoAdicionalPct: descAdicPct,
      estaPagado: esRapida ? true : condicionPago === 'contado' ? estaPagado : false,
      observaciones: obsFinal,
      aprobarInmediato: esAdmin && autorizarMoraAdmin,
    });

    if (res.ok) {
      setCarrito([]);
      setDescuentoAdicional('0');
      setObservaciones('');
      setNombreCompradorRapido('');
      setAutorizarMoraAdmin(false);

      const estadoFinal = res.venta?.estado;
      const numDoc = res.venta?.numero_documento || `#${res.ventaId}`;
      const textoExito =
        estadoFinal === 'borrador'
          ? `Presupuesto ${numDoc} guardado correctamente.`
          : estadoFinal === 'en_cola'
            ? `Pedido ${numDoc} enviado a la Cola de Aprobación del Administrador (cliente con cuota vencida o sin crédito).`
            : `Venta ${numDoc} completada al instante y descontada del inventario.`;

      setMensaje({
        tipo: 'ok',
        texto: textoExito,
        ventaCreada: res.venta || null,
      });
    } else {
      setMensaje({
        tipo: 'error',
        texto: res.error || 'Error al procesar la venta',
        ventaCreada: null,
      });
    }
    setProcesando(false);
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            {esRapida ? 'Venta Rápida (Mostrador)' : 'Clientes Habituales y Presupuestos'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Vendedor:{' '}
            <strong className="text-indigo-600 dark:text-indigo-400">
              {usuarioActual.nombre}
              {usuarioActual.codigo_interno ? ` (${usuarioActual.codigo_interno})` : ''}
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <button
            type="button"
            onClick={() => cambiarModo('rapida')}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              esRapida
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>Venta Rápida (Persona X)</span>
          </button>

          <button
            type="button"
            onClick={() => cambiarModo('habitual')}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              !esRapida
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Cliente Habitual</span>
          </button>
        </div>
      </div>

      {mensaje.texto && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl text-sm font-medium border ${
            mensaje.tipo === 'ok'
              ? mensaje.ventaCreada?.estado === 'en_cola'
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {mensaje.tipo === 'ok' ? (
              mensaje.ventaCreada?.estado === 'en_cola' ? (
                <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span>{mensaje.texto}</span>
          </div>
          {mensaje.tipo === 'ok' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {mensaje.ventaCreada && (
                <button
                  type="button"
                  onClick={() => imprimirDocumento({ venta: mensaje.ventaCreada, config })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir PDF
                </button>
              )}
              {onIrAPedidos && (
                <button
                  type="button"
                  onClick={onIrAPedidos}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Ver Cola / Docs
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                placeholder="Buscar por código, nombre, referencia, marca, vehículo o especificación..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <select
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 sm:w-44"
            >
              <option value="todas">Todas las categorías</option>
              {categoriasDisponibles.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={filtroMarca}
              onChange={(e) => setFiltroMarca(e.target.value)}
              className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 sm:w-40"
            >
              <option value="todas">Todas las marcas</option>
              {marcasDisponibles.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {productosPosPagina.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
              No se encontraron repuestos con ese criterio.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {productosPosPagina.map((prod) => {
                const enCarrito = carrito.find((i) => i.producto.id === prod.id)?.cantidad || 0;
                const disponible = prod.stock - enCarrito;
                const agotado = prod.stock === 0;
                const precioUsd = Number(prod.precio);
                const precioBin =
                  descBinanceRef > 0 ? precioUsd * (1 - descBinanceRef / 100) : precioUsd;
                const specs = Array.isArray(prod.especificaciones_extra)
                  ? prod.especificaciones_extra
                  : [];

                return (
                  <div
                    key={prod.id}
                    className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition flex flex-col justify-between shadow-xs hover:shadow-md ${
                      agotado && !esPresupuesto
                        ? 'border-red-200 dark:border-red-900/60 opacity-70'
                        : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600'
                    }`}
                  >
                    <div className="flex gap-3">
                      {prod.foto_url ? (
                        <button
                          type="button"
                          onClick={() => setFotoAmpliada(prod)}
                          className="w-16 h-16 rounded-xl bg-white dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 cursor-pointer overflow-hidden"
                          title="Ampliar foto"
                        >
                          <img
                            src={prod.foto_url}
                            alt={prod.nombre}
                            loading="lazy"
                            decoding="async"
                            className="max-w-full max-h-full w-auto h-auto object-contain"
                          />
                        </button>
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                          <ImageIcon className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex flex-wrap gap-1">
                            {prod.codigo_interno && (
                              <span className="font-mono text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                                {prod.codigo_interno}
                              </span>
                            )}
                            {prod.referencia && (
                              <span className="font-mono text-[10px] font-semibold bg-slate-800 dark:bg-slate-700 text-white px-1.5 py-0.5 rounded">
                                {prod.referencia}
                              </span>
                            )}
                            {prod.marca && (
                              <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded-full">
                                {prod.marca}
                              </span>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-base font-extrabold text-slate-900 dark:text-white leading-none">
                              ${precioUsd.toFixed(2)}
                            </p>
                            {descBinanceRef > 0 && (
                              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                                Bin: ${precioBin.toFixed(2)}
                              </p>
                            )}
                          </div>
                        </div>

                        <h3 className="font-bold text-slate-800 dark:text-white text-sm mt-1 leading-snug">
                          {prod.nombre}
                        </h3>

                        {prod.vehiculos_compatibles && (
                          <p className="text-[11px] text-indigo-600 dark:text-indigo-300 mt-1 flex items-center gap-1 truncate">
                            <Car className="w-3 h-3 shrink-0" />
                            <span className="truncate">{prod.vehiculos_compatibles}</span>
                          </p>
                        )}

                        {specs.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {specs.slice(0, 2).map((s, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                {s.clave}: <strong>{s.valor}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {agotado ? (
                        <span className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 px-2.5 py-1 rounded-lg">
                          {esPresupuesto ? 'Stock: 0 (Cotizable)' : 'Agotado'}
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                            prod.stock <= prod.stock_minimo
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          Stock: {prod.stock} {prod.unidad_medida || 'uds'}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => agregarAlCarrito(prod)}
                        disabled={!esPresupuesto && disponible <= 0}
                        className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {enCarrito > 0 ? `En ticket (${enCarrito})` : 'Agregar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {totalPagsPos > 1 && (
            <div className="bg-white dark:bg-slate-900 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Mostrando {(pagPosSegura - 1) * POR_PAGINA_POS + 1} -{' '}
                {Math.min(pagPosSegura * POR_PAGINA_POS, productosFiltrados.length)} de{' '}
                <strong>{productosFiltrados.length}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagPosSegura <= 1}
                  onClick={() => setPaginaPos((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold px-2">
                  {pagPosSegura} / {totalPagsPos}
                </span>
                <button
                  type="button"
                  disabled={pagPosSegura >= totalPagsPos}
                  onClick={() => setPaginaPos((p) => Math.min(totalPagsPos, p + 1))}
                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm h-fit sticky top-20 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              {esRapida ? (
                <Zap className="w-5 h-5 text-emerald-500" />
              ) : esPresupuesto ? (
                <FileText className="w-5 h-5 text-amber-500" />
              ) : (
                <ShoppingCart className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              )}
              <h3 className="font-bold text-slate-800 dark:text-white">
                {esRapida
                  ? 'Venta Rápida (Persona X)'
                  : esPresupuesto
                    ? 'Presupuesto a Cliente'
                    : 'Venta a Cliente Habitual'}
              </h3>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {carrito.reduce((a, b) => a + b.cantidad, 0)} art.
            </span>
          </div>

          {esRapida ? (
            <div className="space-y-3">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
                Venta directa de contado para clientes ocasionales. Se factura y descuenta del
                inventario de inmediato.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre / Dato del comprador (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Persona de mostrador, placa o nombre..."
                  value={nombreCompradorRapido}
                  onChange={(e) => setNombreCompradorRapido(e.target.value)}
                  className={inputBase}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setTipoDocumento('pedido')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    !esPresupuesto
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Venta / Facturar
                </button>
                <button
                  type="button"
                  onClick={() => setTipoDocumento('presupuesto')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    esPresupuesto
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Presupuesto
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Cliente Registrado *
                </label>
                <select
                  value={clienteId}
                  onChange={(e) => handleSeleccionarCliente(e.target.value)}
                  className={inputBase}
                >
                  <option value="">-- Selecciona un cliente habitual --</option>
                  {(clientes || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.codigo_interno}] {c.razon_social} {c.zona ? `(${c.zona})` : ''}
                    </option>
                  ))}
                </select>

                {clienteObj && estadoCreditoCliente && (
                  esAdmin ? (
                    <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                      <span>
                        Límite: <strong>${estadoCreditoCliente.limite.toFixed(2)}</strong>
                      </span>
                      <span>
                        Debe:{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          ${estadoCreditoCliente.deuda.toFixed(2)}
                        </strong>
                      </span>
                      <span>
                        Disp:{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          ${estadoCreditoCliente.disponible.toFixed(2)}
                        </strong>
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 font-semibold flex items-center gap-1.5">
                      {estadoCreditoCliente.vencidas > 0 ? (
                        <span className="text-rose-600 dark:text-rose-400">
                          Cuota vencida ({estadoCreditoCliente.maxMora}d mora) · Requiere permiso del
                          Admin
                        </span>
                      ) : estadoCreditoCliente.limite <= 0 || estadoCreditoCliente.disponible <= 0 ? (
                        <span className="text-amber-600 dark:text-amber-400">
                          Al día · Solo contado (sin límite de crédito)
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" /> Cliente al día · Venta inmediata
                        </span>
                      )}
                    </div>
                  )
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Condición
                  </label>
                  <select
                    value={condicionPago}
                    onChange={(e) => setCondicionPago(e.target.value)}
                    className={inputBase}
                  >
                    <option value="contado">De Contado</option>
                    <option value="credito">A Crédito</option>
                  </select>
                </div>

                {condicionPago === 'credito' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Plazo (días)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="180"
                      value={diasCredito}
                      onChange={(e) => setDiasCredito(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Estado cobro
                    </label>
                    <select
                      value={estaPagado ? 'pagado' : 'por_cobrar'}
                      onChange={(e) => setEstaPagado(e.target.value === 'pagado')}
                      className={inputBase}
                    >
                      <option value="pagado">Pagado</option>
                      <option value="por_cobrar">Por Cobrar</option>
                    </select>
                  </div>
                )}
              </div>

              {motivoAutorizacion && (
                <div className="space-y-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span className="leading-relaxed">{motivoAutorizacion}</span>
                  </div>

                  {esAdmin && (
                    <label className="flex items-center gap-2 pt-1.5 border-t border-amber-200 dark:border-amber-800/80 cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={autorizarMoraAdmin}
                        onChange={(e) => setAutorizarMoraAdmin(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      <span>Autorizar como Administrador y vender de una vez</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Método de Pago
              </label>
              <select
                value={metodoPago}
                onChange={(e) => setMetodoPago(e.target.value)}
                className={inputBase}
              >
                {metodosActivos.map((m) => (
                  <option key={m.id || m.nombre} value={m.nombre}>
                    {m.nombre} {Number(m.descuento_pct) > 0 ? `(-${m.descuento_pct}%)` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Desc. Adicional (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={descuentoAdicional}
                  onChange={(e) => setDescuentoAdicional(e.target.value)}
                  className={`${inputBase} pr-7`}
                />
                <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
              </div>
            </div>
          </div>

          <div className="border-t border-b border-slate-200 dark:border-slate-800 py-2">
            {carrito.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-5">
                Agrega repuestos del catálogo para continuar.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {carrito.map(({ producto, cantidad }) => (
                  <div key={producto.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {producto.nombre}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        ${Number(producto.precio).toFixed(2)} x {cantidad} ={' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          ${(Number(producto.precio) * cantidad).toFixed(2)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => ajustarCantidad(producto.id, -1)}
                        className="p-1 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold w-5 text-center">{cantidad}</span>
                      <button
                        type="button"
                        onClick={() => ajustarCantidad(producto.id, 1)}
                        disabled={!esPresupuesto && cantidad >= producto.stock}
                        className="p-1 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => ajustarCantidad(producto.id, -cantidad)}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <input
            type="text"
            placeholder="Observaciones / Nota de despacho (opcional)..."
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            className={inputBase}
          />

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Subtotal</span>
              <span>${subtotalCarrito.toFixed(2)}</span>
            </div>
            {descMetodoPct > 0 && (
              <div className="flex justify-between text-amber-700 dark:text-amber-400">
                <span>
                  Desc. {metodoSeleccionadoObj?.nombre} ({descMetodoPct}%)
                </span>
                <span>-${((subtotalCarrito * descMetodoPct) / 100).toFixed(2)}</span>
              </div>
            )}
            {descAdicPct > 0 && (
              <div className="flex justify-between text-amber-700 dark:text-amber-400">
                <span>Desc. Adicional ({descAdicPct}%)</span>
                <span>-${((subtotalCarrito * descAdicPct) / 100).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-base font-extrabold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>Total</span>
              <span className="text-emerald-600 dark:text-emerald-400">
                ${totalFinal.toFixed(2)}
              </span>
            </div>
            {tasaBcv > 1 && (
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Ref. BCV (Bs {tasaBcv.toFixed(2)})</span>
                <strong>Bs {(totalFinal * tasaBcv).toFixed(2)}</strong>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={confirmarOperacion}
            disabled={carrito.length === 0 || procesando || (!esRapida && !clienteId)}
            className={`w-full py-2.5 font-extrabold text-sm rounded-xl shadow-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed ${
              esPresupuesto
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                : vaACola
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {esPresupuesto ? (
              <>
                <FileText className="w-4 h-4" />
                {procesando ? 'Guardando...' : 'Guardar Presupuesto'}
              </>
            ) : vaACola ? (
              <>
                <Send className="w-4 h-4" />
                {procesando ? 'Enviando...' : 'Enviar a Cola de Aprobación'}
              </>
            ) : (
              <>
                <CheckCheck className="w-4 h-4" />
                {procesando ? 'Procesando venta...' : 'Completar Venta de Una Vez'}
              </>
            )}
          </button>
        </div>
      </div>

      {fotoAmpliada && (
        <div
          onClick={() => setFotoAmpliada(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-bold text-slate-800 dark:text-white text-sm">
                  {fotoAmpliada.nombre}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[fotoAmpliada.codigo_interno, fotoAmpliada.referencia, fotoAmpliada.marca]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                onClick={() => setFotoAmpliada(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-white dark:bg-slate-950 p-4 flex items-center justify-center min-h-60">
              <img
                src={fotoAmpliada.foto_url}
                alt={fotoAmpliada.nombre}
                className="max-w-full max-h-[70vh] w-auto h-auto object-contain"
              />
            </div>
            {fotoAmpliada.vehiculos_compatibles && (
              <div className="px-4 py-2.5 text-xs text-indigo-700 dark:text-indigo-300 border-t border-slate-200 dark:border-slate-800">
                <strong>Vehículos:</strong> {fotoAmpliada.vehiculos_compatibles}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}