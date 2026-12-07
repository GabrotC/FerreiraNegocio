import { useState, useMemo, useRef } from 'react';
import {
  Plus, ArrowDownToLine, ArrowUpFromLine, PackagePlus, Pencil, Trash2, Check, X,
  Search, AlertCircle, CheckCircle2, Upload, Image as ImageIcon,
} from 'lucide-react';

export default function Inventario({
  esAdmin,
  productos,
  movimientos,
  onCrearProducto,
  onActualizarProducto,
  onDesactivarProducto,
  onRegistrarEntrada,
  onEliminarMovimiento,
}) {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [filtroMarca, setFiltroMarca] = useState('todas');

  const [nuevo, setNuevo] = useState({
    referencia: '',
    nombre: '',
    marca: '',
    categoria: 'General',
    descripcion: '',
    precio: '',
    stock: '',
    stock_minimo: '5',
  });
  const [archivoFoto, setArchivoFoto] = useState(null);
  const [previewFoto, setPreviewFoto] = useState('');
  const inputFotoRef = useRef(null);

  const [entradaProd, setEntradaProd] = useState(null);
  const [cantEntrada, setCantEntrada] = useState('');
  const [motivoEntrada, setMotivoEntrada] = useState('Reposición de proveedor');

  const [editando, setEditando] = useState(null);
  const [editArchivoFoto, setEditArchivoFoto] = useState(null);
  const [editPreviewFoto, setEditPreviewFoto] = useState('');

  const [fotoAmpliada, setFotoAmpliada] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const marcasDisponibles = useMemo(() => {
    return [
      ...new Set(productos.map((p) => (p.marca || '').trim()).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b));
  }, [productos]);

  const texto = busqueda.trim().toLowerCase();

  const productosFiltrados = productos.filter((p) => {
    const coincideTexto =
      !texto ||
      p.nombre.toLowerCase().includes(texto) ||
      (p.referencia || '').toLowerCase().includes(texto) ||
      (p.marca || '').toLowerCase().includes(texto) ||
      (p.categoria || '').toLowerCase().includes(texto) ||
      (p.descripcion || '').toLowerCase().includes(texto);

    if (!coincideTexto) return false;
    if (filtroMarca !== 'todas' && (p.marca || '').trim() !== filtroMarca) return false;
    if (filtro === 'disponible') return p.stock > p.stock_minimo;
    if (filtro === 'bajo') return p.stock > 0 && p.stock <= p.stock_minimo;
    if (filtro === 'agotado') return p.stock === 0;
    return true;
  });

  const handleSeleccionarFoto = (e, modoEdicion = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      mostrarAviso('error', 'La imagen supera 5 MB. Elige una foto más ligera.');
      return;
    }
    const urlTemporal = URL.createObjectURL(file);
    if (modoEdicion) {
      setEditArchivoFoto(file);
      setEditPreviewFoto(urlTemporal);
    } else {
      setArchivoFoto(file);
      setPreviewFoto(urlTemporal);
    }
  };

  const handleCrear = async (e) => {
    e.preventDefault();
    if (!nuevo.nombre.trim() || !nuevo.precio || guardando) return;
    setGuardando(true);

    const res = await onCrearProducto({
      referencia: nuevo.referencia.trim().toUpperCase(),
      nombre: nuevo.nombre.trim(),
      marca: nuevo.marca.trim(),
      categoria: nuevo.categoria.trim() || 'General',
      descripcion: nuevo.descripcion.trim(),
      precio: parseFloat(nuevo.precio),
      stockInicial: parseInt(nuevo.stock || '0', 10),
      stock_minimo: parseInt(nuevo.stock_minimo || '5', 10),
      archivoFoto,
    });

    if (res?.ok) {
      mostrarAviso('ok', `Producto "${nuevo.nombre.trim()}" agregado al inventario.`);
      setNuevo({
        referencia: '',
        nombre: '',
        marca: '',
        categoria: 'General',
        descripcion: '',
        precio: '',
        stock: '',
        stock_minimo: '5',
      });
      setArchivoFoto(null);
      setPreviewFoto('');
      if (inputFotoRef.current) inputFotoRef.current.value = '';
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

  const iniciarEdicion = (prod) => {
    setEditando({ ...prod });
    setEditArchivoFoto(null);
    setEditPreviewFoto(prod.foto_url || '');
  };

  const cancelarEdicion = () => {
    setEditando(null);
    setEditArchivoFoto(null);
    setEditPreviewFoto('');
  };

  const handleGuardarEdicion = async () => {
    if (!editando || guardando) return;
    setGuardando(true);
    const res = await onActualizarProducto(
      editando.id,
      {
        referencia: (editando.referencia || '').trim().toUpperCase(),
        nombre: editando.nombre.trim(),
        marca: (editando.marca || '').trim(),
        categoria: (editando.categoria || '').trim() || 'General',
        descripcion: (editando.descripcion || '').trim(),
        precio: parseFloat(editando.precio),
        stock_minimo: parseInt(editando.stock_minimo || '5', 10),
        foto_url: editando.foto_url || '',
      },
      editArchivoFoto
    );
    if (res?.ok) {
      mostrarAviso('ok', 'Producto actualizado.');
      cancelarEdicion();
    } else {
      mostrarAviso('error', res?.error || 'Error al actualizar');
    }
    setGuardando(false);
  };

  const handleBorrarMovimiento = async (mov) => {
    if (
      !confirm(
        `¿Eliminar este registro del historial (${mov.tipo} de ${mov.cantidad} uds de "${mov.productos?.nombre || 'Producto'}")?\n\nNota: Esto solo borra la línea del historial y no modifica el stock actual.`
      )
    ) {
      return;
    }
    const res = await onEliminarMovimiento(mov.id);
    if (res?.ok) {
      mostrarAviso('ok', 'Registro de movimiento eliminado.');
    } else {
      mostrarAviso('error', res?.error || 'No se pudo eliminar el movimiento');
    }
  };

  const totalDisponibles = productos.filter((p) => p.stock > p.stock_minimo).length;
  const totalBajos = productos.filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;
  const totalAgotados = productos.filter((p) => p.stock === 0).length;

  const inputBase =
    'px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
          {esAdmin ? 'Control de Inventario' : 'Consulta de Inventario'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {esAdmin
            ? 'Agrega productos con foto, referencia, marca y características; gestiona entradas y stock'
            : 'Busca por nombre, referencia, marca o característica y revisa la foto y disponibilidad en tiempo real'}
        </p>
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

      <datalist id="lista-marcas">
        {marcasDisponibles.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      {esAdmin && (
        <form
          onSubmit={handleCrear}
          className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
            <PackagePlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3>Añadir Nuevo Producto</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              placeholder="Referencia / Código (ej: REF-001)"
              value={nuevo.referencia}
              onChange={(e) => setNuevo({ ...nuevo, referencia: e.target.value })}
              className={inputBase}
            />
            <input
              type="text"
              placeholder="Nombre del producto *"
              value={nuevo.nombre}
              onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
              required
              className={`lg:col-span-2 ${inputBase}`}
            />
            <input
              type="text"
              list="lista-marcas"
              placeholder="Marca (ej: Bosch, Truper)"
              value={nuevo.marca}
              onChange={(e) => setNuevo({ ...nuevo, marca: e.target.value })}
              className={inputBase}
            />
            <input
              type="text"
              placeholder="Categoría"
              value={nuevo.categoria}
              onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })}
              className={inputBase}
            />
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Precio ($) *"
              value={nuevo.precio}
              onChange={(e) => setNuevo({ ...nuevo, precio: e.target.value })}
              required
              className={inputBase}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-center">
            <input
              type="text"
              placeholder="Descripción / Características (medida, color, voltaje, material...)"
              value={nuevo.descripcion}
              onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })}
              className={`lg:col-span-3 ${inputBase}`}
            />
            <input
              type="number"
              min="0"
              placeholder="Stock inicial *"
              value={nuevo.stock}
              onChange={(e) => setNuevo({ ...nuevo, stock: e.target.value })}
              required
              className={inputBase}
            />
            <input
              type="number"
              min="0"
              placeholder="Stock mínimo"
              title="Alerta de stock bajo"
              value={nuevo.stock_minimo}
              onChange={(e) => setNuevo({ ...nuevo, stock_minimo: e.target.value })}
              className={inputBase}
            />

            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{archivoFoto ? 'Cambiar foto' : 'Subir foto'}</span>
                <input
                  ref={inputFotoRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleSeleccionarFoto(e, false)}
                  className="hidden"
                />
              </label>
              {previewFoto && (
                <img
                  src={previewFoto}
                  alt="Vista previa"
                  className="w-9 h-9 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                />
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={guardando}
              className="flex items-center justify-center gap-1.5 px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {guardando ? 'Guardando producto...' : 'Agregar al Inventario'}
            </button>
          </div>
        </form>
      )}

      {esAdmin && entradaProd && (
        <form
          onSubmit={handleGuardarEntrada}
          className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 p-4 rounded-xl flex flex-col md:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-indigo-900 dark:text-indigo-200 mb-1">
              Ingresar mercancía a: {entradaProd.nombre} (actual: {entradaProd.stock})
            </label>
            <input
              type="text"
              placeholder="Motivo (ej. Compra a proveedor)"
              value={motivoEntrada}
              onChange={(e) => setMotivoEntrada(e.target.value)}
              className={`w-full ${inputBase}`}
            />
          </div>
          <div className="w-full md:w-36">
            <label className="block text-xs font-semibold text-indigo-900 dark:text-indigo-200 mb-1">
              Cantidad (+)
            </label>
            <input
              type="number"
              min="1"
              required
              autoFocus
              value={cantEntrada}
              onChange={(e) => setCantEntrada(e.target.value)}
              className={`w-full ${inputBase}`}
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
              className="px-4 py-2 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por nombre, referencia, marca, categoría o característica..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={filtroMarca}
            onChange={(e) => setFiltroMarca(e.target.value)}
            className="px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:w-52"
          >
            <option value="todas">Todas las marcas</option>
            {marcasDisponibles.map((marca) => (
              <option key={marca} value={marca}>
                {marca}
              </option>
            ))}
          </select>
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
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabla de productos */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-4 py-3">Foto</th>
                <th className="px-4 py-3">Producto y Características</th>
                <th className="px-4 py-3">Marca / Cat.</th>
                <th className="px-4 py-3">Precio</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Estado</th>
                {esAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {productosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={esAdmin ? 7 : 6} className="px-5 py-8 text-center text-slate-400">
                    {busqueda || filtroMarca !== 'todas'
                      ? 'No se encontró ningún producto con esos filtros.'
                      : 'No hay productos registrados todavía.'}
                  </td>
                </tr>
              ) : (
                productosFiltrados.map((prod) => {
                  const enEdicion = esAdmin && editando?.id === prod.id;
                  return (
                    <tr
                      key={prod.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        {enEdicion ? (
                          <div className="flex flex-col items-center gap-1.5 w-16">
                            {editPreviewFoto ? (
                              <img
                                src={editPreviewFoto}
                                alt={editando.nombre}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                            )}
                            <label className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
                              Cambiar
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleSeleccionarFoto(e, true)}
                                className="hidden"
                              />
                            </label>
                          </div>
                        ) : prod.foto_url ? (
                          <button
                            type="button"
                            onClick={() => setFotoAmpliada(prod)}
                            className="block group relative cursor-pointer"
                            title="Ver foto en grande"
                          >
                            <img
                              src={prod.foto_url}
                              alt={prod.nombre}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 group-hover:opacity-85 transition"
                            />
                          </button>
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 max-w-md">
                        {enEdicion ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editando.referencia || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, referencia: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs font-mono text-slate-900 dark:text-slate-100"
                              placeholder="Referencia / Código"
                            />
                            <input
                              type="text"
                              value={editando.nombre}
                              onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-sm font-medium text-slate-900 dark:text-slate-100"
                              placeholder="Nombre"
                            />
                            <input
                              type="text"
                              value={editando.descripcion || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, descripcion: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs text-slate-900 dark:text-slate-100"
                              placeholder="Descripción / características"
                            />
                          </div>
                        ) : (
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {prod.referencia && (
                                <span className="font-mono text-[11px] font-semibold bg-slate-800 dark:bg-slate-700 text-white px-1.5 py-0.5 rounded">
                                  {prod.referencia}
                                </span>
                              )}
                              <p className="font-semibold text-slate-800 dark:text-slate-100">
                                {prod.nombre}
                              </p>
                            </div>
                            {prod.descripcion ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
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

                      <td className="px-4 py-3">
                        {enEdicion ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              list="lista-marcas"
                              value={editando.marca || ''}
                              onChange={(e) => setEditando({ ...editando, marca: e.target.value })}
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-28 text-xs text-slate-900 dark:text-slate-100"
                              placeholder="Marca"
                            />
                            <input
                              type="text"
                              value={editando.categoria || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, categoria: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-28 text-xs text-slate-900 dark:text-slate-100"
                              placeholder="Categoría"
                            />
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1 items-start">
                            {prod.marca && (
                              <span className="inline-block bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-xs px-2 py-0.5 rounded-md">
                                {prod.marca}
                              </span>
                            )}
                            <span className="inline-block bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs px-2 py-0.5 rounded-md">
                              {prod.categoria || 'General'}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {enEdicion ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editando.precio}
                            onChange={(e) => setEditando({ ...editando, precio: e.target.value })}
                            className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-20 text-sm text-slate-900 dark:text-slate-100"
                          />
                        ) : (
                          `$${Number(prod.precio).toFixed(2)}`
                        )}
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {prod.stock} uds
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {prod.stock === 0 ? (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 rounded-full">
                            No disponible
                          </span>
                        ) : prod.stock <= prod.stock_minimo ? (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-full">
                            Stock bajo
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full">
                            Disponible
                          </span>
                        )}
                      </td>

                      {esAdmin && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {enEdicion ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={handleGuardarEdicion}
                                disabled={guardando}
                                className="p-1.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-lg hover:bg-emerald-200 cursor-pointer"
                                title="Guardar cambios"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                onClick={cancelarEdicion}
                                className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer"
                                title="Cancelar"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setEntradaProd(prod)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                              >
                                <ArrowDownToLine className="w-3.5 h-3.5" />
                                + Entrada
                              </button>
                              <button
                                onClick={() => iniciarEdicion(prod)}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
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
                                className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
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

      {/* Historial de movimientos con borrado exclusivo Admin */}
      {esAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              Últimos Movimientos (Entradas y Salidas)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
                <tr>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Producto</th>
                  <th className="px-5 py-3">Cantidad</th>
                  <th className="px-5 py-3">Responsable</th>
                  <th className="px-5 py-3">Motivo</th>
                  <th className="px-5 py-3 text-right">Eliminar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {movimientos.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-5 py-6 text-center text-slate-400">
                      Aún no hay movimientos registrados.
                    </td>
                  </tr>
                ) : (
                  movimientos.map((mov) => (
                    <tr key={mov.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-2.5 text-slate-500 dark:text-slate-400 text-xs whitespace-nowrap">
                        {new Date(mov.fecha).toLocaleString('es-VE', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-5 py-2.5">
                        {mov.tipo === 'entrada' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                            <ArrowDownToLine className="w-3 h-3" /> Entrada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-md">
                            <ArrowUpFromLine className="w-3 h-3" /> Salida
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-2.5 font-medium text-slate-800 dark:text-slate-100">
                        {mov.productos?.nombre || 'Producto'}
                      </td>
                      <td className="px-5 py-2.5 font-bold text-slate-900 dark:text-white">
                        {mov.tipo === 'entrada' ? `+${mov.cantidad}` : `-${mov.cantidad}`}
                      </td>
                      <td className="px-5 py-2.5 text-slate-600 dark:text-slate-300">
                        {mov.perfiles?.nombre || 'Usuario'}
                      </td>
                      <td className="px-5 py-2.5 text-slate-500 dark:text-slate-400">
                        {mov.motivo}
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleBorrarMovimiento(mov)}
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                          title="Eliminar registro del historial"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal foto ampliada */}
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