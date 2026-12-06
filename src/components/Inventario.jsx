import { useState } from 'react';
import {
  Plus, ArrowDownToLine, ArrowUpFromLine, PackagePlus, Pencil, Trash2, Check, X, Search, AlertCircle, CheckCircle2,
} from 'lucide-react';

export default function Inventario({
  esAdmin,
  productos,
  movimientos,
  onCrearProducto,
  onActualizarProducto,
  onDesactivarProducto,
  onRegistrarEntrada,
}) {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [nuevo, setNuevo] = useState({
    nombre: '',
    categoria: 'General',
    descripcion: '',
    precio: '',
    stock: '',
    stock_minimo: '5',
  });
  const [entradaProd, setEntradaProd] = useState(null);
  const [cantEntrada, setCantEntrada] = useState('');
  const [motivoEntrada, setMotivoEntrada] = useState('Reposición de proveedor');
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const texto = busqueda.trim().toLowerCase();

  const productosFiltrados = productos.filter((p) => {
    const coincideTexto =
      !texto ||
      p.nombre.toLowerCase().includes(texto) ||
      (p.categoria || '').toLowerCase().includes(texto) ||
      (p.descripcion || '').toLowerCase().includes(texto);

    if (!coincideTexto) return false;
    if (filtro === 'disponible') return p.stock > p.stock_minimo;
    if (filtro === 'bajo') return p.stock > 0 && p.stock <= p.stock_minimo;
    if (filtro === 'agotado') return p.stock === 0;
    return true;
  });

  const handleCrear = async (e) => {
    e.preventDefault();
    if (!nuevo.nombre.trim() || !nuevo.precio || guardando) return;
    setGuardando(true);
    const res = await onCrearProducto({
      nombre: nuevo.nombre.trim(),
      categoria: nuevo.categoria.trim() || 'General',
      descripcion: nuevo.descripcion.trim(),
      precio: parseFloat(nuevo.precio),
      stockInicial: parseInt(nuevo.stock || '0', 10),
      stock_minimo: parseInt(nuevo.stock_minimo || '5', 10),
    });
    if (res?.ok) {
      mostrarAviso('ok', `Producto "${nuevo.nombre.trim()}" agregado al inventario.`);
      setNuevo({
        nombre: '',
        categoria: 'General',
        descripcion: '',
        precio: '',
        stock: '',
        stock_minimo: '5',
      });
    } else {
      mostrarAviso('error', res?.error || 'Error al guardar el producto');
    }
    setGuardando(false);
  };

  const handleGuardarEntrada = async (e) => {
    e.preventDefault();
    const cantidad = parseInt(cantEntrada, 10);
    if (!entradaProd || isNaN(cantidad) || cantidad <= 0 || guardando) return;
    setGuardando(true);
    const res = await onRegistrarEntrada(
      entradaProd.id,
      cantidad,
      motivoEntrada.trim() || 'Entrada de almacén'
    );
    if (res?.ok) {
      mostrarAviso('ok', `Se ingresaron +${cantidad} uds a "${entradaProd.nombre}".`);
      setEntradaProd(null);
      setCantEntrada('');
      setMotivoEntrada('Reposición de proveedor');
    } else {
      mostrarAviso('error', res?.error || 'Error al ingresar stock');
    }
    setGuardando(false);
  };

  const handleGuardarEdicion = async () => {
    if (!editando || guardando) return;
    setGuardando(true);
    const res = await onActualizarProducto(editando.id, {
      nombre: editando.nombre.trim(),
      categoria: editando.categoria.trim() || 'General',
      descripcion: (editando.descripcion || '').trim(),
      precio: parseFloat(editando.precio),
      stock_minimo: parseInt(editando.stock_minimo || '5', 10),
    });
    if (res?.ok) {
      mostrarAviso('ok', 'Producto actualizado.');
      setEditando(null);
    } else {
      mostrarAviso('error', res?.error || 'Error al actualizar');
    }
    setGuardando(false);
  };

  const totalDisponibles = productos.filter((p) => p.stock > p.stock_minimo).length;
  const totalBajos = productos.filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;
  const totalAgotados = productos.filter((p) => p.stock === 0).length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">
          {esAdmin ? 'Control de Inventario' : 'Consulta de Inventario'}
        </h2>
        <p className="text-sm text-slate-500">
          {esAdmin
            ? 'Añade productos con sus características, edita precios y registra entradas al almacén'
            : 'Busca productos por nombre, categoría o características para comprobar disponibilidad en tiempo real'}
        </p>
      </div>

      {aviso.texto && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {aviso.tipo === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          {aviso.texto}
        </div>
      )}

      {esAdmin && (
        <form
          onSubmit={handleCrear}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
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
            <input
              type="number"
              min="0"
              placeholder="Stock mínimo"
              title="Alerta de stock bajo"
              value={nuevo.stock_minimo}
              onChange={(e) => setNuevo({ ...nuevo, stock_minimo: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Descripción / Características (ej: 650W, color azul, marca, medida, voltaje...)"
              value={nuevo.descripcion}
              onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })}
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={guardando}
              className="flex items-center justify-center gap-1.5 px-5 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              Agregar al Inventario
            </button>
          </div>
        </form>
      )}

      {esAdmin && entradaProd && (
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
              placeholder="Motivo (ej. Compra a proveedor)"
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

      <div className="flex flex-col lg:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar producto por nombre, categoría o característica..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'todos', label: `Todos (${productos.length})` },
            { id: 'disponible', label: `Disponibles (${totalDisponibles})` },
            { id: 'bajo', label: `Stock Bajo (${totalBajos})` },
            { id: 'agotado', label: `Agotados (${totalAgotados})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFiltro(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                filtro === tab.id
                  ? 'bg-slate-800 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
              <tr>
                <th className="px-5 py-3">Producto y Características</th>
                <th className="px-5 py-3">Categoría</th>
                <th className="px-5 py-3">Precio</th>
                <th className="px-5 py-3">Existencia</th>
                <th className="px-5 py-3">Estado</th>
                {esAdmin && <th className="px-5 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {productosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={esAdmin ? 6 : 5} className="px-5 py-8 text-center text-slate-400">
                    {busqueda
                      ? `No se encontró ningún producto que coincida con "${busqueda}".`
                      : 'No hay productos en esta vista.'}
                  </td>
                </tr>
              ) : (
                productosFiltrados.map((prod) => {
                  const enEdicion = esAdmin && editando?.id === prod.id;
                  return (
                    <tr key={prod.id} className="hover:bg-slate-50 align-top">
                      <td className="px-5 py-3 max-w-md">
                        {enEdicion ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editando.nombre}
                              onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                              className="px-2 py-1 border border-indigo-300 rounded w-full text-sm font-medium"
                              placeholder="Nombre"
                            />
                            <input
                              type="text"
                              value={editando.descripcion || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, descripcion: e.target.value })
                              }
                              className="px-2 py-1 border border-indigo-300 rounded w-full text-xs"
                              placeholder="Descripción / características"
                            />
                          </div>
                        ) : (
                          <div>
                            <p className="font-semibold text-slate-800">{prod.nombre}</p>
                            {prod.descripcion ? (
                              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                {prod.descripcion}
                              </p>
                            ) : (
                              <p className="text-xs text-slate-400 italic mt-0.5">
                                Sin descripción registrada
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-3 text-slate-500">
                        {enEdicion ? (
                          <input
                            type="text"
                            value={editando.categoria}
                            onChange={(e) =>
                              setEditando({ ...editando, categoria: e.target.value })
                            }
                            className="px-2 py-1 border border-indigo-300 rounded w-28 text-sm"
                          />
                        ) : (
                          <span className="inline-block bg-slate-100 text-slate-600 text-xs px-2 py-0.5 rounded-md">
                            {prod.categoria || 'General'}
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">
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

                      <td className="px-5 py-3 font-bold text-slate-900 whitespace-nowrap">
                        {prod.stock} uds
                      </td>

                      <td className="px-5 py-3 whitespace-nowrap">
                        {prod.stock === 0 ? (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-red-100 text-red-700 rounded-full">
                            No disponible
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

                      {esAdmin && (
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
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {esAdmin && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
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
                {movimientos.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-5 py-6 text-center text-slate-400">
                      Aún no hay movimientos registrados.
                    </td>
                  </tr>
                ) : (
                  movimientos.map((mov) => (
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
                      <td className="px-5 py-2.5 text-slate-600">
                        {mov.perfiles?.nombre || 'Usuario'}
                      </td>
                      <td className="px-5 py-2.5 text-slate-500">{mov.motivo}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}