import { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus, ArrowDownToLine, ArrowUpFromLine, PackagePlus, Pencil, Trash2, Check, X,
  Search, AlertCircle, CheckCircle2, Upload, Image as ImageIcon, FileSpreadsheet,
  Printer, Download, Car, Tag, Eye, MapPin, LayoutGrid, List, Sparkles,
  Layers, Ruler, Sliders, Package, DollarSign, AlertTriangle, ChevronLeft, ChevronRight,
} from 'lucide-react';
import ImportadorCatalogo from './ImportadorCatalogo';

const POR_PAGINA = 36;

const CATEGORIAS_DEFAULT = [
  'Partes de Carros',
  'Partes de Motos',
  'Partes Mecánicas',
  'Partes Eléctricas',
  'Productos Químicos',
  'Frenos y Suspensión',
  'Filtros y Lubricantes',
];

const UNIDADES_DEFAULT = [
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

const SUGERENCIAS_SPECS = [
  'Voltaje',
  'Medida',
  'Rosca',
  'Viscosidad',
  'Contenido',
  'Material',
  'Lado / Posición',
  'Garantía',
];

export default function Inventario({
  esAdmin,
  productos = [],
  movimientos = [],
  marcas = [],
  categorias = [],
  unidades = [],
  config,
  onCrearProducto,
  onImportarProductosMasivo,
  onActualizarProducto,
  onDesactivarProducto,
  onRegistrarEntrada,
  onEliminarMovimiento,
  onCrearMarca,
  onEliminarMarca,
  onCrearCategoria,
  onEliminarCategoria,
  onCrearUnidad,
  onEliminarUnidad,
}) {
  const [modoVista, setModoVista] = useState('tarjetas');
  const [busqueda, setBusqueda] = useState('');
  const [filtroStock, setFiltroStock] = useState('todos');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [filtroMarca, setFiltroMarca] = useState('todas');
  const [ordenarPor, setOrdenarPor] = useState('nombre');
  const [paginaActual, setPaginaActual] = useState(1);

  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [mostrarImportador, setMostrarImportador] = useState(false);
  const [mostrarGestorListas, setMostrarGestorListas] = useState(false);
  const [pestanaGestor, setPestanaGestor] = useState('categorias');
  const [nuevoItemLista, setNuevoItemLista] = useState('');

  const [agregandoRapido, setAgregandoRapido] = useState(null);
  const [textoRapido, setTextoRapido] = useState('');

  const [nuevo, setNuevo] = useState({
    codigo_interno: '',
    referencia: '',
    nombre: '',
    marca: '',
    categoria: 'Partes de Carros',
    unidad_medida: 'Unidad',
    ubicacion: '',
    vehiculos_compatibles: '',
    descripcion: '',
    precio: '',
    stock: '',
    stock_minimo: '5',
    especificaciones_extra: [],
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

  const categoriasLista = useMemo(() => {
    const set = new Set(
      (categorias || []).length > 0
        ? categorias.map((c) => c.nombre.trim()).filter(Boolean)
        : CATEGORIAS_DEFAULT
    );
    productos.forEach((p) => {
      if (p.categoria?.trim()) set.add(p.categoria.trim());
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [categorias, productos]);

  const marcasLista = useMemo(() => {
    const set = new Set((marcas || []).map((m) => m.nombre.trim()).filter(Boolean));
    productos.forEach((p) => {
      if (p.marca?.trim()) set.add(p.marca.trim());
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [marcas, productos]);

  const unidadesLista = useMemo(() => {
    const set = new Set(
      (unidades || []).length > 0
        ? unidades.map((u) => u.nombre.trim()).filter(Boolean)
        : UNIDADES_DEFAULT
    );
    productos.forEach((p) => {
      if (p.unidad_medida?.trim()) set.add(p.unidad_medida.trim());
    });
    return [...set];
  }, [unidades, productos]);

  const texto = busqueda.trim().toLowerCase();

  const productosFiltrados = useMemo(() => {
    const lista = productos.filter((p) => {
      const coincideTexto =
        !texto ||
        (p.nombre || '').toLowerCase().includes(texto) ||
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
      if (ordenarPor === 'codigo') return (a.codigo_interno || '').localeCompare(b.codigo_interno || '');
      if (ordenarPor === 'marca') return (a.marca || '').localeCompare(b.marca || '');
      if (ordenarPor === 'stock_asc') return a.stock - b.stock;
      if (ordenarPor === 'stock_desc') return b.stock - a.stock;
      if (ordenarPor === 'precio_asc') return Number(a.precio) - Number(b.precio);
      if (ordenarPor === 'precio_desc') return Number(b.precio) - Number(a.precio);
      return (a.nombre || '').localeCompare(b.nombre || '');
    });
  }, [productos, texto, filtroCategoria, filtroMarca, filtroStock, ordenarPor]);

  useEffect(() => {
    setPaginaActual(1);
  }, [texto, filtroCategoria, filtroMarca, filtroStock, ordenarPor, modoVista]);

  const totalPaginas = Math.max(1, Math.ceil(productosFiltrados.length / POR_PAGINA));
  const paginaSegura = Math.min(paginaActual, totalPaginas);

  const productosPagina = useMemo(() => {
    const ini = (paginaSegura - 1) * POR_PAGINA;
    return productosFiltrados.slice(ini, ini + POR_PAGINA);
  }, [productosFiltrados, paginaSegura]);

  const estadisticasAlmacen = useMemo(() => {
    let disponibles = 0;
    let bajos = 0;
    let agotados = 0;
    let valor = 0;
    for (const p of productos) {
      const st = Number(p.stock || 0);
      const minSt = Number(p.stock_minimo ?? 5);
      if (st === 0) agotados += 1;
      else if (st <= minSt) bajos += 1;
      else disponibles += 1;
      valor += Number(p.precio || 0) * st;
    }
    return { disponibles, bajos, agotados, valor };
  }, [productos]);

  const guardarRapido = async (destinoForm = 'nuevo') => {
    const val = textoRapido.trim();
    if (!val || !agregandoRapido) return;

    let res = { ok: true };
    if (agregandoRapido === 'categoria' && onCrearCategoria) {
      res = await onCrearCategoria(val);
    } else if (agregandoRapido === 'marca' && onCrearMarca) {
      res = await onCrearMarca(val);
    } else if (agregandoRapido === 'unidad' && onCrearUnidad) {
      res = await onCrearUnidad(val);
    }

    if (res?.ok !== false) {
      const campo =
        agregandoRapido === 'categoria'
          ? 'categoria'
          : agregandoRapido === 'marca'
            ? 'marca'
            : 'unidad_medida';
      if (destinoForm === 'editando') {
        setEditando((prev) => (prev ? { ...prev, [campo]: val } : prev));
      } else {
        setNuevo((prev) => ({ ...prev, [campo]: val }));
      }
      mostrarAviso('ok', `"${val}" añadido y seleccionado.`);
      setAgregandoRapido(null);
      setTextoRapido('');
    } else {
      mostrarAviso('error', res?.error || 'No se pudo guardar (puede que ya exista)');
    }
  };

  const handleAgregarEnGestor = async (e) => {
    e.preventDefault();
    const val = nuevoItemLista.trim();
    if (!val) return;
    let res = { ok: false, error: 'Función no disponible aún' };
    if (pestanaGestor === 'categorias' && onCrearCategoria) res = await onCrearCategoria(val);
    if (pestanaGestor === 'marcas' && onCrearMarca) res = await onCrearMarca(val);
    if (pestanaGestor === 'unidades' && onCrearUnidad) res = await onCrearUnidad(val);

    if (res?.ok) {
      setNuevoItemLista('');
      mostrarAviso('ok', `"${val}" guardado.`);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo añadir');
    }
  };

  const addSpec = (esEdicion, clavePre = '') => {
    const updater = (prev) => ({
      ...prev,
      especificaciones_extra: [
        ...(Array.isArray(prev.especificaciones_extra) ? prev.especificaciones_extra : []),
        { clave: clavePre, valor: '' },
      ],
    });
    if (esEdicion) setEditando(updater);
    else setNuevo(updater);
  };

  const updateSpec = (esEdicion, idx, field, value) => {
    const updater = (prev) => {
      const arr = [...(Array.isArray(prev.especificaciones_extra) ? prev.especificaciones_extra : [])];
      arr[idx] = { ...arr[idx], [field]: value };
      return { ...prev, especificaciones_extra: arr };
    };
    if (esEdicion) setEditando(updater);
    else setNuevo(updater);
  };

  const removeSpec = (esEdicion, idx) => {
    const updater = (prev) => ({
      ...prev,
      especificaciones_extra: (prev.especificaciones_extra || []).filter((_, i) => i !== idx),
    });
    if (esEdicion) setEditando(updater);
    else setNuevo(updater);
  };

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

    const specsLimpias = (nuevo.especificaciones_extra || [])
      .map((s) => ({ clave: (s.clave || '').trim(), valor: (s.valor || '').trim() }))
      .filter((s) => s.clave || s.valor);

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
      especificaciones_extra: specsLimpias,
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
        especificaciones_extra: [],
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
      motivoEntrada.trim() || 'Reposición de proveedor'
    );
    if (res?.ok) {
      mostrarAviso(
        'ok',
        `Se ingresaron +${cantidad} ${entradaProd.unidad_medida || 'uds'} a "${entradaProd.nombre}".`
      );
      setEntradaProd(null);
      setCantEntrada('');
      setMotivoEntrada('Reposición de proveedor');
    } else {
      mostrarAviso('error', res?.error || 'Error al ingresar stock');
    }
    setGuardando(false);
  };

  const iniciarEdicion = (prod) => {
    setEditando({
      ...prod,
      especificaciones_extra: Array.isArray(prod.especificaciones_extra)
        ? prod.especificaciones_extra
        : [],
    });
    setEditArchivoFoto(null);
    setEditPreviewFoto(prod.foto_url || '');
  };

  const cancelarEdicion = () => {
    setEditando(null);
    setEditArchivoFoto(null);
    setEditPreviewFoto('');
    setAgregandoRapido(null);
  };

  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    if (!editando || guardando) return;
    setGuardando(true);

    const specsLimpias = (editando.especificaciones_extra || [])
      .map((s) => ({ clave: (s.clave || '').trim(), valor: (s.valor || '').trim() }))
      .filter((s) => s.clave || s.valor);

    const res = await onActualizarProducto(
      editando.id,
      {
        codigo_interno: (editando.codigo_interno || '').trim().toUpperCase(),
        referencia: (editando.referencia || '').trim().toUpperCase(),
        nombre: editando.nombre.trim(),
        marca: (editando.marca || '').trim(),
        categoria: editando.categoria || 'Partes de Carros',
        unidad_medida: editando.unidad_medida || 'Unidad',
        ubicacion: (editando.ubicacion || '').trim(),
        vehiculos_compatibles: (editando.vehiculos_compatibles || '').trim(),
        descripcion: (editando.descripcion || '').trim(),
        especificaciones_extra: specsLimpias,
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
    ];
    const ws = XLSX.utils.json_to_sheet(ejemplo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Productos');
    XLSX.writeFile(wb, 'plantilla_carga_productos_chispa_speed_7.xlsx');
  };

  const exportarCatalogoExcel = () => {
    const datos = productosFiltrados.map((p) => {
      const precioUsd = Number(p.precio);
      const precioBinance = descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;
      const specs = (Array.isArray(p.especificaciones_extra) ? p.especificaciones_extra : [])
        .map((s) => `${s.clave}: ${s.valor}`)
        .join(' | ');
      return {
        'Código Interno': p.codigo_interno || '',
        Referencia: p.referencia || '',
        Producto: p.nombre,
        Marca: p.marca || '',
        Categoría: p.categoria || '',
        'Unidad / Medida': p.unidad_medida || 'Unidad',
        'Vehículos Compatibles': p.vehiculos_compatibles || '',
        Especificaciones: [p.descripcion, specs].filter(Boolean).join(' · '),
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

  const exportarCatalogoPDF = () => {
    const ventana = window.open('', '_blank', 'width=1050,height=780');
    if (!ventana) {
      mostrarAviso('error', 'Permite ventanas emergentes para imprimir el catálogo.');
      return;
    }

    const tarjetas = productosFiltrados
      .map((p) => {
        const precioUsd = Number(p.precio);
        const precioBinance = descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;
        const precioBs = precioUsd * tasaBcv;
        const specsHtml = (Array.isArray(p.especificaciones_extra) ? p.especificaciones_extra : [])
          .map((s) => `<span class="spec-chip">${s.clave}: <strong>${s.valor}</strong></span>`)
          .join('');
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
              ${specsHtml ? `<div class="specs">${specsHtml}</div>` : ''}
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
          * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
          body { margin: 0; padding: 24px; color: #0f172a; background: #fff; }
          .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
          .header h1 { margin: 0; font-size: 24px; }
          .header p { margin: 3px 0 0; font-size: 12px; color: #475569; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
          .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; display: flex; gap: 12px; page-break-inside: avoid; }
          .img-box { width: 100px; height: 100px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #f8fafc; }
          .img-box img { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; }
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
          .specs { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
          .spec-chip { font-size: 9.5px; background: #f1f5f9; border: 1px solid #e2e8f0; padding: 1px 5px; border-radius: 4px; color: #334155; }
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

  const handleBorrarMovimiento = async (mov) => {
    if (!confirm(`¿Eliminar este registro del historial (${mov.tipo} de ${mov.cantidad})?`)) return;
    const res = await onEliminarMovimiento(mov.id);
    if (res?.ok) mostrarAviso('ok', 'Registro de movimiento eliminado.');
    else mostrarAviso('error', res?.error || 'No se pudo eliminar');
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            {esAdmin ? 'Inventario y Catálogo Inteligente' : 'Catálogo de Repuestos'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Fichas técnicas, compatibilidad vehicular, categorías personalizables e importación con
            fotos desde Excel o PDF
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {esAdmin && (
            <>
              <button
                type="button"
                onClick={() => setMostrarFormulario(!mostrarFormulario)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer transition"
              >
                <PackagePlus className="w-4 h-4" />
                {mostrarFormulario ? 'Ocultar Formulario' : '+ Nuevo Producto'}
              </button>

              <button
                type="button"
                onClick={() => setMostrarImportador(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 text-xs font-extrabold rounded-xl shadow-sm cursor-pointer transition"
              >
                <Sparkles className="w-4 h-4" />
                Importar Excel / PDF + Fotos
              </button>

              <button
                type="button"
                onClick={() => setMostrarGestorListas(!mostrarGestorListas)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition"
              >
                <Sliders className="w-4 h-4 text-amber-400" />
                Categorías / Marcas
              </button>

              <button
                type="button"
                onClick={descargarPlantillaExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Descargar plantilla Excel de ejemplo"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Plantilla
              </button>
            </>
          )}

          <button
            type="button"
            onClick={exportarCatalogoPDF}
            disabled={productosFiltrados.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-indigo-500" /> Catálogo PDF
          </button>

          {esAdmin && (
            <button
              type="button"
              onClick={exportarCatalogoExcel}
              disabled={productosFiltrados.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Excel
            </button>
          )}
        </div>
      </div>

      {/* KPIs del Almacén */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Repuestos</p>
            <p className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
              {productos.length}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {esAdmin ? 'Valor Inventario' : 'Disponibles'}
            </p>
            <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {esAdmin
                ? `$${estadisticasAlmacen.valor.toFixed(2)}`
                : `${estadisticasAlmacen.disponibles} ítems`}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Stock Bajo</p>
            <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
              {estadisticasAlmacen.bajos}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Agotados</p>
            <p className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
              {estadisticasAlmacen.agotados}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-5 h-5" />
          </div>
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

      {esAdmin && mostrarGestorListas && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-900 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {[
                { id: 'categorias', label: `Categorías (${categoriasLista.length})`, icon: Layers },
                { id: 'marcas', label: `Marcas (${marcasLista.length})`, icon: Tag },
                { id: 'unidades', label: `Unidades (${unidadesLista.length})`, icon: Ruler },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPestanaGestor(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      pestanaGestor === t.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setMostrarGestorListas(false)}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAgregarEnGestor} className="flex gap-2">
            <input
              type="text"
              placeholder={
                pestanaGestor === 'categorias'
                  ? 'Nueva categoría (ej: Partes de Carros, Carrocería, Iluminación LED...)'
                  : pestanaGestor === 'marcas'
                    ? 'Nueva marca (ej: NGK, Motul, Bosch, Bera, Gates...)'
                    : 'Nueva unidad de medida (ej: Blíster, Tambor 200L, Docena...)'
              }
              value={nuevoItemLista}
              onChange={(e) => setNuevoItemLista(e.target.value)}
              className={`flex-1 ${inputBase}`}
            />
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer shrink-0"
            >
              + Añadir
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {pestanaGestor === 'categorias' &&
              (categorias || []).map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900"
                >
                  {c.nombre}
                  {onEliminarCategoria && (
                    <button
                      type="button"
                      onClick={() => onEliminarCategoria(c.id)}
                      className="hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}

            {pestanaGestor === 'marcas' &&
              (marcas || []).map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900"
                >
                  {m.nombre}
                  {onEliminarMarca && (
                    <button
                      type="button"
                      onClick={() => onEliminarMarca(m.id)}
                      className="hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}

            {pestanaGestor === 'unidades' &&
              (unidades || []).map((u) => (
                <span
                  key={u.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                >
                  {u.nombre}
                  {onEliminarUnidad && (
                    <button
                      type="button"
                      onClick={() => onEliminarUnidad(u.id)}
                      className="hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
          </div>
        </div>
      )}

      {esAdmin && mostrarFormulario && (
        <form
          onSubmit={handleCrear}
          className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold">
              <PackagePlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h3>Registrar Nuevo Repuesto / Producto</h3>
            </div>
            <button
              type="button"
              onClick={() => setMostrarFormulario(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Código Interno
              </label>
              <input
                type="text"
                placeholder="Ej: REP-001"
                value={nuevo.codigo_interno}
                onChange={(e) => setNuevo({ ...nuevo, codigo_interno: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nombre del Repuesto / Producto *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Pastillas de Freno Delanteras Cerámica"
                value={nuevo.nombre}
                onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Referencia / OEM
              </label>
              <input
                type="text"
                placeholder="Ej: D1210 / BKR6EIX"
                value={nuevo.referencia}
                onChange={(e) => setNuevo({ ...nuevo, referencia: e.target.value })}
                className={inputBase}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Categoría (Partes de Carros, Motos, etc.)
              </label>
              <div className="flex gap-1.5">
                <select
                  value={nuevo.categoria}
                  onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })}
                  className={inputBase}
                >
                  {categoriasLista.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setAgregandoRapido(agregandoRapido === 'categoria' ? null : 'categoria');
                    setTextoRapido('');
                  }}
                  title="Añadir nueva categoría"
                  className="px-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Marca del Repuesto
              </label>
              <div className="flex gap-1.5">
                <select
                  value={nuevo.marca}
                  onChange={(e) => setNuevo({ ...nuevo, marca: e.target.value })}
                  className={inputBase}
                >
                  <option value="">-- Seleccionar marca --</option>
                  {marcasLista.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setAgregandoRapido(agregandoRapido === 'marca' ? null : 'marca');
                    setTextoRapido('');
                  }}
                  title="Añadir nueva marca"
                  className="px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Unidad / Presentación (ml, L, Pieza, Kit...)
              </label>
              <div className="flex gap-1.5">
                <select
                  value={nuevo.unidad_medida}
                  onChange={(e) => setNuevo({ ...nuevo, unidad_medida: e.target.value })}
                  className={inputBase}
                >
                  {unidadesLista.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setAgregandoRapido(agregandoRapido === 'unidad' ? null : 'unidad');
                    setTextoRapido('');
                  }}
                  title="Añadir nueva unidad de medida"
                  className="px-3 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 text-white font-bold rounded-xl cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {agregandoRapido && (
            <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800">
              <input
                type="text"
                autoFocus
                placeholder={
                  agregandoRapido === 'categoria'
                    ? 'Escribe la nueva categoría...'
                    : agregandoRapido === 'marca'
                      ? 'Escribe la nueva marca...'
                      : 'Escribe la nueva unidad...'
                }
                value={textoRapido}
                onChange={(e) => setTextoRapido(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    guardarRapido('nuevo');
                  }
                }}
                className={`flex-1 ${inputBase}`}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => guardarRapido('nuevo')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Guardar y Usar
                </button>
                <button
                  type="button"
                  onClick={() => setAgregandoRapido(null)}
                  className="px-3 py-2 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Precio Lista ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="0.00"
                value={nuevo.precio}
                onChange={(e) => setNuevo({ ...nuevo, precio: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Existencia Inicial *
              </label>
              <input
                type="number"
                min="0"
                required
                placeholder="0"
                value={nuevo.stock}
                onChange={(e) => setNuevo({ ...nuevo, stock: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Stock Mínimo
              </label>
              <input
                type="number"
                min="0"
                value={nuevo.stock_minimo}
                onChange={(e) => setNuevo({ ...nuevo, stock_minimo: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Ubicación / Estante
              </label>
              <input
                type="text"
                placeholder="Ej: Pasillo B - Estante 3"
                value={nuevo.ubicacion}
                onChange={(e) => setNuevo({ ...nuevo, ubicacion: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer truncate">
                <Upload className="w-4 h-4 shrink-0" />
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
                  className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-300 shrink-0"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Vehículos Compatibles
              </label>
              <input
                type="text"
                placeholder="Ej: Toyota Corolla 09-16, Aveo, Spark, Bera SBR 150..."
                value={nuevo.vehiculos_compatibles}
                onChange={(e) => setNuevo({ ...nuevo, vehiculos_compatibles: e.target.value })}
                className={inputBase}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Descripción General
              </label>
              <input
                type="text"
                placeholder="Notas comerciales o detalles generales del producto..."
                value={nuevo.descripcion}
                onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })}
                className={inputBase}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Especificaciones Técnicas Extra (opcional)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SUGERENCIAS_SPECS.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => addSpec(false, sug)}
                    className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-500 hover:text-indigo-600 cursor-pointer"
                  >
                    + {sug}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addSpec(false, '')}
                  className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  + Campo libre
                </button>
              </div>
            </div>

            {nuevo.especificaciones_extra.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {nuevo.especificaciones_extra.map((spec, idx) => (
                  <div key={idx} className="flex gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="Característica (ej: Voltaje)"
                      value={spec.clave}
                      onChange={(e) => updateSpec(false, idx, 'clave', e.target.value)}
                      className="w-2/5 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Valor (ej: 12V / 946 ml)"
                      value={spec.valor}
                      onChange={(e) => updateSpec(false, idx, 'valor', e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeSpec(false, idx)}
                      className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrarFormulario(false)}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-semibold rounded-xl cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm font-bold rounded-xl shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {guardando ? 'Guardando...' : 'Guardar en Inventario'}
            </button>
          </div>
        </form>
      )}

      {esAdmin && entradaProd && (
        <form
          onSubmit={handleGuardarEntrada}
          className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 p-4 rounded-2xl flex flex-col md:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-1">
              Ingresar mercancía a: {entradaProd.nombre} (stock actual: {entradaProd.stock}{' '}
              {entradaProd.unidad_medida})
            </label>
            <input
              type="text"
              placeholder="Motivo (ej. Compra a proveedor)"
              value={motivoEntrada}
              onChange={(e) => setMotivoEntrada(e.target.value)}
              className={inputBase}
            />
          </div>
          <div className="w-full md:w-36">
            <label className="block text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-1">
              Cantidad (+)
            </label>
            <input
              type="number"
              min="1"
              required
              autoFocus
              value={cantEntrada}
              onChange={(e) => setCantEntrada(e.target.value)}
              className={inputBase}
            />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <button
              type="submit"
              disabled={guardando}
              className="px-4 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-xl hover:bg-emerald-700 cursor-pointer"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => setEntradaProd(null)}
              className="px-4 py-2 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {['todas', ...categoriasLista].map((cat) => (
          <button
            key={cat}
            onClick={() => setFiltroCategoria(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              filtroCategoria === cat
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {cat === 'todas' ? `Todas (${productos.length})` : cat}
          </button>
        ))}
      </div>

      <div className="flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por código, nombre, referencia, marca, vehículo o especificación..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={filtroMarca}
            onChange={(e) => setFiltroMarca(e.target.value)}
            className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 sm:w-40"
          >
            <option value="todas">Todas las marcas</option>
            {marcasLista.map((marca) => (
              <option key={marca} value={marca}>
                {marca}
              </option>
            ))}
          </select>

          <select
            value={ordenarPor}
            onChange={(e) => setOrdenarPor(e.target.value)}
            className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 sm:w-40"
          >
            <option value="nombre">Nombre A-Z</option>
            <option value="codigo">Código Interno</option>
            <option value="marca">Marca</option>
            <option value="stock_asc">Menor Stock</option>
            <option value="stock_desc">Mayor Stock</option>
            <option value="precio_asc">Menor Precio</option>
            <option value="precio_desc">Mayor Precio</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1">
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'disponible', label: 'OK' },
              { id: 'bajo', label: 'Bajos' },
              { id: 'agotado', label: 'Agotados' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFiltroStock(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  filtroStock === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModoVista('tarjetas')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                modoVista === 'tarjetas'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
              title="Vista Tarjetas Visuales"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setModoVista('tabla')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                modoVista === 'tabla'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
              title="Vista Tabla"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {modoVista === 'tarjetas' ? (
        productosPagina.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
            <Package className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-sm font-semibold text-slate-500">
              No se encontraron productos con estos filtros.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {productosPagina.map((prod) => {
              const precioUsd = Number(prod.precio);
              const precioBin = descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;
              const specs = Array.isArray(prod.especificaciones_extra)
                ? prod.especificaciones_extra
                : [];

              return (
                <div
                  key={prod.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => setFichaProd(prod)}
                    className="relative h-44 bg-white dark:bg-slate-950 p-2 flex items-center justify-center overflow-hidden cursor-pointer border-b border-slate-100 dark:border-slate-800"
                  >
                    {prod.foto_url ? (
                      <img
                        src={prod.foto_url}
                        alt={prod.nombre}
                        loading="lazy"
                        decoding="async"
                        className="max-w-full max-h-full w-auto h-auto object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-12 h-12 text-slate-300 dark:text-slate-700" />
                    )}

                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-1 text-[11px] font-bold rounded-full shadow-sm ${
                        prod.stock === 0
                          ? 'bg-red-600 text-white'
                          : prod.stock <= prod.stock_minimo
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {prod.stock === 0
                        ? 'Agotado'
                        : `${prod.stock} ${prod.unidad_medida || 'uds'}`}
                    </span>

                    {prod.codigo_interno && (
                      <span className="absolute top-2.5 left-2.5 font-mono text-[10px] font-bold bg-slate-900/90 text-amber-400 px-2 py-0.5 rounded-md">
                        {prod.codigo_interno}
                      </span>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {prod.marca && (
                          <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-md">
                            {prod.marca}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md">
                          {prod.categoria || 'General'}
                        </span>
                        {prod.referencia && (
                          <span className="font-mono text-[10px] bg-slate-800 text-white px-1.5 py-0.5 rounded-md">
                            {prod.referencia}
                          </span>
                        )}
                      </div>

                      <h3
                        onClick={() => setFichaProd(prod)}
                        className="font-bold text-slate-800 dark:text-white text-sm leading-snug line-clamp-2 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                      >
                        {prod.nombre}
                      </h3>

                      {prod.vehiculos_compatibles && (
                        <p className="text-[11px] text-indigo-600 dark:text-indigo-300 flex items-center gap-1 truncate">
                          <Car className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{prod.vehiculos_compatibles}</span>
                        </p>
                      )}

                      {specs.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {specs.slice(0, 2).map((s, i) => (
                            <span
                              key={i}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                            >
                              {s.clave}: <strong>{s.valor}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-2">
                      <div>
                        <p className="text-lg font-extrabold text-slate-900 dark:text-white leading-none">
                          ${precioUsd.toFixed(2)}
                        </p>
                        {descBinance > 0 && (
                          <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                            Binance: ${precioBin.toFixed(2)}
                          </p>
                        )}
                        {tasaBcv > 1 && (
                          <p className="text-[10px] text-slate-500">
                            Bs {(precioUsd * tasaBcv).toFixed(2)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setFichaProd(prod)}
                          className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                          title="Ver Ficha Completa"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {esAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEntradaProd(prod)}
                              className="p-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 rounded-lg cursor-pointer"
                              title="Sumar Entrada de Stock"
                            >
                              <ArrowDownToLine className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => iniciarEdicion(prod)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                              title="Editar Producto"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`¿Eliminar "${prod.nombre}" del catálogo?`)) {
                                  onDesactivarProducto(prod.id);
                                }
                              }}
                              className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                              title="Quitar Producto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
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
                {productosPagina.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-5 py-8 text-center text-slate-400">
                      No se encontraron productos con estos filtros.
                    </td>
                  </tr>
                ) : (
                  productosPagina.map((prod) => {
                    const precioUsd = Number(prod.precio);
                    const precioBinance =
                      descBinance > 0 ? precioUsd * (1 - descBinance / 100) : precioUsd;

                    return (
                      <tr
                        key={prod.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setFichaProd(prod)}
                            className="block cursor-pointer"
                          >
                            {prod.foto_url ? (
                              <img
                                src={prod.foto_url}
                                alt={prod.nombre}
                                loading="lazy"
                                decoding="async"
                                className="w-12 h-12 rounded-xl object-contain bg-white dark:bg-slate-950 p-0.5 border border-slate-200 dark:border-slate-700"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                            )}
                          </button>
                        </td>

                        <td className="px-4 py-3 max-w-md">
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
                              className="font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 text-left cursor-pointer"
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
                          {prod.ubicacion && (
                            <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> {prod.ubicacion}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1 items-start">
                            {prod.marca && (
                              <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-xs px-2 py-0.5 rounded-md">
                                {prod.marca}
                              </span>
                            )}
                            <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs px-2 py-0.5 rounded-md">
                              {prod.categoria || 'General'}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {prod.unidad_medida || 'Unidad'}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-bold text-slate-800 dark:text-white">
                            ${precioUsd.toFixed(2)}
                          </p>
                          {descBinance > 0 && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                              Bin: ${precioBinance.toFixed(2)}
                            </p>
                          )}
                          {tasaBcv > 1 && (
                            <p className="text-[11px] text-slate-500">
                              Bs {(precioUsd * tasaBcv).toFixed(2)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {prod.stock}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              {prod.unidad_medida || 'uds'}
                            </span>
                          </p>
                          <span
                            className={`inline-block mt-1 px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                              prod.stock === 0
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                : prod.stock <= prod.stock_minimo
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {prod.stock === 0
                              ? 'Agotado'
                              : prod.stock <= prod.stock_minimo
                                ? 'Stock bajo'
                                : 'Disponible'}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setFichaProd(prod)}
                              className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                              title="Ficha Técnica"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {esAdmin && (
                              <>
                                <button
                                  onClick={() => setEntradaProd(prod)}
                                  className="px-2 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  + Stock
                                </button>
                                <button
                                  onClick={() => iniciarEdicion(prod)}
                                  className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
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
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPaginas > 1 && (
        <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Mostrando {(paginaSegura - 1) * POR_PAGINA + 1} -{' '}
            {Math.min(paginaSegura * POR_PAGINA, productosFiltrados.length)} de{' '}
            <strong className="text-slate-800 dark:text-white">{productosFiltrados.length}</strong>{' '}
            producto(s)
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={paginaSegura <= 1}
              onClick={() => setPaginaActual(1)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer font-semibold"
            >
              Inicio
            </button>
            <button
              type="button"
              disabled={paginaSegura <= 1}
              onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-bold px-2">
              Pág. {paginaSegura} / {totalPaginas}
            </span>
            <button
              type="button"
              disabled={paginaSegura >= totalPaginas}
              onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={paginaSegura >= totalPaginas}
              onClick={() => setPaginaActual(totalPaginas)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer font-semibold"
            >
              Fin
            </button>
          </div>
        </div>
      )}

      {esAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Últimos Movimientos de Almacén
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
                      <td className="px-5 py-2.5 font-bold">
                        {mov.tipo === 'entrada' ? `+${mov.cantidad}` : `-${mov.cantidad}`}
                      </td>
                      <td className="px-5 py-2.5 text-slate-600 dark:text-slate-300">
                        {mov.perfiles?.nombre || 'Usuario'}
                      </td>
                      <td className="px-5 py-2.5 text-slate-500">{mov.motivo}</td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          onClick={() => handleBorrarMovimiento(mov)}
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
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

      {fichaProd && (
        <div
          onClick={() => setFichaProd(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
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
              <div className="bg-white dark:bg-slate-950 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-center min-h-60 overflow-hidden">
                {fichaProd.foto_url ? (
                  <img
                    src={fichaProd.foto_url}
                    alt={fichaProd.nombre}
                    className="max-w-full max-h-80 w-auto h-auto object-contain"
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
                    <p className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200">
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
                    <p className="text-xl font-extrabold text-amber-900 dark:text-amber-200">
                      $
                      {(
                        Number(fichaProd.precio) *
                        (1 - (descBinance > 0 ? descBinance : 0) / 100)
                      ).toFixed(2)}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      {descBinance > 0 ? `-${descBinance}% descuento` : 'Precio estándar'}
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1.5 text-xs">
                  <p>
                    <strong>Categoría:</strong> {fichaProd.categoria || 'General'}
                  </p>
                  <p>
                    <strong>Presentación / Medida:</strong> {fichaProd.unidad_medida || 'Unidad'}
                  </p>
                  <p>
                    <strong>Existencia actual:</strong>{' '}
                    <span className="font-bold">{fichaProd.stock}</span>
                    {esAdmin && ` (mínimo: ${fichaProd.stock_minimo})`}
                  </p>
                  {fichaProd.ubicacion && (
                    <p>
                      <strong>Ubicación:</strong> {fichaProd.ubicacion}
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

                {Array.isArray(fichaProd.especificaciones_extra) &&
                  fichaProd.especificaciones_extra.length > 0 && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                        Especificaciones Técnicas
                      </div>
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                        {fichaProd.especificaciones_extra.map((s, idx) => (
                          <div key={idx} className="flex justify-between px-3 py-1.5">
                            <span className="text-slate-500">{s.clave}</span>
                            <strong className="text-slate-800 dark:text-slate-100">{s.valor}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {fichaProd.descripcion && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <p className="font-bold mb-0.5">Notas:</p>
                    <p className="leading-relaxed">{fichaProd.descripcion}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {esAdmin && editando && (
        <div
          onClick={() => !guardando && cancelarEdicion()}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGuardarEdicion}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                Editar Producto
              </h3>
              <button
                type="button"
                onClick={cancelarEdicion}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Código Interno
                </label>
                <input
                  type="text"
                  value={editando.codigo_interno || ''}
                  onChange={(e) => setEditando({ ...editando, codigo_interno: e.target.value })}
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  value={editando.nombre}
                  onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Referencia
                </label>
                <input
                  type="text"
                  value={editando.referencia || ''}
                  onChange={(e) => setEditando({ ...editando, referencia: e.target.value })}
                  className={inputBase}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Categoría
                </label>
                <select
                  value={editando.categoria || ''}
                  onChange={(e) => setEditando({ ...editando, categoria: e.target.value })}
                  className={inputBase}
                >
                  {categoriasLista.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Marca
                </label>
                <select
                  value={editando.marca || ''}
                  onChange={(e) => setEditando({ ...editando, marca: e.target.value })}
                  className={inputBase}
                >
                  <option value="">-- Sin marca --</option>
                  {marcasLista.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Medida
                </label>
                <select
                  value={editando.unidad_medida || 'Unidad'}
                  onChange={(e) => setEditando({ ...editando, unidad_medida: e.target.value })}
                  className={inputBase}
                >
                  {unidadesLista.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Precio ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editando.precio}
                  onChange={(e) => setEditando({ ...editando, precio: e.target.value })}
                  className={inputBase}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Stock Mínimo
                </label>
                <input
                  type="number"
                  min="0"
                  value={editando.stock_minimo}
                  onChange={(e) => setEditando({ ...editando, stock_minimo: e.target.value })}
                  className={inputBase}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Ubicación
                </label>
                <input
                  type="text"
                  value={editando.ubicacion || ''}
                  onChange={(e) => setEditando({ ...editando, ubicacion: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vehículos Compatibles
                </label>
                <input
                  type="text"
                  value={editando.vehiculos_compatibles || ''}
                  onChange={(e) =>
                    setEditando({ ...editando, vehiculos_compatibles: e.target.value })
                  }
                  className={inputBase}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  value={editando.descripcion || ''}
                  onChange={(e) => setEditando({ ...editando, descripcion: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              {editPreviewFoto ? (
                <img
                  src={editPreviewFoto}
                  alt={editando.nombre}
                  className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-300"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <ImageIcon className="w-6 h-6" />
                </div>
              )}
              <label className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer">
                Cambiar Fotografía
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleSeleccionarFoto(e, true)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Especificaciones Extra
                </span>
                <button
                  type="button"
                  onClick={() => addSpec(true, '')}
                  className="px-2.5 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  + Añadir característica
                </button>
              </div>
              {(editando.especificaciones_extra || []).map((spec, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Característica"
                    value={spec.clave}
                    onChange={(e) => updateSpec(true, idx, 'clave', e.target.value)}
                    className="w-2/5 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Valor"
                    value={spec.valor}
                    onChange={(e) => updateSpec(true, idx, 'valor', e.target.value)}
                    className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeSpec(true, idx)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={guardando}
                onClick={cancelarEdicion}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl cursor-pointer"
              >
                {guardando ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ImportadorCatalogo
        abierto={mostrarImportador}
        onCerrar={(msgExito) => {
          setMostrarImportador(false);
          if (typeof msgExito === 'string' && msgExito) {
            mostrarAviso('ok', msgExito);
          }
        }}
        categorias={categoriasLista}
        unidades={unidadesLista}
        productosExistentes={productos}
        onImportarLote={onImportarProductosMasivo}
      />
    </div>
  );
}