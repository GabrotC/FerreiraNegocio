import { useState, useRef } from 'react';
import {
  Upload, FileSpreadsheet, FileText, X, CheckCircle2, AlertCircle,
  Sparkles, Image as ImageIcon, Trash2, SlidersHorizontal, Check, Loader2,
} from 'lucide-react';
import {
  CAMPOS_PRODUCTO,
  analizarCatalogoExcel,
  analizarCatalogoPdf,
  construirProductosDesdeFilas,
} from '../lib/catalogoImporter';

export default function ImportadorCatalogo({
  abierto,
  onCerrar,
  categorias = [],
  unidades = [],
  onImportarLote,
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const [analizando, setAnalizando] = useState('');
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState(null);
  const [mapeo, setMapeo] = useState({});
  const [mostrarMapeo, setMostrarMapeo] = useState(false);
  const [items, setItems] = useState([]);
  const [categoriaMasiva, setCategoriaMasiva] = useState('');
  const [marcaMasiva, setMarcaMasiva] = useState('');
  const [importando, setImportando] = useState(false);
  const [progresoSubida, setProgresoSubida] = useState({ actual: 0, total: 0, texto: '' });

  const inputFileRef = useRef(null);

  if (!abierto) return null;

  const categoriasLista =
    categorias.length > 0
      ? categorias
      : [
          'Partes de Carros',
          'Partes de Motos',
          'Partes Mecánicas',
          'Partes Eléctricas',
          'Productos Químicos',
        ];

  const unidadesLista =
    unidades.length > 0
      ? unidades
      : ['Unidad', 'Pieza', 'Juego / Kit', 'Par', 'Caja', 'ml', 'L', 'Galón', 'kg', 'Metro'];

  const reiniciar = () => {
    setResultado(null);
    setMapeo({});
    setItems([]);
    setError('');
    setAnalizando('');
    setMostrarMapeo(false);
    setCategoriaMasiva('');
    setMarcaMasiva('');
    setProgresoSubida({ actual: 0, total: 0, texto: '' });
    if (inputFileRef.current) inputFileRef.current.value = '';
  };

  const procesarArchivo = async (file) => {
    if (!file) return;
    setError('');
    setResultado(null);
    setItems([]);

    const nombre = file.name.toLowerCase();
    const esPdf = file.type === 'application/pdf' || nombre.endsWith('.pdf');
    const esExcel =
      nombre.endsWith('.xlsx') || nombre.endsWith('.xls') || nombre.endsWith('.csv');

    if (!esPdf && !esExcel) {
      setError('Formato no soportado. Sube un catálogo en Excel (.xlsx, .xls, .csv) o PDF.');
      return;
    }

    setAnalizando(esPdf ? 'Abriendo catálogo PDF...' : 'Analizando archivo Excel...');
    try {
      const res = esPdf
        ? await analizarCatalogoPdf(file, categoriasLista, (msg) => setAnalizando(msg))
        : await analizarCatalogoExcel(file, categoriasLista, (msg) => setAnalizando(msg));

      setResultado(res);
      setMapeo(res.mapeoInicial || {});
      setItems(res.productos || []);
      if (res.tipoArchivo === 'excel') {
        setMostrarMapeo(res.productos.length === 0);
      }
      if ((res.productos || []).length === 0) {
        setError(
          esPdf
            ? 'No se detectaron líneas con código o precio en el PDF. Verifica que no sea un archivo protegido.'
            : 'No se detectó la columna de nombres automáticamente. Ajusta el mapeo de columnas arriba.'
        );
      }
    } catch (err) {
      setError(`Error leyendo el catálogo: ${err.message}`);
    } finally {
      setAnalizando('');
    }
  };

  const handleCambiarMapeo = (campoKey, nuevaColIdx) => {
    const nuevoMapeo = { ...mapeo, [campoKey]: Number(nuevaColIdx) };
    setMapeo(nuevoMapeo);
    if (resultado?.filasCrudas) {
      const reconstruidos = construirProductosDesdeFilas(
        resultado.filasCrudas,
        nuevoMapeo,
        categoriasLista
      );
      setItems(reconstruidos);
      setError('');
    }
  };

  const actualizarItem = (tempId, campo, valor) => {
    setItems((prev) =>
      prev.map((it) => (it._tempId === tempId ? { ...it, [campo]: valor } : it))
    );
  };

  const cambiarFotoItem = (tempId, file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen supera 5 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    setItems((prev) =>
      prev.map((it) =>
        it._tempId === tempId ? { ...it, fotoFile: file, fotoPreview: url } : it
      )
    );
  };

  const eliminarItem = (tempId) => {
    setItems((prev) => prev.filter((it) => it._tempId !== tempId));
  };

  const aplicarCategoriaATodos = () => {
    if (!categoriaMasiva) return;
    setItems((prev) =>
      prev.map((it) => (it.seleccionado ? { ...it, categoria: categoriaMasiva } : it))
    );
  };

  const aplicarMarcaATodos = () => {
    if (!marcaMasiva.trim()) return;
    setItems((prev) =>
      prev.map((it) => (it.seleccionado ? { ...it, marca: marcaMasiva.trim() } : it))
    );
  };

  const toggleTodos = (marcar) => {
    setItems((prev) => prev.map((it) => ({ ...it, seleccionado: marcar })));
  };

  const seleccionados = items.filter((it) => it.seleccionado && it.nombre?.trim());
  const fotosEnSeleccion = seleccionados.filter((it) => it.fotoFile || it.foto_url).length;

  const handleConfirmarImportacion = async () => {
    if (seleccionados.length === 0 || importando) return;
    setImportando(true);
    setError('');
    setProgresoSubida({
      actual: 0,
      total: seleccionados.length,
      texto: 'Preparando importación...',
    });

    const res = await onImportarLote(seleccionados, (actual, total, texto) => {
      setProgresoSubida({ actual, total, texto });
    });

    setImportando(false);
    if (res?.ok) {
      reiniciar();
      onCerrar(res.mensaje || `Se importaron ${seleccionados.length} productos correctamente.`);
    } else {
      setError(res?.error || 'Ocurrió un error al guardar los productos.');
    }
  };

  const pct =
    progresoSubida.total > 0
      ? Math.round((progresoSubida.actual / progresoSubida.total) * 100)
      : 0;

  return (
    <div
      onClick={() => !importando && onCerrar()}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600/10 via-amber-500/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                Importador Inteligente de Catálogos (Excel y PDF con Fotos)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Detecta automáticamente columnas, precios, códigos, vehículos y extrae las imágenes
                incrustadas del archivo
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={importando}
            onClick={() => onCerrar()}
            className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Zona de carga inicial */}
          {!resultado && !analizando && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrando(true);
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastrando(false);
                const file = e.dataTransfer.files?.[0];
                if (file) procesarArchivo(file);
              }}
              className={`border-2 border-dashed rounded-2xl p-10 text-center transition ${
                arrastrando
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-center gap-4 mb-4">
                <div className="p-3.5 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <FileSpreadsheet className="w-8 h-8" />
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                  <FileText className="w-8 h-8" />
                </div>
              </div>

              <h4 className="text-base font-bold text-slate-800 dark:text-white">
                Arrastra tu catálogo en Excel (.xlsx / .csv) o PDF aquí
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto mt-1.5 leading-relaxed">
                Si tu Excel tiene imágenes dentro de las filas o tu PDF trae fotos de repuestos, el
                sistema las extrae y las vincula automáticamente a cada producto.
              </p>

              <label className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm cursor-pointer transition">
                <Upload className="w-4 h-4" />
                Seleccionar Catálogo (Excel / PDF)
                <input
                  ref={inputFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf"
                  onChange={(e) => procesarArchivo(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* Estado analizando */}
          {analizando && (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-10 h-10 text-indigo-600 dark:text-indigo-400 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {analizando}
              </p>
              <p className="text-xs text-slate-500">
                Esto puede tardar unos segundos si el archivo contiene muchas fotografías.
              </p>
            </div>
          )}

          {/* Vista previa de resultados */}
          {resultado && !analizando && (
            <div className="space-y-4">
              {/* Barra de resumen + controles rápidos */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-white">
                    {resultado.nombreArchivo}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold">
                    {items.length} detectados
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold">
                    {resultado.totalImagenesDetectadas} foto(s) extraída(s)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {resultado.tipoArchivo === 'excel' && (
                    <button
                      type="button"
                      onClick={() => setMostrarMapeo(!mostrarMapeo)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                      {mostrarMapeo ? 'Ocultar Mapeo' : 'Ajustar Columnas'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={importando}
                    onClick={reiniciar}
                    className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600 cursor-pointer"
                  >
                    Cambiar archivo
                  </button>
                </div>
              </div>

              {/* Mapeo manual/automático de columnas para Excel */}
              {resultado.tipoArchivo === 'excel' && mostrarMapeo && (
                <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 space-y-3">
                  <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    Verifica dónde va cada columna de tu Excel (puedes reasignar cualquiera):
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {CAMPOS_PRODUCTO.map((campo) => (
                      <div key={campo.key}>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {campo.label}
                        </label>
                        <select
                          value={mapeo[campo.key] ?? -1}
                          onChange={(e) => handleCambiarMapeo(campo.key, e.target.value)}
                          className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs"
                        >
                          <option value={-1}>-- No usar --</option>
                          {resultado.encabezados.map((h, idx) => (
                            <option key={idx} value={idx}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Acciones en lote */}
              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => toggleTodos(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 cursor-pointer"
                  >
                    Marcar todos
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTodos(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 cursor-pointer"
                  >
                    Desmarcar
                  </button>

                  <div className="flex items-center gap-1 ml-auto flex-wrap">
                    <select
                      value={categoriaMasiva}
                      onChange={(e) => setCategoriaMasiva(e.target.value)}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                    >
                      <option value="">Categoría para marcados...</option>
                      {categoriasLista.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={aplicarCategoriaATodos}
                      className="px-2.5 py-1.5 bg-indigo-600 text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Aplicar
                    </button>

                    <input
                      type="text"
                      placeholder="Marca para marcados..."
                      value={marcaMasiva}
                      onChange={(e) => setMarcaMasiva(e.target.value)}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs w-36"
                    />
                    <button
                      type="button"
                      onClick={aplicarMarcaATodos}
                      className="px-2.5 py-1.5 bg-slate-800 dark:bg-amber-500 text-white dark:text-slate-950 rounded-lg font-semibold cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}

              {/* Tabla editable de vista previa */}
              {items.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto max-h-[45vh]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase sticky top-0 z-10">
                        <tr>
                          <th className="px-3 py-2.5 w-8">OK</th>
                          <th className="px-3 py-2.5 w-16">Foto</th>
                          <th className="px-3 py-2.5 min-w-[110px]">Cód / Ref</th>
                          <th className="px-3 py-2.5 min-w-[190px]">Nombre *</th>
                          <th className="px-3 py-2.5 min-w-[110px]">Marca</th>
                          <th className="px-3 py-2.5 min-w-[140px]">Categoría</th>
                          <th className="px-3 py-2.5 min-w-[100px]">Medida</th>
                          <th className="px-3 py-2.5 w-24">Precio $</th>
                          <th className="px-3 py-2.5 w-20">Stock</th>
                          <th className="px-3 py-2.5 min-w-[160px]">Vehículos</th>
                          <th className="px-2 py-2.5 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {items.map((it) => (
                          <tr
                            key={it._tempId}
                            className={
                              it.seleccionado
                                ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                : 'opacity-45 bg-slate-50/50 dark:bg-slate-950/40'
                            }
                          >
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                checked={it.seleccionado}
                                onChange={(e) =>
                                  actualizarItem(it._tempId, 'seleccionado', e.target.checked)
                                }
                                className="accent-indigo-600 cursor-pointer"
                              />
                            </td>

                            <td className="px-3 py-2">
                              <label
                                className="block relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer group"
                                title="Clic para cambiar o subir foto"
                              >
                                {it.fotoPreview ? (
                                  <img
                                    src={it.fotoPreview}
                                    alt={it.nombre}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                                    <ImageIcon className="w-4 h-4" />
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] text-white font-bold transition">
                                  Foto
                                </div>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => cambiarFotoItem(it._tempId, e.target.files?.[0])}
                                  className="hidden"
                                />
                              </label>
                            </td>

                            <td className="px-2 py-2 space-y-1">
                              <input
                                type="text"
                                placeholder="Código"
                                value={it.codigo_interno}
                                onChange={(e) =>
                                  actualizarItem(
                                    it._tempId,
                                    'codigo_interno',
                                    e.target.value.toUpperCase()
                                  )
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]"
                              />
                              <input
                                type="text"
                                placeholder="Referencia"
                                value={it.referencia}
                                onChange={(e) =>
                                  actualizarItem(
                                    it._tempId,
                                    'referencia',
                                    e.target.value.toUpperCase()
                                  )
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]"
                              />
                            </td>

                            <td className="px-2 py-2 space-y-1">
                              <input
                                type="text"
                                value={it.nombre}
                                onChange={(e) => actualizarItem(it._tempId, 'nombre', e.target.value)}
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                              />
                              <input
                                type="text"
                                placeholder="Especificaciones..."
                                value={it.descripcion}
                                onChange={(e) =>
                                  actualizarItem(it._tempId, 'descripcion', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] text-slate-500"
                              />
                            </td>

                            <td className="px-2 py-2">
                              <input
                                type="text"
                                placeholder="Marca"
                                value={it.marca}
                                onChange={(e) => actualizarItem(it._tempId, 'marca', e.target.value)}
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                              />
                            </td>

                            <td className="px-2 py-2">
                              <select
                                value={it.categoria}
                                onChange={(e) =>
                                  actualizarItem(it._tempId, 'categoria', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                              >
                                {categoriasLista.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                                {!categoriasLista.includes(it.categoria) && it.categoria && (
                                  <option value={it.categoria}>{it.categoria}</option>
                                )}
                              </select>
                            </td>

                            <td className="px-2 py-2">
                              <select
                                value={it.unidad_medida}
                                onChange={(e) =>
                                  actualizarItem(it._tempId, 'unidad_medida', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                              >
                                {unidadesLista.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                                {!unidadesLista.includes(it.unidad_medida) && it.unidad_medida && (
                                  <option value={it.unidad_medida}>{it.unidad_medida}</option>
                                )}
                              </select>
                            </td>

                            <td className="px-2 py-2">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={it.precio}
                                onChange={(e) =>
                                  actualizarItem(it._tempId, 'precio', parseFloat(e.target.value) || 0)
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                              />
                            </td>

                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min="0"
                                value={it.stock}
                                onChange={(e) =>
                                  actualizarItem(
                                    it._tempId,
                                    'stock',
                                    parseInt(e.target.value, 10) || 0
                                  )
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                              />
                            </td>

                            <td className="px-2 py-2">
                              <input
                                type="text"
                                placeholder="Vehículos compatibles"
                                value={it.vehiculos_compatibles}
                                onChange={(e) =>
                                  actualizarItem(
                                    it._tempId,
                                    'vehiculos_compatibles',
                                    e.target.value
                                  )
                                }
                                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                              />
                            </td>

                            <td className="px-2 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => eliminarItem(it._tempId)}
                                className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer"
                                title="Quitar fila"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Barra de progreso de subida */}
              {importando && (
                <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    <span>{progresoSubida.texto || 'Subiendo productos y fotos...'}</span>
                    <span>
                      {progresoSubida.actual}/{progresoSubida.total} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full bg-indigo-200 dark:bg-indigo-900 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-2 transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pie del Modal */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {seleccionados.length > 0 ? (
              <span>
                Listos para importar: <strong className="text-slate-800 dark:text-white">{seleccionados.length}</strong>{' '}
                producto(s) · <strong className="text-emerald-600 dark:text-emerald-400">{fotosEnSeleccion}</strong> con foto
              </span>
            ) : (
              <span>Soporta archivos Excel (.xlsx/.csv) con imágenes y catálogos PDF</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importando}
              onClick={() => onCerrar()}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={seleccionados.length === 0 || importando}
              onClick={handleConfirmarImportacion}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 rounded-xl shadow-sm cursor-pointer"
            >
              {importando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Subiendo...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Importar {seleccionados.length} Producto(s)
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}