import { useState } from 'react';
import { Search, ShoppingCart, Plus, Minus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';

export default function PuntoVenta({ productos, usuarioActual, onRegistrarVenta }) {
  const [busqueda, setBusqueda] = useState('');
  const [carrito, setCarrito] = useState([]);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  const q = busqueda.trim().toLowerCase();
  const productosFiltrados = productos.filter(
    (p) =>
      !q ||
      p.nombre.toLowerCase().includes(q) ||
      (p.categoria || '').toLowerCase().includes(q) ||
      (p.descripcion || '').toLowerCase().includes(q)
  );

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
        <h2 className="text-2xl font-bold text-slate-800">Punto de Venta</h2>
        <p className="text-sm text-slate-500">
          Vendedor activo: <strong className="text-indigo-600">{usuarioActual.nombre}</strong>
        </p>
      </div>

      {mensaje.texto && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {mensaje.tipo === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600" />
          )}
          {mensaje.texto}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Buscar producto por nombre, categoría o característica..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {productosFiltrados.length === 0 ? (
            <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-400">
              No se encontraron productos disponibles.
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
                    className={`bg-white p-4 rounded-xl border transition flex flex-col justify-between ${
                      agotado ? 'border-red-200 opacity-70' : 'border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                            {prod.categoria || 'General'}
                          </span>
                          <h3 className="font-semibold text-slate-800 mt-1.5">{prod.nombre}</h3>
                        </div>
                        <span className="text-lg font-bold text-slate-900 shrink-0">
                          ${Number(prod.precio).toFixed(2)}
                        </span>
                      </div>

                      {prod.descripcion && (
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                          {prod.descripcion}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
                      {agotado ? (
                        <span className="text-xs font-semibold text-red-600 bg-red-50 px-2.5 py-1 rounded-md">
                          Agotado en almacén
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-medium px-2.5 py-1 rounded-md ${
                            prod.stock <= prod.stock_minimo
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          Stock: {prod.stock} uds
                        </span>
                      )}

                      <button
                        onClick={() => agregarAlCarrito(prod)}
                        disabled={disponible <= 0}
                        className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white text-xs font-medium rounded-lg hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed cursor-pointer"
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

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm h-fit sticky top-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <ShoppingCart className="w-5 h-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-800">Ticket de Venta</h3>
          </div>

          {carrito.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">
              Agrega productos del catálogo para registrar una venta.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 my-3 max-h-80 overflow-y-auto">
              {carrito.map(({ producto, cantidad }) => (
                <div key={producto.id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{producto.nombre}</p>
                    <p className="text-xs text-slate-500">
                      ${Number(producto.precio).toFixed(2)} x {cantidad} ={' '}
                      <strong>${(Number(producto.precio) * cantidad).toFixed(2)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => ajustarCantidad(producto.id, -1)}
                      className="p-1 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-semibold w-5 text-center">{cantidad}</span>
                    <button
                      onClick={() => ajustarCantidad(producto.id, 1)}
                      disabled={cantidad >= producto.stock}
                      className="p-1 bg-slate-100 rounded hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => ajustarCantidad(producto.id, -cantidad)}
                      className="p-1 text-red-500 hover:bg-red-50 rounded ml-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 mt-2 space-y-3">
            <div className="flex justify-between items-center text-base font-bold text-slate-900">
              <span>Total a cobrar</span>
              <span>${totalCarrito.toFixed(2)}</span>
            </div>
            <button
              onClick={confirmarVenta}
              disabled={carrito.length === 0 || procesando}
              className="w-full py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {procesando ? 'Guardando venta...' : 'Confirmar Venta'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}