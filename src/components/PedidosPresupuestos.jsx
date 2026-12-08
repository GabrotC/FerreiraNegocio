import { useState, useMemo } from 'react';
import {
  Clock, FileText, FileCheck2, CheckCircle2, XCircle, Printer, Send,
  Search, AlertCircle, Trash2, X,
} from 'lucide-react';
import { imprimirDocumento } from '../lib/documentosPrint';

export default function PedidosPresupuestos({
  esAdmin,
  ventas,
  config,
  onAprobarPedido,
  onRechazarPedido,
  onEnviarPresupuestoACola,
  onEliminarVenta,
  onNuevoDocumento,
}) {
  const [pestana, setPestana] = useState('cola'); // cola | presupuestos | notas | rechazados
  const [busqueda, setBusqueda] = useState('');
  const [procesandoId, setProcesandoId] = useState(null);
  const [pedidoARechazar, setPedidoARechazar] = useState(null);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 5000);
  };

  const enCola = useMemo(() => ventas.filter((v) => v.estado === 'en_cola'), [ventas]);
  const presupuestos = useMemo(
    () => ventas.filter((v) => v.tipo_documento === 'presupuesto' && v.estado === 'borrador'),
    [ventas]
  );
  const notasEntrega = useMemo(() => ventas.filter((v) => v.estado === 'aprobado'), [ventas]);
  const rechazados = useMemo(() => ventas.filter((v) => v.estado === 'rechazado'), [ventas]);

  const listaActual = useMemo(() => {
    const base =
      pestana === 'cola'
        ? enCola
        : pestana === 'presupuestos'
          ? presupuestos
          : pestana === 'notas'
            ? notasEntrega
            : rechazados;

    const q = busqueda.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (v) =>
        (v.numero_documento || '').toLowerCase().includes(q) ||
        (v.clientes?.razon_social || '').toLowerCase().includes(q) ||
        (v.clientes?.codigo_interno || '').toLowerCase().includes(q) ||
        (v.perfiles?.nombre || '').toLowerCase().includes(q) ||
        (v.metodo_pago || '').toLowerCase().includes(q)
    );
  }, [pestana, enCola, presupuestos, notasEntrega, rechazados, busqueda]);

  const handleAprobar = async (venta) => {
    if (
      !confirm(
        `¿Aprobar el pedido ${venta.numero_documento || `#${venta.id}`} por $${Number(venta.total).toFixed(2)}?\n\nEsto descontará los productos del inventario y generará la Nota de Entrega.`
      )
    ) {
      return;
    }
    setProcesandoId(venta.id);
    const res = await onAprobarPedido(venta.id);
    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Pedido #${venta.id} aprobado. Stock descontado y Nota de Entrega generada.`
      );
    } else {
      mostrarAviso('error', res?.error || 'No se pudo aprobar el pedido');
    }
    setProcesandoId(null);
  };

  const handleConfirmarRechazo = async (e) => {
    e.preventDefault();
    if (!pedidoARechazar) return;
    setProcesandoId(pedidoARechazar.id);
    const res = await onRechazarPedido(pedidoARechazar.id, motivoRechazo.trim());
    if (res?.ok) {
      mostrarAviso('ok', `Pedido ${pedidoARechazar.numero_documento || `#${pedidoARechazar.id}`} rechazado.`);
      setPedidoARechazar(null);
      setMotivoRechazo('');
    } else {
      mostrarAviso('error', res?.error || 'Error al rechazar pedido');
    }
    setProcesandoId(null);
  };

  const handlePasarACola = async (venta) => {
    setProcesandoId(venta.id);
    const res = await onEnviarPresupuestoACola(venta.id);
    if (res?.ok) {
      mostrarAviso('ok', `Presupuesto enviado a la Cola de Pedidos del Administrador.`);
      setPestana('cola');
    } else {
      mostrarAviso('error', res?.error || 'No se pudo enviar a cola');
    }
    setProcesandoId(null);
  };

  const handleBorrarBorrador = async (venta) => {
    if (!confirm(`¿Eliminar definitivamente ${venta.numero_documento || `#${venta.id}`}?`)) return;
    setProcesandoId(venta.id);
    const res = await onEliminarVenta(venta.id, false);
    if (res?.ok) mostrarAviso('ok', 'Documento eliminado.');
    else mostrarAviso('error', res?.error || 'No se pudo eliminar');
    setProcesandoId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Cola de Pedidos, Presupuestos y Notas de Entrega
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {esAdmin
              ? 'Revisa y aprueba pedidos enviados por los vendedores, imprime presupuestos y emite notas de entrega'
              : 'Consulta el estado de tus pedidos en cola, convierte presupuestos en pedidos e imprime tus documentos'}
          </p>
        </div>

        <button
          type="button"
          onClick={onNuevoDocumento}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer self-start sm:self-auto"
        >
          + Nuevo Pedido / Presupuesto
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

      {/* Pestañas + Buscador */}
      <div className="flex flex-col lg:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'cola', label: `En Cola (${enCola.length})`, icon: Clock },
            { id: 'presupuestos', label: `Presupuestos (${presupuestos.length})`, icon: FileText },
            { id: 'notas', label: `Notas de Entrega (${notasEntrega.length})`, icon: FileCheck2 },
            { id: 'rechazados', label: `Rechazados (${rechazados.length})`, icon: XCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPestana(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  pestana === tab.id
                    ? tab.id === 'cola'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar documento, cliente o vendedor..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Listado de documentos */}
      {listaActual.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
          No hay documentos en esta bandeja.
        </div>
      ) : (
        <div className="space-y-3">
          {listaActual.map((v) => {
            const ocupado = procesandoId === v.id;
            const total = Number(v.total || 0);
            const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
            const saldo = Math.max(0, total - pagado);

            return (
              <div
                key={v.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-700 text-white">
                        {v.numero_documento || `#${v.id}`}
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(v.fecha).toLocaleString('es-VE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          v.condicion_pago === 'credito'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        {v.condicion_pago === 'credito'
                          ? `Crédito ${v.dias_credito || 0}d`
                          : 'Contado'}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {v.metodo_pago || 'Efectivo ($)'}
                      </span>
                      {v.estado === 'aprobado' && (
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            saldo <= 0.01
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {saldo <= 0.01 ? 'Pagado' : `Por cobrar: $${saldo.toFixed(2)}`}
                        </span>
                      )}
                    </div>

                    <h3 className="font-bold text-slate-800 dark:text-slate-100">
                      {v.clientes?.codigo_interno ? `[${v.clientes.codigo_interno}] ` : ''}
                      {v.clientes?.razon_social || 'Cliente General / Mostrador'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Vendedor: <strong>{v.perfiles?.nombre || 'Usuario'}</strong>
                      {v.perfiles?.codigo_interno ? ` (${v.perfiles.codigo_interno})` : ''}
                      {v.clientes?.zona ? ` · Zona: ${v.clientes.zona}` : ''}
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0">
                    <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                      ${total.toFixed(2)}
                    </p>
                    {Number(v.descuento_total || 0) > 0 && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Desc. aplicado: -${Number(v.descuento_total).toFixed(2)}
                      </p>
                    )}
                    {Number(v.tasa_bcv_aplicada || 1) > 1 && (
                      <p className="text-[11px] text-slate-500">
                        Bs {(total * Number(v.tasa_bcv_aplicada)).toFixed(2)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Lista de repuestos */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {(v.detalle_ventas || []).map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs"
                    >
                      {item.productos?.codigo_interno && (
                        <span className="font-mono text-[10px] text-slate-500">
                          [{item.productos.codigo_interno}]
                        </span>
                      )}
                      {item.productos?.nombre || 'Producto'}
                      <strong className="text-indigo-600 dark:text-indigo-400">
                        x{item.cantidad}
                      </strong>
                      <span className="text-[11px] text-slate-400">
                        (${Number(item.subtotal).toFixed(2)})
                      </span>
                    </span>
                  ))}
                </div>

                {v.observaciones && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-800/40 px-3 py-1.5 rounded-lg">
                    Obs: {v.observaciones}
                  </p>
                )}

                {/* Botones de acción */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Imprimir Presupuesto o Nota de Entrega */}
                  <button
                    type="button"
                    onClick={() => imprimirDocumento({ venta: v, config })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {v.tipo_documento === 'presupuesto'
                      ? 'Imprimir Presupuesto'
                      : v.estado === 'aprobado'
                        ? 'Imprimir Nota de Entrega'
                        : 'Imprimir Pedido'}
                  </button>

                  {/* Presupuesto -> Enviar a Cola */}
                  {v.tipo_documento === 'presupuesto' && v.estado === 'borrador' && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => handlePasarACola(v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg disabled:bg-indigo-400 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {ocupado ? 'Enviando...' : 'Pasar a Cola de Pedidos'}
                    </button>
                  )}

                  {/* Admin aprueba o rechaza pedidos en cola */}
                  {esAdmin && v.estado === 'en_cola' && (
                    <>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => handleAprobar(v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg disabled:bg-emerald-400 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ocupado ? 'Aprobando...' : 'Aprobar y Despachar'}
                      </button>

                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => {
                          setPedidoARechazar(v);
                          setMotivoRechazo('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 text-red-600 dark:text-red-400 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Rechazar
                      </button>
                    </>
                  )}

                  {/* Admin puede eliminar presupuestos o pedidos rechazados */}
                  {esAdmin && (v.estado === 'borrador' || v.estado === 'rechazado') && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => handleBorrarBorrador(v)}
                      className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                      title="Eliminar registro"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Rechazar Pedido */}
      {pedidoARechazar && (
        <div
          onClick={() => setPedidoARechazar(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarRechazo}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800 dark:text-white">
                Rechazar Pedido {pedidoARechazar.numero_documento || `#${pedidoARechazar.id}`}
              </h4>
              <button
                type="button"
                onClick={() => setPedidoARechazar(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Motivo del rechazo
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ej: Cliente sin crédito aprobado / Sin stock físico..."
                value={motivoRechazo}
                onChange={(e) => setMotivoRechazo(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPedidoARechazar(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                Confirmar Rechazo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}