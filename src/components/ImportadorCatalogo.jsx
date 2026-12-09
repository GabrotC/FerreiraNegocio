import { useState, useRef, useMemo } from 'react';
import {
  Upload, FileSpreadsheet, FileText, X, AlertCircle, Sparkles, Image as ImageIcon,
  Trash2, SlidersHorizontal, Check, Loader2, ChevronLeft, ChevronRight, Search,
  StopCircle, Play,
} from 'lucide-react';
import {
  CAMPOS_PRODUCTO,
  inspeccionarPdf,
  analizarCatalogoExcel,
  analizarCatalogoPdf,
  construirProductosDesdeFilas,
} from '../lib/catalogoImporter';

const POR_PAGINA = 40;

export default function ImportadorCatalogo({
  abierto,
  onCerrar,
  categorias = [],
  unidades = [],
  onImportarLote,
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const [pdfPendiente, setPdfPendiente] = useState(null);
  const [paginaInicio, setPaginaInicio] = useState('1');
  const [paginaFin, setPaginaFin] = useState('1');

  const [progresoAnalisis, setProgresoAnalisis] = useState({
    activo: false,
    texto: '',
    actual: 0,
    total: 1,
  });
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState(null);
  const [mapeo, setMapeo] = useState({});
  const [mostrarMapeo, setMostrarMapeo] = useState(false);
  const [items, setItems] = useState([]);

  const [filtroPreview, setFiltroPreview] = useState('todos');
  const [busquedaPreview, setBusquedaPreview] = useState('');
  const [paginaTabla, setPaginaTabla] = useState(1);

  const [categoriaMasiva, setCategoriaMasiva] = useState('');
  const [marcaMasiva, setMarcaMasiva] = useState('');
  const [stockMasivo, setStockMasivo] = useState('');

  const [importando, setImportando] = useState(false);
  const [progresoSubida, setProgresoSubida] = useState({ actual: 0, total: 0, texto: '' });

  const inputFileRef = useRef(null);
  const cancelAnalisisRef = useRef(false);

  const categoriasLista = useMemo(() => {
    const limpias = (categorias || []).filter((c) => !/^ac\.?$/i.test(String(c).trim()));
    return limpias.length > 0
      ? limpias
      : [
          'Accesorios',
          'Partes de Carros',
          'Partes de Motos',
          'Partes Mecánicas',
          'Partes Eléctricas',
          'Productos Químicos',
        ];
  }, [categorias]);

  const unidadesLista = useMemo(
    () =>
      unidades.length > 0
        ? unidades
        : ['Unidad', 'Pieza', 'Juego / Kit', 'Par', 'Caja', 'ml', 'L', 'Galón', 'kg', 'Metro'],
    [unidades]
  );

  const itemsFiltrados = useMemo(() => {
    const q = busquedaPreview.trim().toLowerCase();
    return items.filter((it) => {
      if (filtroPreview === 'con_foto' && !it.fotoPreview) return false;
      if (filtroPreview === 'sin_foto' && it.fotoPreview) return false;
      if (filtroPreview === 'sin_precio' && Number(it.precio || 0) > 0) return false;
      if (!q) return true;
      return (
        String(it.nombre || '').toLowerCase().includes(q) ||
        String(it.codigo_interno || '').toLowerCase().includes(q) ||
        String(it.referencia || '').toLowerCase().includes(q) ||
        String(it.marca || '').toLowerCase().includes(q) ||
        String(it.categoria || '').toLowerCase().includes(q)
      );
    });
  }, [items, filtroPreview, busquedaPreview]);

  const totalPaginasTabla = Math.max(1, Math.ceil(itemsFiltrados.length / POR_PAGINA));
  const paginaSegura = Math.min(paginaTabla, totalPaginasTabla);

  const itemsPagina = useMemo(() => {
    const inicio = (paginaSegura - 1) * POR_PAGINA;
    return itemsFiltrados.slice(inicio, inicio + POR_PAGINA);
  }, [itemsFiltrados, paginaSegura]);

  const bloquesPdf = useMemo(() => {
    if (!pdfPendiente || pdfPendiente.numPages <= 50) return [];
    const bloques = [];
    for (let start = 1; start <= pdfPendiente.numPages; start += 50) {
      const end = Math.min(pdfPendiente.numPages, start + 49);
      bloques.push({ start, end });
    }
    return bloques;
  }, [pdfPendiente]);

  if (!abierto) return null;

  const reiniciar = () => {
    cancelAnalisisRef.current = true;
    items.forEach((it) => {
      if (it.fotoPreview && it.fotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(it.fotoPreview);
      }
    });
    setPdfPendiente(null);
    setResultado(null);
    setMapeo({});
    setItems([]);
    setError('');
    setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
    setMostrarMapeo(false);
    setFiltroPreview('todos');
    setBusquedaPreview('');
    setPaginaTabla(1);
    setCategoriaMasiva('');
    setMarcaMasiva('');
    setStockMasivo('');
    setProgresoSubida({ actual: 0, total: 0, texto: '' });
    if (inputFileRef.current) inputFileRef.current.value = '';
  };

  const ejecutarAnalisisPdf = async (file, pIni, pFin) => {
    cancelAnalisisRef.current = false;
    setError('');
    setResultado(null);
    setItems([]);
    setPaginaTabla(1);
    setProgresoAnalisis({
      activo: true,
      texto: `Preparando análisis de páginas ${pIni} a ${pFin}...`,
      actual: 0,
      total: Math.max(1, pFin - pIni + 1),
    });

    try {
      const res = await analizarCatalogoPdf(
        file,
        categoriasLista,
        (prog) => setProgresoAnalisis({ activo: true, ...prog }),
        { paginaInicio: pIni, paginaFin: pFin, cancelRef: cancelAnalisisRef }
      );
      setResultado(res);
      setItems(res.productos || []);
      if ((res.productos || []).length === 0) {
        setError('No se detectaron productos en ese rango de páginas. Prueba otro rango.');
      }
    } catch (err) {
      setError(`Error leyendo el catálogo PDF: ${err.message}`);
    } finally {
      setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
    }
  };

  const procesarArchivo = async (file) => {
    if (!file) return;
    setError('');
    setResultado(null);
    setPdfPendiente(null);
    setItems([]);
    setPaginaTabla(1);

    const nombre = file.name.toLowerCase();
    const esPdf = file.type === 'application/pdf' || nombre.endsWith('.pdf');
    const esExcel =
      nombre.endsWith('.xlsx') || nombre.endsWith('.xls') || nombre.endsWith('.csv');

    if (!esPdf && !esExcel) {
      setError('Formato no soportado. Sube un catálogo en Excel (.xlsx, .xls, .csv) o PDF.');
      return;
    }

    if (esPdf) {
      setProgresoAnalisis({ activo: true, texto: 'Contando páginas del PDF...', actual: 0, total: 1 });
      try {
        const info = await inspeccionarPdf(file);
        setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
        setPdfPendiente({ file, numPages: info.numPages });
        setPaginaInicio('1');
        setPaginaFin(String(info.numPages));

        if (info.numPages <= 20) {
          await ejecutarAnalisisPdf(file, 1, info.numPages);
        }
      } catch (err) {
        setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
        setError(`No se pudo abrir el PDF: ${err.message}`);
      }
      return;
    }

    setProgresoAnalisis({
      activo: true,
      texto: 'Analizando archivo Excel...',
      actual: 10,
      total: 100,
    });
    try {
      const res = await analizarCatalogoExcel(file, categoriasLista, (prog) =>
        setProgresoAnalisis({ activo: true, ...prog })
      );
      setResultado(res);
      setMapeo(res.mapeoInicial || {});
      setItems(res.productos || []);
      setMostrarMapeo((res.productos || []).length === 0);
      if ((res.productos || []).length === 0) {
        setError(
          'No se detectó la columna de nombres automáticamente. Ajusta el mapeo de columnas arriba.'
        );
      }
    } catch (err) {
      setError(`Error leyendo el catálogo Excel: ${err.message}`);
    } finally {
      setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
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
      setPaginaTabla(1);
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

  const aplicarStockATodos = () => {
    const st = parseInt(stockMasivo, 10);
    if (isNaN(st) || st < 0) return;
    setItems((prev) => prev.map((it) => (it.seleccionado ? { ...it, stock: st } : it)));
  };

  const toggleTodos = (marcar) => {
    const idsVisibles = new Set(itemsFiltrados.map((i) => i._tempId));
    setItems((prev) =>
      prev.map((it) => (idsVisibles.has(it._tempId) ? { ...it, seleccionado: marcar } : it))
    );
  };

  const seleccionados = items.filter((it) => it.seleccionado && String(it.nombre || '').trim());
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

  const pctAnalisis =
    progresoAnalisis.total > 0
      ? Math.min(100, Math.round((progresoAnalisis.actual / progresoAnalisis.total) * 100))
      : 0;

  const pctSubida =
    progresoSubida.total > 0
      ? Math.min(100, Math.round((progresoSubida.actual / progresoSubida.total) * 100))
      : 0;

  return (
    <div
      onClick={() => !importando && !progresoAnalisis.activo && onCerrar()}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600/10 via-amber-500/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                Importador Inteligente de Catálogos (Excel y PDF sin límite de páginas)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Soporta catálogos de 250+ páginas, extrae fotos de tarjetas/tablas y detecta códigos,
                precios y categorías
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={importando}
            onClick={() => {
              cancelAnalisisRef.current = true;
              onCerrar();
            }}
            className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!resultado && !pdfPendiente && !progresoAnalisis.activo && (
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
                Para PDFs grandes (como 251 páginas) podrás elegir si analizar todas las páginas de
                una vez o por bloques de 50 páginas.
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

          {pdfPendiente && !resultado && !progresoAnalisis.activo && (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Catálogo PDF Detectado
                  </span>
                  <h4 className="text-base font-extrabold text-slate-800 dark:text-white mt-0.5">
                    {pdfPendiente.file.name} — {pdfPendiente.numPages} páginas
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={reiniciar}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cambiar archivo
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Desde página
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={pdfPendiente.numPages}
                    value={paginaInicio}
                    onChange={(e) => setPaginaInicio(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Hasta página (máx. {pdfPendiente.numPages})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={pdfPendiente.numPages}
                    value={paginaFin}
                    onChange={(e) => setPaginaFin(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    ejecutarAnalisisPdf(
                      pdfPendiente.file,
                      parseInt(paginaInicio, 10) || 1,
                      parseInt(paginaFin, 10) || pdfPendiente.numPages
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl shadow-sm cursor-pointer"
                >
                  <Play className="w-4 h-4" /> Analizar Páginas
                </button>
              </div>

              {bloquesPdf.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Atajos rápidos (puedes subir todo de una vez o por bloques de 50 páginas para
                    revisar y subir más rápido):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaginaInicio('1');
                        setPaginaFin(String(pdfPendiente.numPages));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      Todas (1 - {pdfPendiente.numPages})
                    </button>
                    {bloquesPdf.map((b) => (
                      <button
                        key={b.start}
                        type="button"
                        onClick={() => {
                          setPaginaInicio(String(b.start));
                          setPaginaFin(String(b.end));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Pág. {b.start} - {b.end}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {progresoAnalisis.activo && (
            <div className="py-12 px-6 text-center space-y-4">
              <Loader2 className="w-10 h-10 text-indigo-600 dark:text-indigo-400 animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {progresoAnalisis.texto}
              </p>
              <div className="max-w-md mx-auto space-y-1.5">
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-600 h-2.5 transition-all duration-200"
                    style={{ width: `${pctAnalisis}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500">{pctAnalisis}% completado</p>
              </div>
              {pdfPendiente && (
                <button
                  type="button"
                  onClick={() => {
                    cancelAnalisisRef.current = true;
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer"
                >
                  <StopCircle className="w-4 h-4" /> Detener y usar lo extraído hasta ahora
                </button>
              )}
            </div>
          )}

          {resultado && !progresoAnalisis.activo && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-white">
                    {resultado.nombreArchivo}
                  </span>
                  {resultado.rangoAnalizado && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold">
                      Págs. {resultado.rangoAnalizado} / {resultado.totalPaginasPdf}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold">
                    {items.length} detectados
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold">
                    {items.filter((i) => i.fotoPreview).length} foto(s)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {pdfPendiente && (
                    <button
                      type="button"
                      disabled={importando}
                      onClick={() => {
                        setResultado(null);
                        setItems([]);
                      }}
                      className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Elegir otro rango de páginas
                    </button>
                  )}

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

              {resultado.tipoArchivo === 'excel' && mostrarMapeo && (
                <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 space-y-3">
                  <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    Verifica dónde va cada columna de tu Excel:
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
                          {(resultado.encabezados || []).map((h, idx) => (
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

              {items.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        placeholder="Filtrar detectados..."
                        value={busquedaPreview}
                        onChange={(e) => {
                          setBusquedaPreview(e.target.value);
                          setPaginaTabla(1);
                        }}
                        className="w-full pl-8 pr-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                      />
                    </div>

                    {[
                      { id: 'todos', label: `Todos (${items.length})` },
                      {
                        id: 'con_foto',
                        label: `Con foto (${items.filter((i) => i.fotoPreview).length})`,
                      },
                      {
                        id: 'sin_foto',
                        label: `Sin foto (${items.filter((i) => !i.fotoPreview).length})`,
                      },
                      {
                        id: 'sin_precio',
                        label: `Sin precio (${items.filter((i) => Number(i.precio || 0) <= 0).length})`,
                      },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setFiltroPreview(f.id);
                          setPaginaTabla(1);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                          filtroPreview === f.id
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleTodos(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      Marcar visibles
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTodos(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      Desmarcar visibles
                    </button>

                    <div className="flex items-center gap-1.5 ml-auto flex-wrap">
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
                        placeholder="Marca..."
                        value={marcaMasiva}
                        onChange={(e) => setMarcaMasiva(e.target.value)}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs w-28"
                      />
                      <button
                        type="button"
                        onClick={aplicarMarcaATodos}
                        className="px-2.5 py-1.5 bg-amber-500 text-slate-950 rounded-lg font-bold cursor-pointer"
                      >
                        Aplicar
                      </button>

                      <input
                        type="number"
                        min="0"
                        placeholder="Stock..."
                        value={stockMasivo}
                        onChange={(e) => setStockMasivo(e.target.value)}
                        className="px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs w-20"
                      />
                      <button
                        type="button"
                        onClick={aplicarStockATodos}
                        className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer"
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {itemsFiltrados.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto max-h-[42vh]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase sticky top-0 z-10">
                        <tr>
                          <th className="px-3 py-2.5 w-8">OK</th>
                          <th className="px-3 py-2.5 w-16">Foto</th>
                          <th className="px-3 py-2.5 min-w-[115px]">Cód / Ref</th>
                          <th className="px-3 py-2.5 min-w-[190px]">Nombre *</th>
                          <th className="px-3 py-2.5 min-w-[100px]">Marca</th>
                          <th className="px-3 py-2.5 min-w-[140px]">Categoría</th>
                          <th className="px-3 py-2.5 min-w-[95px]">Medida</th>
                          <th className="px-3 py-2.5 w-24">Precio $</th>
                          <th className="px-3 py-2.5 w-20">Stock</th>
                          <th className="px-3 py-2.5 min-w-[150px]">Vehículos</th>
                          <th className="px-2 py-2.5 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {itemsPagina.map((it) => (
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
                                placeholder="Notas..."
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
                                placeholder="Vehículos"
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

                  {totalPaginasTabla > 1 && (
                    <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        Mostrando {(paginaSegura - 1) * POR_PAGINA + 1} -{' '}
                        {Math.min(paginaSegura * POR_PAGINA, itemsFiltrados.length)} de{' '}
                        {itemsFiltrados.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={paginaSegura <= 1}
                          onClick={() => setPaginaTabla((p) => Math.max(1, p - 1))}
                          className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="font-bold px-2">
                          {paginaSegura} / {totalPaginasTabla}
                        </span>
                        <button
                          type="button"
                          disabled={paginaSegura >= totalPaginasTabla}
                          onClick={() => setPaginaTabla((p) => Math.min(totalPaginasTabla, p + 1))}
                          className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {importando && (
                <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    <span>{progresoSubida.texto || 'Subiendo productos y fotos...'}</span>
                    <span>
                      {progresoSubida.actual}/{progresoSubida.total} ({pctSubida}%)
                    </span>
                  </div>
                  <div className="w-full bg-indigo-200 dark:bg-indigo-900 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-2 transition-all duration-200"
                      style={{ width: `${pctSubida}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {seleccionados.length > 0 ? (
              <span>
                Listos para importar:{' '}
                <strong className="text-slate-800 dark:text-white">{seleccionados.length}</strong>{' '}
                producto(s) ·{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {fotosEnSeleccion}
                </strong>{' '}
                con foto
              </span>
            ) : (
              <span>Soporta archivos Excel (.xlsx/.csv) con imágenes y catálogos PDF grandes</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importando}
              onClick={() => {
                cancelAnalisisRef.current = true;
                onCerrar();
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={seleccionados.length === 0 || importando || progresoAnalisis.activo}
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