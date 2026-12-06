import { useState } from 'react';
import {
  Plus, ArrowDownToLine, ArrowUpFromLine, PackagePlus, Pencil, Trash2, Check, X,
} from 'lucide-react';

export default function Inventario({
  productos,
  movimientos,
  onCrearProducto,
  onActualizarProducto,
  onDesactivarProducto,
  onRegistrarEntrada,
}) {
  const [filtro, setFiltro] = useState('todos');
  const [nuevo, setNuevo] = useState({
    nombre: '',
    categoria: 'General',
    precio: '',
    stock: '',
    stock_minimo: '5',
  });
  const [entradaProd, setEntradaProd] = useState(null);
  const [cantEntrada, setCantEntrada] = useState('');
  const [motivoEntrada, setMotivoEntrada] = useState('Reposición de proveedor');
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const productosFiltrados = productos.filter((p) => {
    if (filtro === 'disponible') return p.stock > p.stock_minimo;
    if (filtro === 'bajo') return p.stock > 0 && p.stock <= p.stock_minimo;
    if (filtro === 'agotado') return p.stock === 0;
    return true;
  });

  const handleCrear = async (e) => {
    e.preventDefault();
    if (!nuevo.nombre.trim() || !nuevo.precio || guardando) return;
    setGuardando(true);
    await onCrearProducto({
      nombre: nuevo.nombre.trim(),
      categoria: nuevo.categoria.trim() || 'General',
      precio: parseFloat(nuevo.precio),
      stockInicial: parseInt(nuevo.stock || '0', 10),
      stock_minimo: parseInt(nuevo.stock_minimo || '5', 10),
    });
    setNuevo({ nombre: '', categoria: 'General', precio: '', stock: '', stock_minimo: '5' });
    setGuardando(false);
  };

  const handleGuardarEntrada = async (e) => {
    e.preventDefault();
    const cantidad = parseInt(cantEntrada, 10);
    if (!entradaProd || isNaN(cantidad) || cantidad <= 0 || guardando) return;
    setGuardando(true);
    await onRegistrarEntrada(entradaProd.id, cantidad, motivoEntrada.trim() || 'Entrada de almacén');
    setEntradaProd(null);
    setCantEntrada('');
    setMotivoEntrada('Reposición de proveedor');
    setGuardando(false);
  };

  const handleGuardarEdicion = async () => {
    if (!editando || guardando) return;
    setGuardando(true);
    await onActualizarProducto(editando.id, {
      nombre: editando.nombre.trim(),
      categoria: editando.categoria.trim() || 'General',
      precio: parseFloat(editando.precio),
      stock_minimo: parseInt(editando.stock_minimo || '5', 10),
    });
    setEditando(null);
    setGuardando(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Control de Inventario</h2>
        <p className="text-sm text-slate-500">
          Añade productos, edita precios, registra entradas y supervisa el almacén
        </p>
      </div>

      {/* Formulario crear producto */}
      <form
        onSubmit={handleCrear}
        className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-800 font-semibold">
          <PackagePlus className="w-5 h-5 text-indigo-600" />
          <h3>Añadir Nuevo Producto</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            placeholder="Nombre del producto"
            value={nuevo.nombre}
            onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
            required
            className="lg:col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="text"
            placeholder="Categoría"
            value={nuevo.categoria}
            onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            placeholder="Precio ($)"
            value={nuevo.precio}
            onChange={(e) => setNuevo({ ...nuevo, precio: e.target.value })}
            required
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="number"
            min="0"
            placeholder="Stock inicial"
            value={nuevo.stock}
            onChange={(e) => setNuevo({ ...nuevo, stock: e.target.value })}
            required
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={guardando}
            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Guardar
          </button>
        </div>
      </form>

      {/* Panel entrada de stock */}
      {entradaProd && (
        <form
          onSubmit={handleGuardarEntrada}
          className="bg-indigo-50 border border-indigo-200 p-4 rounded-xl flex flex-col md:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-indigo-900 mb-1">
              Ingresar mercancía a: {entradaProd.nombre} (actual: {entradaProd.stock})
            </label>
            <input
              type="text"
              placeholder="Motivo (ej. Pedido proveedor)"
              value={motivoEntrada}
              onChange={(e) => setMotivoEntrada(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-lg text-sm"
            />
          </div>
          <div className="w-full md:w-36">
            <label className="block text-xs font-semibold text-indigo-900 mb-1">Cantidad (+)</label>
            <input
              type="number"
              min="1"
              required
              autoFocus
              value={cantEntrada}
              onChange={(e) => setCantEntrada(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-lg text-sm"
            />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <button
              type="submit"
              disabled={guardando}
              className="px-4 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => setEntradaProd(null)}
              className="px-4 py-2 bg-white text-slate-600 text-sm font-medium rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'todos', label: `Todos (${productos.length})` },
          { id: 'disponible', label: 'En Almacén' },
          { id: 'bajo', label: 'Stock Bajo' },
          { id: 'agotado', label: 'Agotados (Sin Stock)' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFiltro(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              filtro === tab.id
                ? 'bg-slate-800 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tabla existencias */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Producto</th>
                <th className="px-5 py-3">Categoría</th>
                <th className="px-5 py-3">Precio</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {productosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-6 text-center text-slate-400">
                    No hay productos en esta vista.
                  </td>
                </tr>
              ) : (
                productosFiltrados.map((prod) => {
                  const enEdicion = editando?.id === prod.id;
                  return (
                    <tr key={prod.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {enEdicion ? (
                          <input
                            type="text"
                            value={editando.nombre}
                            onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                            className="px-2 py-1 border border-indigo-300 rounded w-full text-sm"
                          />
                        ) : (
                          prod.nombre
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-500">
                        {enEdicion ? (
                          <input
                            type="text"
                            value={editando.categoria}
                            onChange={(e) => setEditando({ ...editando, categoria: e.target.value })}
                            className="px-2 py-1 border border-indigo-300 rounded w-28 text-sm"
                          />
                        ) : (
                          prod.categoria
                        )}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {enEdicion ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editando.precio}
                            onChange={(e) => setEditando({ ...editando, precio: e.target.value })}
                            className="px-2 py-1 border border-indigo-300 rounded w-24 text-sm"
                          />
                        ) : (
                          `$${Number(prod.precio).toFixed(2)}`
                        )}
                      </td>
                      <td className="px-5 py-3 font-bold text-slate-900">{prod.stock} uds</td>
                      <td className="px-5 py-3">
                        {prod.stock === 0 ? (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-red-100 text-red-700 rounded-full">
                            Sin stock
                          </span>
                        ) : prod.stock <= prod.stock_minimo ? (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-amber-100 text-amber-700 rounded-full">
                            Stock bajo
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-100 text-emerald-700 rounded-full">
                            Disponible
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {enEdicion ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={handleGuardarEdicion}
                              className="p-1.5 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-200 cursor-pointer"
                              title="Guardar cambios"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditando(null)}
                              className="p-1.5 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => setEntradaProd(prod)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-lg hover:bg-indigo-100 cursor-pointer"
                            >
                              <ArrowDownToLine className="w-3.5 h-3.5" />
                              + Entrada
                            </button>
                            <button
                              onClick={() => setEditando({ ...prod })}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Editar producto"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`¿Eliminar "${prod.nombre}" del catálogo?`)) {
                                  onDesactivarProducto(prod.id);
                                }
                              }}
                              className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                              title="Quitar producto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historial de movimientos */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-800">
            Últimos Movimientos (Entradas y Salidas)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Fecha</th>
                <th className="px-5 py-3">Tipo</th>
                <th className="px-5 py-3">Producto</th>
                <th className="px-5 py-3">Cantidad</th>
                <th className="px-5 py-3">Responsable</th>
                <th className="px-5 py-3">Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {movimientos.map((mov) => (
                <tr key={mov.id}>
                  <td className="px-5 py-2.5 text-slate-500 text-xs whitespace-nowrap">
                    {new Date(mov.fecha).toLocaleString('es-VE', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-5 py-2.5">
                    {mov.tipo === 'entrada' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                        <ArrowDownToLine className="w-3 h-3" /> Entrada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md">
                        <ArrowUpFromLine className="w-3 h-3" /> Salida
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-2.5 font-medium text-slate-800">
                    {mov.productos?.nombre || 'Producto'}
                  </td>
                  <td className="px-5 py-2.5 font-bold">
                    {mov.tipo === 'entrada' ? `+${mov.cantidad}` : `-${mov.cantidad}`}
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">{mov.perfiles?.nombre || 'Usuario'}</td>
                  <td className="px-5 py-2.5 text-slate-500">{mov.motivo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}