import { useState, useMemo } from 'react';
import {
  Search, ShoppingCart, Plus, Minus, Trash2, CheckCircle2, AlertCircle, Image as ImageIcon, X,
} from 'lucide-react';

export default function PuntoVenta({ productos, usuarioActual, onRegistrarVenta }) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroMarca, setFiltroMarca] = useState('todas');
  const [carrito, setCarrito] = useState([]);
  const [procesando, setProcesando] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState(null);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  const marcasDisponibles = useMemo(() => {
    return [
      ...new Set(productos.map((p) => (p.marca || '').trim()).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b));
  }, [productos]);

  const q = busqueda.trim().toLowerCase();
  const productosFiltrados = productos.filter((p) => {
    const coincideTexto =
      !q ||
      p.nombre.toLowerCase().includes(q) ||
      (p.referencia || '').toLowerCase().includes(q) ||
      (p.marca || '').toLowerCase().includes(q) ||
      (p.categoria || '').toLowerCase().includes(q) ||
      (p.descripcion || '').toLowerCase().includes(q);

    if (!coincideTexto) return false;
    if (filtroMarca !== 'todas' && (p.marca || '').trim() !== filtroMarca) return false;
    return true;
  });

  const agregarAlCarrito = (producto) => {
    if (producto.stock <= 0) return;
    setCarrito((prev) => {
      const existe = prev.find((i) => i.producto.id === producto.id);
      if (existe) {
        if (existe.cantidad >= producto.stock) return prev;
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
          if (nuevaCant > item.producto.stock) return item;
          return { ...item, cantidad: nuevaCant };
        })
        .filter((item) => item.cantidad > 0)
    );
  };

  const totalCarrito = carrito.reduce(
    (acc, item) => acc + Number(item.producto.precio) * item.cantidad,
    0
  );

  const confirmarVenta = async () => {
    if (carrito.length === 0 || procesando) return;
    setProcesando(true);
    setMensaje({ tipo: '', texto: '' });

    const res = await onRegistrarVenta(carrito);
    if (res.ok) {
      setCarrito([]);
      setMensaje({
        tipo: 'ok',
        texto: `Venta #${res.ventaId} registrada por ${usuarioActual.nombre}`,
      });
    } else {
      setMensaje({ tipo: 'error', texto: res.error || 'Error al procesar la venta' });
    }
    setProcesando(false);
    setTimeout(() => setMensaje({ tipo: '', texto: '' }), 4000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Punto de Venta</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Vendedor activo:{' '}
          <strong className="text-indigo-600 dark:text-indigo-400">{usuarioActual.nombre}</strong>
        </p>
      </div>

      {mensaje.texto && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
          }`}
        >
          {mensaje.tipo === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
          )}
          {mensaje.texto}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                placeholder="Buscar por nombre, referencia, marca o característica..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <select
              value={filtroMarca}
              onChange={(e) => setFiltroMarca(e.target.value)}
              className="px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:w-48"
            >
              <option value="todas">Todas las marcas</option>
              {marcasDisponibles.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {productosFiltrados.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
              No se encontraron productos con ese criterio.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {productosFiltrados.map((prod) => {
                const enCarrito = carrito.find((i) => i.producto.id === prod.id)?.cantidad || 0;
                const disponible = prod.stock - enCarrito;
                const agotado = prod.stock === 0;

                return (
                  <div
                    key={prod.id}
                    className={`bg-white dark:bg-slate-900 p-4 rounded-xl border transition flex flex-col justify-between ${
                      agotado
                        ? 'border-red-200 dark:border-red-900/60 opacity-70'
                        : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600'
                    }`}
                  >
                    <div className="flex gap-3">
                      {prod.foto_url ? (
                        <button
                          type="button"
                          onClick={() => setFotoAmpliada(prod)}
                          className="shrink-0 cursor-pointer"
                          title="Ampliar foto"
                        >
                          <img
                            src={prod.foto_url}
                            alt={prod.nombre}
                            className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 hover:opacity-85 transition"
                          />
                        </button>
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                          <ImageIcon className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex flex-wrap gap-1">
                            {prod.referencia && (
                              <span className="font-mono text-[10px] font-semibold bg-slate-800 dark:bg-slate-700 text-white px-1.5 py-0.5 rounded">
                                {prod.referencia}
                              </span>
                            )}
                            {prod.marca && (
                              <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full">
                                {prod.marca}
                              </span>
                            )}
                          </div>
                          <span className="text-base font-bold text-slate-900 dark:text-white shrink-0">
                            ${Number(prod.precio).toFixed(2)}
                          </span>
                        </div>

                        <h3 className="font-semibold text-slate-800 dark:text-slate-100 text-sm mt-1 leading-snug">
                          {prod.nombre}
                        </h3>

                        {prod.descripcion && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {prod.descripcion}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {agotado ? (
                        <span className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 px-2.5 py-1 rounded-md">
                          Agotado en almacén
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-medium px-2.5 py-1 rounded-md ${
                            prod.stock <= prod.stock_minimo
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          Stock: {prod.stock} uds
                        </span>
                      )}

                      <button
                        onClick={() => agregarAlCarrito(prod)}
                        disabled={disponible <= 0}
                        className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white text-xs font-medium rounded-lg hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm h-fit sticky top-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <ShoppingCart className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">Ticket de Venta</h3>
          </div>

          {carrito.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">
              Agrega productos del catálogo para registrar una venta.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 my-3 max-h-80 overflow-y-auto">
              {carrito.map(({ producto, cantidad }) => (
                <div key={producto.id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                      {producto.nombre}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ${Number(producto.precio).toFixed(2)} x {cantidad} ={' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        ${(Number(producto.precio) * cantidad).toFixed(2)}
                      </strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => ajustarCantidad(producto.id, -1)}
                      className="p-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 w-5 text-center">
                      {cantidad}
                    </span>
                    <button
                      onClick={() => ajustarCantidad(producto.id, 1)}
                      disabled={cantidad >= producto.stock}
                      className="p-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => ajustarCantidad(producto.id, -cantidad)}
                      className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded ml-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 mt-2 space-y-3">
            <div className="flex justify-between items-center text-base font-bold text-slate-900 dark:text-white">
              <span>Total a cobrar</span>
              <span>${totalCarrito.toFixed(2)}</span>
            </div>
            <button
              onClick={confirmarVenta}
              disabled={carrito.length === 0 || procesando}
              className="w-full py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {procesando ? 'Guardando venta...' : 'Confirmar Venta'}
            </button>
          </div>
        </div>
      </div>

      {fotoAmpliada && (
        <div
          onClick={() => setFotoAmpliada(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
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
                  {[fotoAmpliada.referencia, fotoAmpliada.marca].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button
                onClick={() => setFotoAmpliada(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={fotoAmpliada.foto_url}
              alt={fotoAmpliada.nombre}
              className="w-full max-h-[70vh] object-contain bg-slate-50 dark:bg-slate-950"
            />
            {fotoAmpliada.descripcion && (
              <div className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800">
                {fotoAmpliada.descripcion}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}