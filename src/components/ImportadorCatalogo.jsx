import { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload, FileSpreadsheet, FileText, X, AlertCircle, Sparkles, Image as ImageIcon,
  Trash2, SlidersHorizontal, Check, Loader2, ChevronLeft, ChevronRight, Search,
  StopCircle, Play, Plus, RefreshCw, PackagePlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  CAMPOS_PRODUCTO,
  inspeccionarPdf,
  analizarCatalogoExcel,
  analizarCatalogoPdf,
  construirProductosDesdeFilas,
  fusionarLotesProductos,
  cruzarConInventario,
} from '../lib/catalogoImporter';

const POR_PAGINA = 40;

async function cargarInventarioLigero() {
  const TAM = 1000;
  let desde = 0;
  let todos = [];
  while (true) {
    const { data, error } = await supabase
      .from('productos')
      .select('id, codigo_interno, referencia, nombre, stock, precio, foto_url')
      .eq('activo', true)
      .order('id', { ascending: true })
      .range(desde, desde + TAM - 1);
    if (error || !data || data.length === 0) break;
    todos = todos.concat(data);
    if (data.length < TAM) break;
    desde += TAM;
    if (desde >= 25000) break;
  }
  return todos;
}

export default function ImportadorCatalogo({
  abierto,
  onCerrar,
  categorias = [],
  unidades = [],
  productosExistentes = [],
  onImportarLote,
}) {
  const [inventarioActual, setInventarioActual] = useState([]);
  const [arrastrando, setArrastrando] = useState(false);

  // Cola de PDFs grandes pendientes para elegir rango de páginas
  const [pdfPendiente, setPdfPendiente] = useState(null);
  const [colaArchivosRestantes, setColaArchivosRestantes] = useState([]);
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
  const [archivosCargados, setArchivosCargados] = useState([]);
  const [mapeo, setMapeo] = useState({});
  const [mostrarMapeo, setMostrarMapeo] = useState(false);
  const [items, setItems] = useState([]);

  // Reglas de sincronización contra el inventario actual
  const [actualizarExistentes, setActualizarExistentes] = useState(true);
  const [reemplazarStock, setReemplazarStock] = useState(true);
  const [actualizarPrecio, setActualizarPrecio] = useState(true);
  const [actualizarFoto, setActualizarFoto] = useState(true);

  const [filtroPreview, setFiltroPreview] = useState('todos');
  const [busquedaPreview, setBusquedaPreview] = useState('');
  const [paginaTabla, setPaginaTabla] = useState(1);

  const [categoriaMasiva, setCategoriaMasiva] = useState('');
  const [marcaMasiva, setMarcaMasiva] = useState('');
  const [stockMasivo, setStockMasivo] = useState('');

  const [importando, setImportando] = useState(false);
  const [progresoSubida, setProgresoSubida] = useState({ actual: 0, total: 0, texto: '' });

  const inputFileRef = useRef(null);
  const inputAgregarRef = useRef(null);
  const cancelAnalisisRef = useRef(false);

  // Cargar inventario real al abrir el modal para detectar coincidencias y stock actual
  useEffect(() => {
    if (!abierto) return;
    if (Array.isArray(productosExistentes) && productosExistentes.length > 0) {
      setInventarioActual(productosExistentes);
      return;
    }
    let activo = true;
    cargarInventarioLigero().then((lista) => {
      if (activo) setInventarioActual(lista);
    });
    return () => {
      activo = false;
    };
  }, [abierto, productosExistentes]);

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

  // Cruzar en vivo con inventario actual cada vez que cambian los items o el inventario
  const itemsConEstado = useMemo(
    () => cruzarConInventario(items, inventarioActual),
    [items, inventarioActual]
  );

  const contadores = useMemo(() => {
    let nuevos = 0;
    let existentes = 0;
    let conFoto = 0;
    let conStock = 0;
    itemsConEstado.forEach((it) => {
      if (it._productoExistenteId) existentes += 1;
      else nuevos += 1;
      if (it.fotoPreview) conFoto += 1;
      if (it.stockDetectado || it.stockModificado || Number(it.stock || 0) > 0) conStock += 1;
    });
    return {
      total: itemsConEstado.length,
      nuevos,
      existentes,
      conFoto,
      sinFoto: itemsConEstado.length - conFoto,
      conStock,
    };
  }, [itemsConEstado]);

  const itemsFiltrados = useMemo(() => {
    const q = busquedaPreview.trim().toLowerCase();
    return itemsConEstado.filter((it) => {
      if (filtroPreview === 'nuevos' && it._productoExistenteId) return false;
      if (filtroPreview === 'actualizar' && !it._productoExistenteId) return false;
      if (filtroPreview === 'con_foto' && !it.fotoPreview) return false;
      if (filtroPreview === 'sin_foto' && it.fotoPreview) return false;
      if (
        filtroPreview === 'con_stock' &&
        !(it.stockDetectado || it.stockModificado || Number(it.stock || 0) > 0)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(it.nombre || '').toLowerCase().includes(q) ||
        String(it.codigo_interno || '').toLowerCase().includes(q) ||
        String(it.referencia || '').toLowerCase().includes(q) ||
        String(it.marca || '').toLowerCase().includes(q) ||
        String(it.categoria || '').toLowerCase().includes(q)
      );
    });
  }, [itemsConEstado, filtroPreview, busquedaPreview]);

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
    setColaArchivosRestantes([]);
    setResultado(null);
    setArchivosCargados([]);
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
    if (inputAgregarRef.current) inputAgregarRef.current.value = '';
  };

  const integrarNuevosProductos = (resArchivo, esAgregar) => {
    const nuevos = resArchivo.productos || [];
    setItems((prev) => {
      const base = esAgregar ? prev : [];
      return fusionarLotesProductos(base, nuevos);
    });

    setArchivosCargados((prev) => {
      const registro = {
        nombre: resArchivo.nombreArchivo,
        detalle: resArchivo.rangoAnalizado
          ? `Págs. ${resArchivo.rangoAnalizado}/${resArchivo.totalPaginasPdf}`
          : resArchivo.tipoArchivo === 'excel'
            ? 'Excel/CSV'
            : 'PDF',
        cantidad: nuevos.length,
      };
      return esAgregar ? [...prev, registro] : [registro];
    });

    setResultado((prev) => {
      if (esAgregar && prev) {
        return {
          ...prev,
          tipoArchivo: resArchivo.tipoArchivo === 'excel' && prev.tipoArchivo === 'excel' ? 'excel' : 'multi',
          nombreArchivo: `${prev.nombreArchivo} + ${resArchivo.nombreArchivo}`,
        };
      }
      return resArchivo;
    });

    if (!esAgregar && resArchivo.tipoArchivo === 'excel') {
      setMapeo(resArchivo.mapeoInicial || {});
      setMostrarMapeo(nuevos.length === 0);
    }
  };

  const ejecutarAnalisisPdf = async (file, pIni, pFin, esAgregar = false, colaPendiente = []) => {
    cancelAnalisisRef.current = false;
    setError('');
    setPdfPendiente(null);
    setProgresoAnalisis({
      activo: true,
      texto: `[${file.name}] Preparando páginas ${pIni} a ${pFin}...`,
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
      integrarNuevosProductos(res, esAgregar);
      if ((res.productos || []).length === 0) {
        setError(`No se detectaron productos en "${file.name}" (págs. ${pIni}-${pFin}).`);
      }

      // Si quedaron más archivos en la cola (por ejemplo el 2do PDF), procesarlos ahora en modo combinación
      if (colaPendiente.length > 0 && !cancelAnalisisRef.current) {
        setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
        await procesarListaArchivos(colaPendiente, true);
        return;
      }
    } catch (err) {
      setError(`Error leyendo "${file.name}": ${err.message}`);
    } finally {
      setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
    }
  };

  const procesarListaArchivos = async (fileList, esAgregar = false) => {
    const archivos = Array.from(fileList || []).filter(Boolean);
    if (archivos.length === 0) return;

    setError('');
    if (!esAgregar) {
      setResultado(null);
      setArchivosCargados([]);
      setItems([]);
      setPaginaTabla(1);
    }

    let modoCombinar = esAgregar;

    for (let i = 0; i < archivos.length; i++) {
      const file = archivos[i];
      const restantes = archivos.slice(i + 1);
      const nombre = file.name.toLowerCase();
      const esPdf = file.type === 'application/pdf' || nombre.endsWith('.pdf');
      const esExcel =
        nombre.endsWith('.xlsx') || nombre.endsWith('.xls') || nombre.endsWith('.csv');

      if (!esPdf && !esExcel) {
        setError(`"${file.name}" no es soportado. Usa archivos PDF o Excel (.xlsx, .xls, .csv).`);
        continue;
      }

      if (esPdf) {
        setProgresoAnalisis({
          activo: true,
          texto: `Inspeccionando páginas de "${file.name}"...`,
          actual: 0,
          total: 1,
        });
        try {
          const info = await inspeccionarPdf(file);
          setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });

          // Si el PDF es manejable (<= 40 págs) o el usuario subió varios archivos pequeños, analizar directo
          if (info.numPages <= 40) {
            setProgresoAnalisis({
              activo: true,
              texto: `[${file.name}] Analizando ${info.numPages} página(s)...`,
              actual: 0,
              total: info.numPages,
            });
            cancelAnalisisRef.current = false;
            const res = await analizarCatalogoPdf(
              file,
              categoriasLista,
              (prog) => setProgresoAnalisis({ activo: true, ...prog }),
              { paginaInicio: 1, paginaFin: info.numPages, cancelRef: cancelAnalisisRef }
            );
            integrarNuevosProductos(res, modoCombinar);
            modoCombinar = true;
            setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
          } else {
            // PDF grande (> 40 págs): mostrar selector de páginas y guardar los demás PDFs en cola
            setPdfPendiente({ file, numPages: info.numPages, esAgregar: modoCombinar });
            setColaArchivosRestantes(restantes);
            setPaginaInicio('1');
            setPaginaFin(String(info.numPages));
            return;
          }
        } catch (err) {
          setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
          setError(`No se pudo abrir "${file.name}": ${err.message}`);
        }
      } else {
        setProgresoAnalisis({
          activo: true,
          texto: `Analizando Excel "${file.name}"...`,
          actual: 10,
          total: 100,
        });
        try {
          const res = await analizarCatalogoExcel(file, categoriasLista, (prog) =>
            setProgresoAnalisis({ activo: true, ...prog })
          );
          integrarNuevosProductos(res, modoCombinar);
          modoCombinar = true;
          if ((res.productos || []).length === 0) {
            setError(
              `No se detectó la columna de nombres en "${file.name}". Ajusta el mapeo de columnas.`
            );
          }
        } catch (err) {
          setError(`Error leyendo "${file.name}": ${err.message}`);
        } finally {
          setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
        }
      }
    }

    if (inputAgregarRef.current) inputAgregarRef.current.value = '';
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
      prev.map((it) => {
        if (it._tempId !== tempId) return it;
        const extra = campo === 'stock' ? { stockModificado: true, stockDetectado: true } : {};
        return { ...it, [campo]: valor, ...extra };
      })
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
    setItems((prev) =>
      prev.map((it) =>
        it.seleccionado ? { ...it, stock: st, stockDetectado: true, stockModificado: true } : it
      )
    );
  };

  const toggleTodos = (marcar) => {
    const idsVisibles = new Set(itemsFiltrados.map((i) => i._tempId));
    setItems((prev) =>
      prev.map((it) => (idsVisibles.has(it._tempId) ? { ...it, seleccionado: marcar } : it))
    );
  };

  const seleccionados = itemsConEstado.filter(
    (it) => it.seleccionado && String(it.nombre || '').trim()
  );
  const fotosEnSeleccion = seleccionados.filter((it) => it.fotoFile || it.foto_url).length;
  const existentesEnSeleccion = seleccionados.filter((it) => it._productoExistenteId).length;
  const nuevosEnSeleccion = seleccionados.length - existentesEnSeleccion;

  const handleConfirmarImportacion = async () => {
    if (seleccionados.length === 0 || importando) return;
    setImportando(true);
    setError('');
    setProgresoSubida({
      actual: 0,
      total: seleccionados.length,
      texto: 'Preparando sincronización con inventario...',
    });

    // Adjuntar las reglas elegidas a cada item para máxima compatibilidad con Inventario/App
    const loteConReglas = seleccionados.map((it) => ({
      ...it,
      _actualizarExistente: actualizarExistentes,
      _reemplazarStock: reemplazarStock,
      _actualizarPrecio: actualizarPrecio,
      _actualizarFoto: actualizarFoto,
    }));

    const res = await onImportarLote(loteConReglas, (actual, total, texto) => {
      setProgresoSubida({ actual, total, texto });
    });

    setImportando(false);
    if (res?.ok) {
      reiniciar();
      onCerrar(res.mensaje || `Se procesaron ${seleccionados.length} productos correctamente.`);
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

  return createPortal(
    <div
      onClick={() => !importando && !progresoAnalisis.activo && onCerrar()}
      className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600/10 via-amber-500/10 to-transparent shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                Importador Inteligente de Productos (Multi-PDF, Excel, Fotos y Reemplazo de Stock)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sube 1 o 2+ PDFs a la vez · Combina fotos y existencias · Si un producto ya existe en
                inventario, reemplaza su stock sin duplicarlo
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

          {/* ZONA DE SUBIDA MULTI-ARCHIVO */}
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
                if (e.dataTransfer.files?.length > 0) {
                  procesarListaArchivos(e.dataTransfer.files, false);
                }
              }}
              className={`border-2 border-dashed rounded-2xl p-10 text-center transition ${
                arrastrando
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-center gap-4 mb-4">
                <div className="p-3.5 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                  <FileText className="w-8 h-8" />
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <FileSpreadsheet className="w-8 h-8" />
                </div>
              </div>

              <h4 className="text-base font-bold text-slate-800 dark:text-white">
                Arrastra tus 2 PDFs (o Excel / CSV) de productos aquí
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl mx-auto mt-1.5 leading-relaxed">
                Puedes seleccionar <strong>varios PDFs a la vez</strong> (ej: catálogo con fotos +
                listado de existencias) o subir el primero y luego pulsar{' '}
                <strong>+ Agregar otro PDF</strong>. El sistema detecta los productos que ya existen
                en inventario ({inventarioActual.length} activos) y actualiza su stock automáticamente.
              </p>

              <label className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm cursor-pointer transition">
                <Upload className="w-4 h-4" />
                Seleccionar PDF(s) o Excel
                <input
                  ref={inputFileRef}
                  type="file"
                  multiple
                  accept=".xlsx,.xls,.csv,.pdf"
                  onChange={(e) => procesarListaArchivos(e.target.files, false)}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* SELECTOR DE PÁGINAS PARA PDF GRANDE */}
          {pdfPendiente && !progresoAnalisis.activo && (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Catálogo PDF Grande Detectado
                    {colaArchivosRestantes.length > 0 &&
                      ` (+${colaArchivosRestantes.length} archivo(s) en cola)`}
                  </span>
                  <h4 className="text-base font-extrabold text-slate-800 dark:text-white mt-0.5">
                    {pdfPendiente.file.name} — {pdfPendiente.numPages} páginas
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (items.length > 0) setPdfPendiente(null);
                    else reiniciar();
                  }}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  {items.length > 0 ? 'Volver a vista previa' : 'Cambiar archivo'}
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
                      parseInt(paginaFin, 10) || pdfPendiente.numPages,
                      Boolean(pdfPendiente.esAgregar),
                      colaArchivosRestantes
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
                    Atajos rápidos (puedes analizar todas las páginas de una vez o por bloques de 50):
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

          {/* BARRA DE PROGRESO DE LECTURA */}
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
              <button
                type="button"
                onClick={() => {
                  cancelAnalisisRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer"
              >
                <StopCircle className="w-4 h-4" /> Detener y usar lo extraído hasta ahora
              </button>
            </div>
          )}

          {/* VISTA PREVIA COMBINADA + CRUCE CON INVENTARIO */}
          {resultado && !pdfPendiente && !progresoAnalisis.activo && (
            <div className="space-y-3.5">
              {importando && (
                <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-800 space-y-2">
                  <div className="flex justify-between text-xs font-bold text-indigo-800 dark:text-indigo-200">
                    <span>{progresoSubida.texto || 'Sincronizando productos y fotos...'}</span>
                    <span>
                      {progresoSubida.actual}/{progresoSubida.total} ({pctSubida}%)
                    </span>
                  </div>
                  <div className="w-full bg-indigo-200 dark:bg-indigo-900 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-2.5 transition-all duration-200"
                      style={{ width: `${pctSubida}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Resumen de archivos cargados + botón Agregar 2do PDF */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {archivosCargados.map((arch, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {arch.nombre} <span className="text-slate-400">({arch.detalle})</span>
                    </span>
                  ))}
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
                    {contadores.total} total
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                    {contadores.nuevos} nuevo(s)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold">
                    {contadores.existentes} ya en inventario
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold rounded-lg cursor-pointer shadow-xs transition">
                    <Plus className="w-3.5 h-3.5" /> Agregar otro PDF / Excel
                    <input
                      ref={inputAgregarRef}
                      type="file"
                      multiple
                      accept=".xlsx,.xls,.csv,.pdf"
                      disabled={importando}
                      onChange={(e) => procesarListaArchivos(e.target.files, true)}
                      className="hidden"
                    />
                  </label>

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
                    Reiniciar
                  </button>
                </div>
              </div>

              {/* Reglas de actualización de inventario existente */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 text-xs">
                <span className="font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" /> Reglas para productos ya existentes:
                </span>

                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actualizarExistentes}
                    onChange={(e) => setActualizarExistentes(e.target.checked)}
                    className="accent-indigo-600 cursor-pointer"
                  />
                  <span>Actualizar existentes (no duplicar)</span>
                </label>

                <label
                  className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                    !actualizarExistentes ? 'opacity-45' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!actualizarExistentes}
                    checked={reemplazarStock}
                    onChange={(e) => setReemplazarStock(e.target.checked)}
                    className="accent-emerald-600 cursor-pointer"
                  />
                  <span>Reemplazar stock con el del archivo</span>
                </label>

                <label
                  className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                    !actualizarExistentes ? 'opacity-45' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!actualizarExistentes}
                    checked={actualizarPrecio}
                    onChange={(e) => setActualizarPrecio(e.target.checked)}
                    className="accent-indigo-600 cursor-pointer"
                  />
                  <span>Actualizar precio (si &gt; $0)</span>
                </label>

                <label
                  className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                    !actualizarExistentes ? 'opacity-45' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!actualizarExistentes}
                    checked={actualizarFoto}
                    onChange={(e) => setActualizarFoto(e.target.checked)}
                    className="accent-indigo-600 cursor-pointer"
                  />
                  <span>Actualizar foto (si trae imagen)</span>
                </label>
              </div>

              {resultado.tipoArchivo === 'excel' && mostrarMapeo && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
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
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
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
                      { id: 'todos', label: `Todos (${contadores.total})` },
                      { id: 'actualizar', label: `Actualizar (${contadores.existentes})` },
                      { id: 'nuevos', label: `Nuevos (${contadores.nuevos})` },
                      { id: 'con_stock', label: `Con stock (${contadores.conStock})` },
                      { id: 'con_foto', label: `Con foto (${contadores.conFoto})` },
                      { id: 'sin_foto', label: `Sin foto (${contadores.sinFoto})` },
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
                  <div className="overflow-x-auto max-h-[40vh]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase sticky top-0 z-10">
                        <tr>
                          <th className="px-2.5 py-2.5 w-8">OK</th>
                          <th className="px-2.5 py-2.5 w-24">Acción</th>
                          <th className="px-2.5 py-2.5 w-14">Foto</th>
                          <th className="px-2.5 py-2.5 min-w-[115px]">Cód / Ref</th>
                          <th className="px-2.5 py-2.5 min-w-[190px]">Nombre *</th>
                          <th className="px-2.5 py-2.5 min-w-[95px]">Marca</th>
                          <th className="px-2.5 py-2.5 min-w-[130px]">Categoría</th>
                          <th className="px-2.5 py-2.5 w-24">Precio $</th>
                          <th className="px-2.5 py-2.5 min-w-[110px]">Stock</th>
                          <th className="px-2 py-2.5 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {itemsPagina.map((it) => {
                          const esExistente = Boolean(it._productoExistenteId) && actualizarExistentes;
                          const vaAReemplazarStock =
                            esExistente &&
                            reemplazarStock &&
                            (it.stockDetectado || it.stockModificado || Number(it.stock || 0) > 0);

                          return (
                            <tr
                              key={it._tempId}
                              className={
                                it.seleccionado
                                  ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                  : 'opacity-45 bg-slate-50/50 dark:bg-slate-950/40'
                              }
                            >
                              <td className="px-2.5 py-2">
                                <input
                                  type="checkbox"
                                  checked={it.seleccionado}
                                  onChange={(e) =>
                                    actualizarItem(it._tempId, 'seleccionado', e.target.checked)
                                  }
                                  className="accent-indigo-600 cursor-pointer"
                                />
                              </td>

                              <td className="px-2 py-2">
                                {esExistente ? (
                                  <div className="space-y-0.5">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-extrabold text-[10px]">
                                      <RefreshCw className="w-2.5 h-2.5" /> ACTUALIZAR
                                    </span>
                                    <p className="text-[10px] text-slate-400">
                                      por {it._matchPor}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-extrabold text-[10px]">
                                    <PackagePlus className="w-2.5 h-2.5" /> NUEVO
                                  </span>
                                )}
                              </td>

                              <td className="px-2 py-2">
                                <label
                                  className="block relative w-11 h-11 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer group"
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

                              <td className="px-1.5 py-2 space-y-1">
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

                              <td className="px-1.5 py-2 space-y-1">
                                <input
                                  type="text"
                                  value={it.nombre}
                                  onChange={(e) =>
                                    actualizarItem(it._tempId, 'nombre', e.target.value)
                                  }
                                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                                />
                                <input
                                  type="text"
                                  placeholder="Notas / Vehículos..."
                                  value={it.descripcion}
                                  onChange={(e) =>
                                    actualizarItem(it._tempId, 'descripcion', e.target.value)
                                  }
                                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] text-slate-500"
                                />
                              </td>

                              <td className="px-1.5 py-2">
                                <input
                                  type="text"
                                  placeholder="Marca"
                                  value={it.marca}
                                  onChange={(e) =>
                                    actualizarItem(it._tempId, 'marca', e.target.value)
                                  }
                                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                                />
                              </td>

                              <td className="px-1.5 py-2">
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

                              <td className="px-1.5 py-2">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={it.precio}
                                  onChange={(e) =>
                                    actualizarItem(
                                      it._tempId,
                                      'precio',
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                                />
                                {esExistente && it._precioActual !== null && (
                                  <p className="text-[10px] text-slate-400 mt-0.5">
                                    Actual: ${Number(it._precioActual).toFixed(2)}
                                  </p>
                                )}
                              </td>

                              <td className="px-1.5 py-2">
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
                                  className={`w-full px-2 py-1 border rounded font-bold ${
                                    vaAReemplazarStock
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                  }`}
                                />
                                {esExistente && it._stockActual !== null && (
                                  <p className="text-[10px] mt-0.5 font-semibold text-slate-500">
                                    {vaAReemplazarStock ? (
                                      <span className="text-emerald-600 dark:text-emerald-400">
                                        {it._stockActual} → {it.stock}
                                      </span>
                                    ) : (
                                      <span>Conserva: {it._stockActual}</span>
                                    )}
                                  </p>
                                )}
                              </td>

                              <td className="px-1.5 py-2 text-right">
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
                          );
                        })}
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
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {seleccionados.length > 0 ? (
              <span>
                Se procesarán{' '}
                <strong className="text-slate-800 dark:text-white">{seleccionados.length}</strong>{' '}
                producto(s):{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {actualizarExistentes ? nuevosEnSeleccion : seleccionados.length} nuevos
                </strong>
                {actualizarExistentes && existentesEnSeleccion > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <strong className="text-amber-600 dark:text-amber-400">
                      {existentesEnSeleccion} a actualizar
                    </strong>
                  </>
                )}{' '}
                ·{' '}
                <strong className="text-indigo-600 dark:text-indigo-400">
                  {fotosEnSeleccion} con foto
                </strong>
              </span>
            ) : (
              <span>Soporta 2+ archivos PDF y Excel combinados con reemplazo automático de stock</span>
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
                  <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando ({pctSubida}%)...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Aplicar {seleccionados.length} Producto(s)
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}