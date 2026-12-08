import { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus, ArrowDownToLine, ArrowUpFromLine, PackagePlus, Pencil, Trash2, Check, X,
  Search, AlertCircle, CheckCircle2, Upload, Image as ImageIcon, FileSpreadsheet,
  Printer, Download, Car, Tag, Eye, MapPin,
} from 'lucide-react';

const CATEGORIAS_FIJAS = [
  'Partes Mecánicas',
  'Partes Eléctricas',
  'Productos Químicos',
  'Partes de Motos',
];

const UNIDADES_MEDIDA = [
  'Unidad',
  'Pieza',
  'Juego / Kit',
  'Par',
  'Caja',
  'ml',
  'L',
  'Galón',
  'g',
  'kg',
  'Metro',
  'Rollo',
  'Envase',
  'Spray',
];

const normalizarClave = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export default function Inventario({
  esAdmin,
  productos,
  movimientos,
  marcas,
  config,
  onCrearProducto,
  onImportarProductosMasivo,
  onActualizarProducto,
  onDesactivarProducto,
  onRegistrarEntrada,
  onEliminarMovimiento,
  onCrearMarca,
  onEliminarMarca,
}) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroStock, setFiltroStock] = useState('todos');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [filtroMarca, setFiltroMarca] = useState('todas');
  const [ordenarPor, setOrdenarPor] = useState('nombre');

  const [mostrarGestorMarcas, setMostrarGestorMarcas] = useState(false);
  const [nuevaMarcaTexto, setNuevaMarcaTexto] = useState('');

  const [nuevo, setNuevo] = useState({
    codigo_interno: '',
    referencia: '',
    nombre: '',
    marca: '',
    categoria: 'Partes Mecánicas',
    unidad_medida: 'Unidad',
    ubicacion: '',
    vehiculos_compatibles: '',
    descripcion: '',
    precio: '',
    stock: '',
    stock_minimo: '5',
  });
  const [archivoFoto, setArchivoFoto] = useState(null);
  const [previewFoto, setPreviewFoto] = useState('');
  const inputFotoRef = useRef(null);
  const inputExcelRef = useRef(null);

  const [entradaProd, setEntradaProd] = useState(null);
  const [cantEntrada, setCantEntrada] = useState('');
  const [motivoEntrada, setMotivoEntrada] = useState('Reposición de proveedor');

  const [editando, setEditando] = useState(null);
  const [editArchivoFoto, setEditArchivoFoto] = useState(null);
  const [editPreviewFoto, setEditPreviewFoto] = useState('');

  const [fichaProd, setFichaProd] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const tasaBcv = Number(config?.tasa_bcv || 1);
  const descBinance = Number(config?.descuento_binance_pct || 0);
  const nombreEmpresa = config?.nombre_empresa || 'La Chispa Speed 7';

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 5000);
  };

  const marcasGuardadas = useMemo(() => {
    const nombres = new Set((marcas || []).map((m) => m.nombre.trim()).filter(Boolean));
    productos.forEach((p) => {
      if (p.marca?.trim()) nombres.add(p.marca.trim());
    });
    return [...nombres].sort((a, b) => a.localeCompare(b));
  }, [marcas, productos]);

  const texto = busqueda.trim().toLowerCase();

  const productosFiltrados = useMemo(() => {
    const lista = productos.filter((p) => {
      const coincideTexto =
        !texto ||
        p.nombre.toLowerCase().includes(texto) ||
        (p.codigo_interno || '').toLowerCase().includes(texto) ||
        (p.referencia || '').toLowerCase().includes(texto) ||
        (p.marca || '').toLowerCase().includes(texto) ||
        (p.categoria || '').toLowerCase().includes(texto) ||
        (p.vehiculos_compatibles || '').toLowerCase().includes(texto) ||
        (p.ubicacion || '').toLowerCase().includes(texto) ||
        (p.descripcion || '').toLowerCase().includes(texto);

      if (!coincideTexto) return false;
      if (filtroCategoria !== 'todas' && (p.categoria || '') !== filtroCategoria) return false;
      if (filtroMarca !== 'todas' && (p.marca || '').trim() !== filtroMarca) return false;
      if (filtroStock === 'disponible') return p.stock > p.stock_minimo;
      if (filtroStock === 'bajo') return p.stock > 0 && p.stock <= p.stock_minimo;
      if (filtroStock === 'agotado') return p.stock === 0;
      return true;
    });

    return [...lista].sort((a, b) => {
      if (ordenarPor === 'codigo') {
        return (a.codigo_interno || '').localeCompare(b.codigo_interno || '');
      }
      if (ordenarPor === 'marca') return (a.marca || '').localeCompare(b.marca || '');
      if (ordenarPor === 'stock_asc') return a.stock - b.stock;
      if (ordenarPor === 'stock_desc') return b.stock - a.stock;
      if (ordenarPor === 'precio_asc') return Number(a.precio) - Number(b.precio);
      if (ordenarPor === 'precio_desc') return Number(b.precio) - Number(a.precio);
      return a.nombre.localeCompare(b.nombre);
    });
  }, [productos, texto, filtroCategoria, filtroMarca, filtroStock, ordenarPor]);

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

  const handleAgregarMarcaRapida = async (e) => {
    e.preventDefault();
    if (!nuevaMarcaTexto.trim()) return;
    const res = await onCrearMarca(nuevaMarcaTexto.trim());
    if (res?.ok) {
      setNuevo((prev) => ({ ...prev, marca: nuevaMarcaTexto.trim() }));
      setNuevaMarcaTexto('');
      mostrarAviso('ok', 'Marca guardada para selección rápida.');
    } else {
      mostrarAviso('error', res?.error || 'Esa marca ya existe o no se pudo guardar');
    }
  };

  const handleCrear = async (e) => {
    e.preventDefault();
    if (!nuevo.nombre.trim() || !nuevo.precio || guardando) return;
    setGuardando(true);

    const res = await onCrearProducto({
      codigo_interno: nuevo.codigo_interno.trim().toUpperCase(),
      referencia: nuevo.referencia.trim().toUpperCase(),
      nombre: nuevo.nombre.trim(),
      marca: nuevo.marca.trim(),
      categoria: nuevo.categoria,
      unidad_medida: nuevo.unidad_medida,
      ubicacion: nuevo.ubicacion.trim(),
      vehiculos_compatibles: nuevo.vehiculos_compatibles.trim(),
      descripcion: nuevo.descripcion.trim(),
      precio: parseFloat(nuevo.precio),
      stockInicial: parseInt(nuevo.stock || '0', 10),
      stock_minimo: parseInt(nuevo.stock_minimo || '5', 10),
      archivoFoto,
    });

    if (res?.ok) {
      mostrarAviso('ok', `Producto "${nuevo.nombre.trim()}" agregado al inventario.`);
      setNuevo({
        codigo_interno: '',
        referencia: '',
        nombre: '',
        marca: nuevo.marca,
        categoria: nuevo.categoria,
        unidad_medida: nuevo.unidad_medida,
        ubicacion: '',
        vehiculos_compatibles: '',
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

  // Descargar plantilla Excel para carga masiva
  const descargarPlantillaExcel = () => {
    const ejemplo = [
      {
        codigo_interno: 'REP-001',
        nombre: 'Bujía Iridium',
        marca: 'NGK',
        referencia: 'BKR6EIX',
        categoria: 'Partes Eléctricas',
        unidad_medida: 'Unidad',
        precio: 12.5,
        stock: 25,
        stock_minimo: 5,
        vehiculos_compatibles: 'Toyota Corolla 2009-2016, Yaris, Aveo',
        ubicacion: 'Pasillo A - Estante 2',
        descripcion: 'Electrodo fino iridio, rosca 14mm',
      },
      {
        codigo_interno: 'QUI-001',
        nombre: 'Aceite Sintético 10W-30',
        marca: 'Motul',
        referencia: 'MOT-10W30-1L',
        categoria: 'Productos Químicos',
        unidad_medida: 'L',
        precio: 14.0,
        stock: 40,
        stock_minimo: 8,
        vehiculos_compatibles: 'Universal gasolina / motos 4T',
        ubicacion: 'Pasillo C - Estante 1',
        descripcion: 'Envase de 1 Litro, norma API SP',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(ejemplo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Productos');
    XLSX.writeFile(wb, 'plantilla_carga_productos_chispa_speed_7.xlsx');
  };

  // Carga masiva desde Excel o CSV
  const handleCargaMasiva = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGuardando(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const hoja = wb.Sheets[wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(hoja, { defval: '' });

      const lote = [];
      for (const fila of filas) {
        const norm = {};
        Object.entries(fila).forEach(([k, v]) => {
          norm[normalizarClave(k)] = v;
        });

        const nombre = String(norm.nombre || norm.producto || norm.articulo || '').trim();
        if (!nombre) continue;

        const catCruda = String(norm.categoria || '').trim();
        const catValida =
          CATEGORIAS_FIJAS.find((c) => normalizarClave(c) === normalizarClave(catCruda)) ||
          catCruda ||
          'Partes Mecánicas';

        lote.push({
          codigo_interno: String(norm.codigo_interno || norm.codigo || '').trim().toUpperCase(),
          nombre,
          marca: String(norm.marca || '').trim(),
          referencia: String(norm.referencia || norm.ref || '').trim().toUpperCase(),
          categoria: catValida,
          unidad_medida: String(norm.unidad_medida || norm.unidad || norm.medida || 'Unidad').trim(),
          precio: Math.max(0, parseFloat(norm.precio || norm.precio_usd || 0) || 0),
          stock: Math.max(0, parseInt(norm.stock || norm.existencia || norm.cantidad || 0, 10) || 0),
          stock_minimo: Math.max(0, parseInt(norm.stock_minimo || 5, 10) || 5),
          vehiculos_compatibles: String(
            norm.vehiculos_compatibles || norm.vehiculos || norm.compatibilidad || ''
          ).trim(),
          ubicacion: String(norm.ubicacion || norm.estante || '').trim(),
          descripcion: String(norm.descripcion || norm.caracteristicas || '').trim(),
        });
      }

      if (lote.length === 0) {
        mostrarAviso('error', 'No se encontraron filas válidas (se requiere al menos la columna "nombre").');
      } else {
        const res = await onImportarProductosMasivo(lote);
        if (res?.ok) {
          mostrarAviso('ok', `Se importaron ${lote.length} productos correctamente.`);
        } else {
          mostrarAviso('error', res?.error || 'Error en la carga masiva');
        }
      }
    } catch (err) {
      mostrarAviso('error', `No se pudo leer el archivo: ${err.message}`);
    } finally {
      setGuardando(false);
      if (inputExcelRef.current) inputExcelRef.current.value = '';
    }
  };

  // Extraer Catálogo en Excel (.xlsx)
  const exportarCatalogoExcel = () => {
    const datos = productosFiltrados.map((p) => {
      const precioUsd = Number(p.precio);
      const precioBinance = descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;
      return {
        'Código Interno': p.codigo_interno || '',
        Referencia: p.referencia || '',
        Producto: p.nombre,
        Marca: p.marca || '',
        Categoría: p.categoria || '',
        'Unidad / Medida': p.unidad_medida || 'Unidad',
        'Vehículos Compatibles': p.vehiculos_compatibles || '',
        Especificaciones: p.descripcion || '',
        Ubicación: p.ubicacion || '',
        Existencia: p.stock,
        'Precio ($)': Number(precioUsd.toFixed(2)),
        'Precio Binance ($)': Number(precioBinance.toFixed(2)),
        'Precio BCV (Bs)': Number((precioUsd * tasaBcv).toFixed(2)),
      };
    });
    const ws = XLSX.utils.json_to_sheet(datos);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Catalogo');
    XLSX.writeFile(wb, `catalogo_la_chispa_speed_7_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Extraer Catálogo Imprimible / PDF con fotos
  const exportarCatalogoPDF = () => {
    const ventana = window.open('', '_blank', 'width=1050,height=780');
    if (!ventana) {
      mostrarAviso('error', 'Tu navegador bloqueó la ventana emergente. Permite ventanas emergentes para imprimir el catálogo.');
      return;
    }

    const tarjetas = productosFiltrados
      .map((p) => {
        const precioUsd = Number(p.precio);
        const precioBinance = descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;
        const precioBs = precioUsd * tasaBcv;
        return `
          <div class="card">
            <div class="img-box">
              ${
                p.foto_url
                  ? `<img src="${p.foto_url}" alt="${p.nombre}" />`
                  : `<div class="no-img">SIN FOTO</div>`
              }
            </div>
            <div class="info">
              <div class="badges">
                ${p.codigo_interno ? `<span class="b-dark">${p.codigo_interno}</span>` : ''}
                ${p.referencia ? `<span class="b-gray">Ref: ${p.referencia}</span>` : ''}
                ${p.marca ? `<span class="b-blue">${p.marca}</span>` : ''}
              </div>
              <h3>${p.nombre}</h3>
              <p class="meta">${p.categoria || ''} · Presentación: <strong>${p.unidad_medida || 'Unidad'}</strong></p>
              ${p.vehiculos_compatibles ? `<p class="compat"><strong>Vehículos:</strong> ${p.vehiculos_compatibles}</p>` : ''}
              ${p.descripcion ? `<p class="desc">${p.descripcion}</p>` : ''}
              <div class="footer">
                <div>
                  <div class="price">$${precioUsd.toFixed(2)}</div>
                  ${descBinance > 0 ? `<div class="sub">Binance: $${precioBinance.toFixed(2)} (-${descBinance}%)</div>` : ''}
                  ${tasaBcv > 1 ? `<div class="sub">BCV: Bs ${precioBs.toFixed(2)}</div>` : ''}
                </div>
                <span class="stock ${p.stock > 0 ? 'ok' : 'out'}">
                  ${p.stock > 0 ? `Disponible (${p.stock})` : 'Agotado'}
                </span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Catálogo — ${nombreEmpresa}</title>
        <style>
          * { box-sizing: border-box; font-family: Arial, sans-serif; }
          body { margin: 0; padding: 24px; color: #0f172a; background: #fff; }
          .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #1e293b; padding-bottom: 12px; margin-bottom: 20px; }
          .header h1 { margin: 0; font-size: 24px; }
          .header p { margin: 3px 0 0; font-size: 12px; color: #475569; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
          .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; display: flex; gap: 12px; page-break-inside: avoid; }
          .img-box { width: 96px; height: 96px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #f8fafc; }
          .img-box img { width: 100%; height: 100%; object-fit: cover; }
          .no-img { font-size: 10px; color: #94a3b8; font-weight: bold; }
          .info { flex: 1; min-width: 0; }
          .badges { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 5px; }
          .badges span { font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px; }
          .b-dark { background: #0f172a; color: #fff; }
          .b-gray { background: #e2e8f0; color: #334155; }
          .b-blue { background: #e0e7ff; color: #3730a3; }
          h3 { margin: 0 0 4px; font-size: 14px; }
          .meta { margin: 0 0 4px; font-size: 11px; color: #475569; }
          .compat { margin: 0 0 4px; font-size: 11px; color: #1e293b; }
          .desc { margin: 0 0 6px; font-size: 11px; color: #64748b; }
          .footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #e2e8f0; padding-top: 6px; margin-top: 6px; }
          .price { font-size: 16px; font-weight: bold; color: #047857; }
          .sub { font-size: 10px; color: #475569; }
          .stock { font-size: 10px; font-weight: bold; padding: 3px 7px; border-radius: 99px; }
          .stock.ok { background: #d1fae5; color: #065f46; }
          .stock.out { background: #fee2e2; color: #991b1b; }
          @media print { body { padding: 10px; } .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>${nombreEmpresa} — Catálogo de Repuestos</h1>
            <p>${[config?.rif_empresa, config?.telefono_empresa, config?.direccion_empresa].filter(Boolean).join(' · ')}</p>
          </div>
          <div style="text-align:right">
            <p><strong>Fecha:</strong> ${new Date().toLocaleDateString('es-VE')}</p>
            <p><strong>Productos:</strong> ${productosFiltrados.length} ${tasaBcv > 1 ? `· BCV: Bs ${tasaBcv}` : ''}</p>
          </div>
        </div>
        <div class="no-print" style="margin-bottom:16px;text-align:right">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:bold;">
            Imprimir / Guardar como PDF
          </button>
        </div>
        <div class="grid">${tarjetas}</div>
      </body>
      </html>
    `);
    ventana.document.close();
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
        codigo_interno: (editando.codigo_interno || '').trim().toUpperCase(),
        referencia: (editando.referencia || '').trim().toUpperCase(),
        nombre: editando.nombre.trim(),
        marca: (editando.marca || '').trim(),
        categoria: editando.categoria || 'Partes Mecánicas',
        unidad_medida: editando.unidad_medida || 'Unidad',
        ubicacion: (editando.ubicacion || '').trim(),
        vehiculos_compatibles: (editando.vehiculos_compatibles || '').trim(),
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
    if (!confirm(`¿Eliminar este registro del historial (${mov.tipo} de ${mov.cantidad})?`)) return;
    const res = await onEliminarMovimiento(mov.id);
    if (res?.ok) mostrarAviso('ok', 'Registro de movimiento eliminado.');
    else mostrarAviso('error', res?.error || 'No se pudo eliminar');
  };

  const totalDisponibles = productos.filter((p) => p.stock > p.stock_minimo).length;
  const totalBajos = productos.filter((p) => p.stock > 0 && p.stock <= p.stock_minimo).length;
  const totalAgotados = productos.filter((p) => p.stock === 0).length;

  const inputBase =
    'px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      {/* Encabezado + Acciones de Catálogo y Carga Masiva */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            {esAdmin ? 'Inventario, Organización y Catálogo' : 'Catálogo e Inventario'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Código interno, marcas guardadas, categorías, unidades, compatibilidad vehicular y fotos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarCatalogoPDF}
            disabled={productosFiltrados.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 disabled:bg-slate-400 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Extraer Catálogo PDF
          </button>

          <button
            type="button"
            onClick={exportarCatalogoExcel}
            disabled={productosFiltrados.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 disabled:bg-slate-400 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Catálogo Excel
          </button>

          {esAdmin && (
            <>
              <button
                type="button"
                onClick={descargarPlantillaExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Plantilla
              </button>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer">
                <Upload className="w-4 h-4" /> Carga Masiva Excel/CSV
                <input
                  ref={inputExcelRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleCargaMasiva}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setMostrarGestorMarcas(!mostrarGestorMarcas)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 dark:bg-slate-800 text-white text-xs font-semibold rounded-xl hover:bg-slate-700 cursor-pointer"
              >
                <Tag className="w-4 h-4 text-amber-400" /> Marcas ({marcasGuardadas.length})
              </button>
            </>
          )}
        </div>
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

      {/* Gestor rápido de marcas guardadas (SOLO ADMIN) */}
      {esAdmin && mostrarGestorMarcas && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-indigo-200 dark:border-indigo-900 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Tag className="w-4 h-4 text-indigo-500" /> Marcas Guardadas (Selección Rápida)
            </h3>
            <button
              type="button"
              onClick={() => setMostrarGestorMarcas(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleAgregarMarcaRapida} className="flex gap-2">
            <input
              type="text"
              placeholder="Nueva marca (ej: NGK, Motul, Bera, Bosch, Gates...)"
              value={nuevaMarcaTexto}
              onChange={(e) => setNuevaMarcaTexto(e.target.value)}
              className={`flex-1 ${inputBase}`}
            />
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 cursor-pointer"
            >
              + Guardar Marca
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {(marcas || []).map((m) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
              >
                {m.nombre}
                <button
                  type="button"
                  onClick={() => onEliminarMarca(m.id)}
                  className="hover:text-red-500 cursor-pointer"
                  title="Eliminar marca"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Formulario crear producto completo (SOLO ADMIN) */}
      {esAdmin && (
        <form
          onSubmit={handleCrear}
          className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
            <PackagePlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3>Registrar Nuevo Repuesto / Producto</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              placeholder="Código Interno (ej: REP-001)"
              value={nuevo.codigo_interno}
              onChange={(e) => setNuevo({ ...nuevo, codigo_interno: e.target.value })}
              className={inputBase}
            />
            <input
              type="text"
              placeholder="Nombre del repuesto *"
              value={nuevo.nombre}
              onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
              required
              className={`lg:col-span-2 ${inputBase}`}
            />
            <input
              type="text"
              placeholder="Referencia (ej: BKR6EIX)"
              value={nuevo.referencia}
              onChange={(e) => setNuevo({ ...nuevo, referencia: e.target.value })}
              className={inputBase}
            />
            <div className="flex gap-1">
              <select
                value={marcasGuardadas.includes(nuevo.marca) ? nuevo.marca : '__otra__'}
                onChange={(e) => {
                  if (e.target.value !== '__otra__') setNuevo({ ...nuevo, marca: e.target.value });
                }}
                className={`w-full ${inputBase}`}
              >
                <option value="">-- Marca rápida --</option>
                {marcasGuardadas.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="__otra__">Escribir nueva...</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="O escribe marca nueva"
              value={nuevo.marca}
              onChange={(e) => setNuevo({ ...nuevo, marca: e.target.value })}
              className={inputBase}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <select
              value={nuevo.categoria}
              onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })}
              className={inputBase}
            >
              {CATEGORIAS_FIJAS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={nuevo.unidad_medida}
              onChange={(e) => setNuevo({ ...nuevo, unidad_medida: e.target.value })}
              className={inputBase}
            >
              {UNIDADES_MEDIDA.map((u) => (
                <option key={u} value={u}>
                  Medida: {u}
                </option>
              ))}
            </select>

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
            <input
              type="number"
              min="0"
              placeholder="Existencia inicial *"
              value={nuevo.stock}
              onChange={(e) => setNuevo({ ...nuevo, stock: e.target.value })}
              required
              className={inputBase}
            />
            <input
              type="number"
              min="0"
              placeholder="Stock mínimo"
              value={nuevo.stock_minimo}
              onChange={(e) => setNuevo({ ...nuevo, stock_minimo: e.target.value })}
              className={inputBase}
            />
            <input
              type="text"
              placeholder="Ubicación (ej: Estante A2)"
              value={nuevo.ubicacion}
              onChange={(e) => setNuevo({ ...nuevo, ubicacion: e.target.value })}
              className={inputBase}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-6 gap-3 items-center">
            <input
              type="text"
              placeholder="Vehículos compatibles (ej: Corolla 09-16, Aveo, Bera SBR 150...)"
              value={nuevo.vehiculos_compatibles}
              onChange={(e) => setNuevo({ ...nuevo, vehiculos_compatibles: e.target.value })}
              className={`lg:col-span-2 ${inputBase}`}
            />
            <input
              type="text"
              placeholder="Especificaciones técnicas (medida exacta, ml/L, voltaje, material, rosca...)"
              value={nuevo.descripcion}
              onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })}
              className={`lg:col-span-2 ${inputBase}`}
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
                  className="w-9 h-9 rounded-lg object-cover border border-slate-300 shrink-0"
                />
              )}
            </div>
            <button
              type="submit"
              disabled={guardando}
              className="flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      {/* Panel entrada de stock (SOLO ADMIN) */}
      {esAdmin && entradaProd && (
        <form
          onSubmit={handleGuardarEntrada}
          className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 p-4 rounded-xl flex flex-col md:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-indigo-900 dark:text-indigo-200 mb-1">
              Ingresar mercancía a: {entradaProd.nombre} (actual: {entradaProd.stock}{' '}
              {entradaProd.unidad_medida})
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
              className="px-4 py-2 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Organización por Categorías */}
      <div className="flex flex-wrap gap-2">
        {['todas', ...CATEGORIAS_FIJAS].map((cat) => {
          const count =
            cat === 'todas'
              ? productos.length
              : productos.filter((p) => p.categoria === cat).length;
          return (
            <button
              key={cat}
              onClick={() => setFiltroCategoria(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                filtroCategoria === cat
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {cat === 'todas' ? 'Todas las Categorías' : cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Buscador + Filtros de Marca, Orden y Stock */}
      <div className="flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por código interno, nombre, referencia, marca, vehículo o estante..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={filtroMarca}
            onChange={(e) => setFiltroMarca(e.target.value)}
            className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 sm:w-44"
          >
            <option value="todas">Todas las marcas</option>
            {marcasGuardadas.map((marca) => (
              <option key={marca} value={marca}>
                {marca}
              </option>
            ))}
          </select>

          <select
            value={ordenarPor}
            onChange={(e) => setOrdenarPor(e.target.value)}
            className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 sm:w-44"
          >
            <option value="nombre">Orden: Nombre A-Z</option>
            <option value="codigo">Orden: Código Interno</option>
            <option value="marca">Orden: Marca</option>
            <option value="stock_asc">Orden: Menor Stock</option>
            <option value="stock_desc">Orden: Mayor Stock</option>
            <option value="precio_asc">Orden: Menor Precio</option>
            <option value="precio_desc">Orden: Mayor Precio</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'todos', label: `Todos (${productos.length})` },
            { id: 'disponible', label: `OK (${totalDisponibles})` },
            { id: 'bajo', label: `Bajos (${totalBajos})` },
            { id: 'agotado', label: `Agotados (${totalAgotados})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFiltroStock(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                filtroStock === tab.id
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
                <th className="px-4 py-3">Código / Producto / Vehículos</th>
                <th className="px-4 py-3">Marca / Cat. / Medida</th>
                <th className="px-4 py-3">Precio</th>
                <th className="px-4 py-3">Existencia</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {productosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-8 text-center text-slate-400">
                    No se encontraron productos con estos filtros.
                  </td>
                </tr>
              ) : (
                productosFiltrados.map((prod) => {
                  const enEdicion = esAdmin && editando?.id === prod.id;
                  const precioUsd = Number(prod.precio);
                  const precioBinance =
                    descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;

                  return (
                    <tr
                      key={prod.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top"
                    >
                      {/* Foto */}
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
                              <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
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
                        ) : (
                          <button
                            type="button"
                            onClick={() => setFichaProd(prod)}
                            className="block cursor-pointer"
                            title="Abrir ficha del producto"
                          >
                            {prod.foto_url ? (
                              <img
                                src={prod.foto_url}
                                alt={prod.nombre}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 hover:opacity-85 transition"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                            )}
                          </button>
                        )}
                      </td>

                      {/* Código Interno, Referencia, Nombre, Compatibilidad */}
                      <td className="px-4 py-3 max-w-md">
                        {enEdicion ? (
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={editando.codigo_interno || ''}
                                onChange={(e) =>
                                  setEditando({ ...editando, codigo_interno: e.target.value })
                                }
                                className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded text-xs font-mono"
                                placeholder="Código Interno"
                              />
                              <input
                                type="text"
                                value={editando.referencia || ''}
                                onChange={(e) =>
                                  setEditando({ ...editando, referencia: e.target.value })
                                }
                                className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded text-xs font-mono"
                                placeholder="Referencia"
                              />
                            </div>
                            <input
                              type="text"
                              value={editando.nombre}
                              onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-sm font-medium"
                              placeholder="Nombre"
                            />
                            <input
                              type="text"
                              value={editando.vehiculos_compatibles || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, vehiculos_compatibles: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Vehículos compatibles"
                            />
                            <input
                              type="text"
                              value={editando.descripcion || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, descripcion: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Especificaciones"
                            />
                            <input
                              type="text"
                              value={editando.ubicacion || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, ubicacion: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Ubicación / Estante"
                            />
                          </div>
                        ) : (
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {prod.codigo_interno && (
                                <span className="font-mono text-[11px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                                  {prod.codigo_interno}
                                </span>
                              )}
                              {prod.referencia && (
                                <span className="font-mono text-[11px] font-semibold bg-slate-800 dark:bg-slate-700 text-white px-1.5 py-0.5 rounded">
                                  Ref: {prod.referencia}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setFichaProd(prod)}
                                className="font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 text-left cursor-pointer"
                              >
                                {prod.nombre}
                              </button>
                            </div>
                            {prod.vehiculos_compatibles && (
                              <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-1 flex items-center gap-1">
                                <Car className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{prod.vehiculos_compatibles}</span>
                              </p>
                            )}
                            {prod.descripcion && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                {prod.descripcion}
                              </p>
                            )}
                            {prod.ubicacion && (
                              <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> {prod.ubicacion}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Marca, Categoría y Unidad */}
                      <td className="px-4 py-3">
                        {enEdicion ? (
                          <div className="space-y-1.5 w-36">
                            <input
                              type="text"
                              value={editando.marca || ''}
                              onChange={(e) => setEditando({ ...editando, marca: e.target.value })}
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Marca"
                            />
                            <select
                              value={editando.categoria || 'Partes Mecánicas'}
                              onChange={(e) =>
                                setEditando({ ...editando, categoria: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                            >
                              {CATEGORIAS_FIJAS.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editando.unidad_medida || 'Unidad'}
                              onChange={(e) =>
                                setEditando({ ...editando, unidad_medida: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                            >
                              {UNIDADES_MEDIDA.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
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
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Pres: <strong>{prod.unidad_medida || 'Unidad'}</strong>
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Precio (USD + Binance + BCV) */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {enEdicion ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editando.precio}
                            onChange={(e) => setEditando({ ...editando, precio: e.target.value })}
                            className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-20 text-sm"
                          />
                        ) : (
                          <div>
                            <p className="font-bold text-slate-800 dark:text-white">
                              ${precioUsd.toFixed(2)}
                            </p>
                            {descBinance > 0 && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                Binance: ${precioBinance.toFixed(2)}
                              </p>
                            )}
                            {tasaBcv > 1 && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Bs {(precioUsd * tasaBcv).toFixed(2)}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Existencia + Estado */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {prod.stock}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            {prod.unidad_medida || 'uds'}
                          </span>
                        </p>
                        <div className="mt-1">
                          {prod.stock === 0 ? (
                            <span className="px-2 py-0.5 text-[11px] font-semibold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 rounded-full">
                              Agotado
                            </span>
                          ) : prod.stock <= prod.stock_minimo ? (
                            <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-full">
                              Stock bajo
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full">
                              Disponible
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Acciones */}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {enEdicion ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={handleGuardarEdicion}
                              disabled={guardando}
                              className="p-1.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-lg cursor-pointer"
                              title="Guardar cambios"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={cancelarEdicion}
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setFichaProd(prod)}
                              className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                              title="Ver Ficha Completa"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {esAdmin && (
                              <>
                                <button
                                  onClick={() => setEntradaProd(prod)}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold rounded-lg hover:bg-indigo-100 cursor-pointer"
                                >
                                  <ArrowDownToLine className="w-3.5 h-3.5" />+
                                </button>
                                <button
                                  onClick={() => iniciarEdicion(prod)}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                                  title="Editar"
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
                                  title="Quitar"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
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

      {/* Historial de movimientos (SOLO ADMIN) */}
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
                      <td className="px-5 py-2.5 text-right">
                        <button
                          onClick={() => handleBorrarMovimiento(mov)}
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                          title="Eliminar registro"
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

      {/* Modal: Ficha Técnica Completa del Producto */}
      {fichaProd && (
        <div
          onClick={() => setFichaProd(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  {fichaProd.codigo_interno && (
                    <span className="font-mono text-xs font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded">
                      {fichaProd.codigo_interno}
                    </span>
                  )}
                  {fichaProd.referencia && (
                    <span className="font-mono text-xs font-semibold bg-slate-800 text-white px-2 py-0.5 rounded">
                      Ref: {fichaProd.referencia}
                    </span>
                  )}
                  {fichaProd.marca && (
                    <span className="text-xs font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded">
                      {fichaProd.marca}
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                  {fichaProd.nombre}
                </h3>
              </div>
              <button
                onClick={() => setFichaProd(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5">
              <div className="bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center min-h-56 overflow-hidden">
                {fichaProd.foto_url ? (
                  <img
                    src={fichaProd.foto_url}
                    alt={fichaProd.nombre}
                    className="w-full max-h-72 object-contain"
                  />
                ) : (
                  <div className="text-center text-slate-400 p-6">
                    <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-40" />
                    <p className="text-xs">Sin fotografía registrada</p>
                  </div>
                )}
              </div>

              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Precio Lista ($)
                    </p>
                    <p className="text-xl font-bold text-emerald-800 dark:text-emerald-200">
                      ${Number(fichaProd.precio).toFixed(2)}
                    </p>
                    {tasaBcv > 1 && (
                      <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                        BCV: Bs {(Number(fichaProd.precio) * tasaBcv).toFixed(2)}
                      </p>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
                    <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      Precio Binance
                    </p>
                    <p className="text-xl font-bold text-amber-900 dark:text-amber-200">
                      $
                      {(
                        Number(fichaProd.precio) *
                        (1 - (descBinance > 0 ? descBinance : 0) / 100)
                      ).toFixed(2)}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      {descBinance > 0 ? `-${descBinance}% descuento` : 'Sin descuento activo'}
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1.5 text-xs">
                  <p>
                    <strong className="text-slate-600 dark:text-slate-300">Categoría:</strong>{' '}
                    {fichaProd.categoria || 'General'}
                  </p>
                  <p>
                    <strong className="text-slate-600 dark:text-slate-300">
                      Presentación / Medida:
                    </strong>{' '}
                    {fichaProd.unidad_medida || 'Unidad'}
                  </p>
                  <p>
                    <strong className="text-slate-600 dark:text-slate-300">Existencia actual:</strong>{' '}
                    <span className="font-bold">{fichaProd.stock}</span> (mínimo:{' '}
                    {fichaProd.stock_minimo})
                  </p>
                  {fichaProd.ubicacion && (
                    <p>
                      <strong className="text-slate-600 dark:text-slate-300">Ubicación:</strong>{' '}
                      {fichaProd.ubicacion}
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900">
                  <p className="text-xs font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5 mb-1">
                    <Car className="w-4 h-4" /> Vehículos Compatibles
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {fichaProd.vehiculos_compatibles || 'No especificados todavía.'}
                  </p>
                </div>

                {fichaProd.descripcion && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <p className="font-bold mb-0.5">Especificaciones:</p>
                    <p className="leading-relaxed">{fichaProd.descripcion}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}