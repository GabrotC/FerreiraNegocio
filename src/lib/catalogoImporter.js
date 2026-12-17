import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const CAMPOS_PRODUCTO = [
  { key: 'codigo_interno', label: 'Código Interno' },
  { key: 'nombre', label: 'Nombre / Descripción *' },
  { key: 'referencia', label: 'Referencia / OEM' },
  { key: 'marca', label: 'Marca' },
  { key: 'categoria', label: 'Categoría' },
  { key: 'unidad_medida', label: 'Unidad / Medida' },
  { key: 'precio', label: 'Precio ($)' },
  { key: 'stock', label: 'Existencia / Stock' },
  { key: 'stock_minimo', label: 'Stock Mínimo' },
  { key: 'vehiculos_compatibles', label: 'Vehículos Compatibles' },
  { key: 'ubicacion', label: 'Ubicación / Estante' },
  { key: 'descripcion', label: 'Especificaciones / Notas' },
  { key: 'foto_url', label: 'URL Foto (si aplica)' },
];

const ALIAS_COLUMNAS = {
  codigo_interno: [
    'codigo interno', 'codigo_interno', 'codigo', 'cod', 'cod.', 'sku', 'item', 'id',
    'clave', 'cod producto', 'cod. interno', 'codigo producto', 'cod articulo', 'nro',
  ],
  nombre: [
    'nombre', 'producto', 'articulo', 'repuesto', 'descripcion', 'nombre producto',
    'descripcion producto', 'titulo', 'detalle', 'item name', 'description', 'mercancia',
  ],
  referencia: [
    'referencia', 'ref', 'ref.', 'oem', 'numero de parte', 'nro parte', 'part number',
    'parte', 'codigo fabrica', 'cod fabricante', 'equivalencia', 'serial', 'modelo',
  ],
  marca: [
    'marca', 'brand', 'fabricante', 'marca repuesto', 'marca del repuesto', 'maker', 'linea marca',
  ],
  categoria: [
    'categoria', 'grupo', 'linea', 'departamento', 'tipo', 'familia', 'seccion', 'rubro',
  ],
  unidad_medida: [
    'unidad_medida', 'unidad medida', 'unidad', 'medida', 'presentacion', 'empaque',
    'und', 'u/m', 'um', 'formato', 'contenido',
  ],
  precio: [
    'precio', 'precio $', 'precio usd', 'precio_usd', 'pvp', 'valor', 'precio venta',
    'precio unitario', 'precio lista', 'usd', 'costo', 'monto', 'price', 'divisa', 'precio ($)',
  ],
  stock: [
    'stock', 'existencia', 'existencias', 'exist', 'exist.', 'cantidad', 'cant', 'cant.',
    'disponible', 'disponibilidad', 'disp', 'disp.', 'inventario', 'qty', 'saldo', 'unidades', 'unds',
  ],
  stock_minimo: [
    'stock_minimo', 'stock minimo', 'minimo', 'min', 'alerta', 'stock alerta',
  ],
  vehiculos_compatibles: [
    'vehiculos_compatibles', 'vehiculos compatibles', 'vehiculos', 'vehiculo', 'aplicacion',
    'aplicaciones', 'compatibilidad', 'carros', 'carro', 'motos', 'moto', 'modelos compatibles',
    'aplica para', 'para vehiculo',
  ],
  ubicacion: [
    'ubicacion', 'estante', 'pasillo', 'almacen', 'anaquel', 'deposito', 'rack', 'gaveta',
  ],
  descripcion: [
    'especificaciones', 'caracteristicas', 'observaciones', 'notas', 'ficha',
    'detalles', 'especificacion', 'info adicional', 'comentarios',
  ],
  foto_url: [
    'foto', 'foto_url', 'imagen', 'img', 'url foto', 'url imagen', 'link imagen', 'image',
  ],
};

export function normalizarTexto(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/_.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizarCodigoClave(str) {
  return String(str || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

export function limpiarNumero(val) {
  if (typeof val === 'number' && !isNaN(val)) return val;
  let str = String(val || '').replace(/[^0-9.,-]/g, '').trim();
  if (!str) return 0;
  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    const partes = str.split(',');
    if (partes[partes.length - 1].length <= 2) {
      str = str.replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  }
  const n = parseFloat(str);
  return isNaN(n) ? 0 : n;
}

function escaparRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extraerParPreciosDeTexto(texto, precioConocido = 0) {
  const s = String(texto || '');
  const regexPar = /\b(\d{1,4}(?:[.,]\d{1,2})?)\s+(\d{1,4}(?:[.,]\d{1,2})?)\b/g;
  let match;

  while ((match = regexPar.exec(s)) !== null) {
    const raw1 = match[1];
    const raw2 = match[2];
    const n1 = limpiarNumero(raw1);
    const n2 = limpiarNumero(raw2);
    if (n1 <= 0 || n2 <= 0 || n2 >= 10000) continue;
    if (n1 >= 1970 && n1 <= 2035 && n2 >= 1970 && n2 <= 2035) continue;

    const tieneDecimal = /[.,]/.test(raw1) || /[.,]/.test(raw2);
    const ratio = n1 / n2;
    const esDescuentoTipico = n2 > n1 && ratio >= 0.52 && ratio <= 0.88;
    const coincidePrecio =
      precioConocido > 0 &&
      (Math.abs(n2 - precioConocido) < 0.05 || Math.abs(n1 - precioConocido) < 0.05);

    if (esDescuentoTipico && (tieneDecimal || coincidePrecio || n2 >= 1)) {
      return {
        precioLista: Math.max(n1, n2),
        precioDescuento: Math.min(n1, n2),
        fragmento: match[0],
      };
    }
  }
  return null;
}

function limpiarReferenciaOem(refCruda, codigoInterno = '') {
  let r = String(refCruda || '').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!r) return '';

  const par = extraerParPreciosDeTexto(r);
  if (par) {
    r = r.replace(par.fragmento, ' ').replace(/\s+/g, ' ').trim();
  }

  r = r
    .replace(/\b\d{1,4},\d{1,2}\b/g, ' ')
    .replace(/\b0+\s+0+\b/g, ' ')
    .replace(/^[=/\\|:;.,\-–—]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (r.includes(' ')) {
    const tokens = r.split(' ').filter(Boolean);
    const mejorToken =
      tokens.find((t) => /[A-Z0-9]{2,}-[A-Z0-9]{2,}/.test(t)) ||
      tokens.find((t) => /[A-Z]/.test(t) && /\d/.test(t) && t.length >= 4) ||
      tokens.find((t) => /^\d{5,12}$/.test(t)) ||
      tokens[0];
    r = mejorToken || '';
  }

  if (/^\d{1,4}$/.test(r)) return '';
  if (/^0+$/.test(r)) return '';
  if (codigoInterno && r === normalizarCodigoClave(codigoInterno)) return '';

  return r;
}

export function puntajeCalidadNombre(nombre, codigo = '', referencia = '') {
  const n = String(nombre || '').trim();
  if (!n) return -100;
  if (/^Producto P[áa]g/i.test(n)) return -80;

  const letras = (n.match(/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/g) || []).length;
  const palabrasReales = (n.match(/[a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,}/g) || []).length;

  if (letras < 3) return -60;
  if (/^[\d\s.,/-]+$/.test(n)) return -70;
  if (codigo && normalizarCodigoClave(n) === normalizarCodigoClave(codigo)) return -50;
  if (referencia && normalizarCodigoClave(n) === normalizarCodigoClave(referencia)) return -45;

  let score = palabrasReales * 14 + Math.min(letras, 45);
  if (/^[=/\\-]/.test(n)) score -= 25;
  if (/\d+,\d+\s+\d+/.test(n)) score -= 20;
  return score;
}

export function limpiarProductoExtraido(prod) {
  let codigo = String(prod.codigo_interno || '').trim().toUpperCase();
  let marca = String(prod.marca || '').trim();
  let precio = Math.max(0, Number(prod.precio || 0));
  let refCruda = String(prod.referencia || '').trim().toUpperCase();
  let nombre = String(prod.nombre || '').replace(/\s+/g, ' ').trim();

  const parEnRef = extraerParPreciosDeTexto(refCruda, precio);
  if (parEnRef) {
    if (precio <= 0) precio = parEnRef.precioLista;
    refCruda = refCruda.replace(parEnRef.fragmento, ' ').trim();
  }

  const parEnNombre = extraerParPreciosDeTexto(nombre, precio);
  if (parEnNombre) {
    if (precio <= 0) precio = parEnNombre.precioLista;
    nombre = nombre.replace(parEnNombre.fragmento, ' ').replace(/\s+/g, ' ').trim();
  }

  const referencia = limpiarReferenciaOem(refCruda, codigo);

  if (codigo && !/^PDF-P\d+/i.test(codigo)) {
    const rxCod = new RegExp(`^${escaparRegex(codigo)}\\s*[-:/]?\\s*`, 'i');
    nombre = nombre.replace(rxCod, '').trim();
  }

  if (referencia && referencia.length >= 4) {
    const rxRef = new RegExp(`^=?${escaparRegex(referencia)}\\s*[-:/]?\\s*`, 'i');
    const sinRef = nombre.replace(rxRef, '').trim();
    if (sinRef.length >= 4) nombre = sinRef;
  }

  const par2 = extraerParPreciosDeTexto(nombre, precio);
  if (par2) {
    const sinPar2 = nombre.replace(par2.fragmento, ' ').replace(/\s+/g, ' ').trim();
    if (sinPar2.length >= 3) nombre = sinPar2;
  }

  nombre = nombre
    .replace(/\b\d{1,4},\d{1,2}\b/g, ' ')
    .replace(/\b0+\s+0+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const mNumIni = nombre.match(/^\d{1,3}\s+([A-Za-zÁÉÍÓÚÑ]{3,}.*)$/);
  if (mNumIni) {
    nombre = mNumIni[1].trim();
  }

  if (marca && marca.length >= 2) {
    const rxMarca = new RegExp(`^${escaparRegex(marca)}\\s+`, 'i');
    const sinMarca = nombre.replace(rxMarca, '').trim();
    if (sinMarca.length >= 5) nombre = sinMarca;
  }

  nombre = nombre.replace(/^[=/\\|:;.,\-–—]+\s*/, '').replace(/\s+/g, ' ').trim();

  if (marca.length === 1 && !/^[A-Z]$/.test(marca)) marca = '';
  if (/^[0-9O]$/i.test(marca)) marca = '';

  return {
    ...prod,
    codigo_interno: codigo,
    referencia,
    marca,
    precio,
    nombre: nombre || referencia || codigo,
  };
}

export function esProductoValido(prod) {
  if (!prod) return false;
  const cod = String(prod.codigo_interno || '').trim();
  const nom = String(prod.nombre || '').trim();
  const precio = Number(prod.precio || 0);
  const stock = Number(prod.stock || 0);
  const tieneFoto = Boolean(prod.fotoFile || prod.fotoPreview || prod.foto_url);

  const letrasNombre = (nom.match(/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/g) || []).length;
  const esCodSoloDigitosCorto = /^\d{1,4}$/.test(cod);
  const esNomSoloNumerosOSignos = /^[\d\s.,/=-]+$/.test(nom);

  if (esCodSoloDigitosCorto && !tieneFoto && letrasNombre < 3) return false;
  if (esNomSoloNumerosOSignos && !tieneFoto && precio <= 0 && stock <= 0) return false;
  if (!nom && !cod && !tieneFoto) return false;
  if (letrasNombre < 2 && precio <= 0 && stock <= 0 && !tieneFoto) return false;

  return true;
}

export function detectarCategoriaPorTexto(texto, categoriasDisponibles = [], codigo = '') {
  const t = normalizarTexto(texto);
  const cod = String(codigo || '').toUpperCase().trim();
  const catsLimpias = categoriasDisponibles.filter((c) => !/^ac\.?$/i.test(c.trim()));

  if (t) {
    const exacta = catsLimpias.find((c) => normalizarTexto(c) === t);
    if (exacta) return exacta;
  }

  if (
    /^AC\d/.test(cod) ||
    /\b(accesorio|alfombra|alarma|tapete|weather|forro|plumilla|limpiaparabrisas|ambientador|emblema|antena|espejo|retrovisor|funda|portaplaca|tapa valvula|cinta|calcomania|manilla|parabrisas)\b/.test(
      t
    )
  ) {
    return catsLimpias.find((c) => /accesor/i.test(c)) || 'Accesorios';
  }

  if (/\b(moto|bera|empire|keeway|sbr|horse|ek|tx|dt|gn125|en125|casco|cadena moto|pinon|catalina)\b/.test(t)) {
    return catsLimpias.find((c) => /moto/i.test(c)) || 'Partes de Motos';
  }
  if (/\b(aceite|lubricante|refrigerante|coolant|liga|limpiador|aditivo|grasa|spray|silicon|wd40|10w|15w|20w|5w|sae|dot3|dot4|atf|quimico|filtro)\b/.test(t)) {
    return catsLimpias.find((c) => /quimic|lubric|filtro/i.test(c)) || 'Productos Químicos';
  }
  if (
    /^PE\d/.test(cod) ||
    /\b(bujia|bobina|alternador|arranque|sensor|fusible|rele|relay|bombillo|led|faro|bateria|cable bujia|switch|electroventilador|regulador|estator|cdi|electric|corneta|pito)\b/.test(
      t
    )
  ) {
    return catsLimpias.find((c) => /electr/i.test(c)) || 'Partes Eléctricas';
  }
  if (/\b(pastilla|banda freno|disco freno|amortiguador|meseta|terminal|rotula|munon|buje|espiral|freno|suspension|tripode|punta tripoide|cubo de rueda)\b/.test(t)) {
    return catsLimpias.find((c) => /freno|suspens|mecan/i.test(c)) || 'Frenos y Suspensión';
  }
  if (
    /^PM\d/.test(cod) ||
    /\b(correa|empaque|empacadura|piston|anillo|valvula|bomba agua|bomba gasolina|termostato|radiador|estopera|rolinera|rodamiento|kit tiempo|tensor|clutch|croche|mecan)\b/.test(
      t
    )
  ) {
    return catsLimpias.find((c) => /mecan|carro/i.test(c)) || 'Partes Mecánicas';
  }

  return catsLimpias.find((c) => /carro/i.test(c)) || catsLimpias[0] || 'Partes de Carros';
}

export function detectarUnidadPorTexto(texto, textoProducto = '') {
  const crudo = normalizarTexto(texto || textoProducto);
  if (!crudo) return 'Unidad';
  if (/\b(galon|gal|gln)\b/.test(crudo)) return 'Galón';
  if (/\b(\d+\s*ml|mililitro)\b/.test(crudo)) return 'ml';
  if (/\b(\d+\s*l\b|litro|1lt|lt\b|lts\b)\b/.test(crudo)) return 'L';
  if (/\b(kit|juego|set)\b/.test(crudo)) return 'Juego / Kit';
  if (/\b(par|pares)\b/.test(crudo)) return 'Par';
  if (/\b(caja|box)\b/.test(crudo)) return 'Caja';
  if (/\b(spray|aerosol)\b/.test(crudo)) return 'Spray';
  if (/\b(pieza|pza|pz)\b/.test(crudo)) return 'Pieza';
  if (/\b(metro|mts|mt)\b/.test(crudo)) return 'Metro';
  if (/\b(rollo)\b/.test(crudo)) return 'Rollo';
  if (/\b(kg|kilo)\b/.test(crudo)) return 'kg';
  return texto?.trim() || 'Unidad';
}

function puntuarEncabezado(celda, campoKey) {
  const norm = normalizarTexto(celda);
  if (!norm) return 0;
  const aliases = ALIAS_COLUMNAS[campoKey] || [];
  if (aliases.includes(norm)) return 100;
  for (const a of aliases) {
    if (norm === a) return 100;
    if (norm.includes(a) && a.length >= 3) return 75;
    if (a.includes(norm) && norm.length >= 3) return 50;
  }
  return 0;
}

export function autoDetectarMapeo(encabezados) {
  const mapeo = {};
  const usadas = new Set();

  const ordenCampos = [
    'codigo_interno',
    'referencia',
    'nombre',
    'marca',
    'precio',
    'stock',
    'categoria',
    'unidad_medida',
    'vehiculos_compatibles',
    'ubicacion',
    'descripcion',
    'stock_minimo',
    'foto_url',
  ];

  for (const campo of ordenCampos) {
    let mejorIdx = -1;
    let mejorPuntaje = 0;

    encabezados.forEach((h, idx) => {
      if (usadas.has(idx)) return;
      const p = puntuarEncabezado(h, campo);
      if (p > mejorPuntaje) {
        mejorPuntaje = p;
        mejorIdx = idx;
      }
    });

    if (mejorIdx !== -1 && mejorPuntaje >= 50) {
      mapeo[campo] = mejorIdx;
      usadas.add(mejorIdx);
    } else {
      mapeo[campo] = -1;
    }
  }

  if (mapeo.nombre === -1 && mapeo.descripcion !== -1) {
    mapeo.nombre = mapeo.descripcion;
    mapeo.descripcion = -1;
  }

  return mapeo;
}

// ============================================================================
// FUSIÓN DE MÚLTIPLES ARCHIVOS Y CRUCE CONTRA INVENTARIO EXISTENTE
// ============================================================================
export function fusionarLotesProductos(listaBase = [], listaNueva = []) {
  const resultado = (listaBase || []).map((it) => limpiarProductoExtraido(it));
  const idxPorCodigo = new Map();
  const idxPorRef = new Map();
  const idxPorNombre = new Map();

  const registrarIndices = (item, idx) => {
    const cod = normalizarCodigoClave(item.codigo_interno);
    const ref = normalizarCodigoClave(item.referencia);
    const nom = normalizarTexto(item.nombre);
    if (cod && !/^PDF-P\d+/i.test(cod) && !idxPorCodigo.has(cod)) idxPorCodigo.set(cod, idx);
    if (ref && ref.length >= 4 && !idxPorRef.has(ref)) idxPorRef.set(ref, idx);
    if (nom && nom.length >= 6 && !idxPorNombre.has(nom)) idxPorNombre.set(nom, idx);
  };

  resultado.forEach(registrarIndices);

  for (const rawNuevo of listaNueva || []) {
    const nuevo = limpiarProductoExtraido(rawNuevo);
    const cod = normalizarCodigoClave(nuevo.codigo_interno);
    const ref = normalizarCodigoClave(nuevo.referencia);
    const nom = normalizarTexto(nuevo.nombre);

    let matchIdx = -1;
    if (cod && !/^PDF-P\d+/i.test(cod) && idxPorCodigo.has(cod)) {
      matchIdx = idxPorCodigo.get(cod);
    } else if (ref && ref.length >= 4 && idxPorRef.has(ref)) {
      matchIdx = idxPorRef.get(ref);
    } else if (cod && cod.length >= 4 && idxPorRef.has(cod)) {
      matchIdx = idxPorRef.get(cod);
    } else if (ref && ref.length >= 4 && idxPorCodigo.has(ref)) {
      matchIdx = idxPorCodigo.get(ref);
    } else if (nom && nom.length >= 6 && idxPorNombre.has(nom)) {
      matchIdx = idxPorNombre.get(nom);
    }

    if (matchIdx === -1) {
      const idx = resultado.length;
      resultado.push(nuevo);
      registrarIndices(nuevo, idx);
    } else {
      const actual = resultado[matchIdx];
      const nuevoTraeStock = Boolean(nuevo.stockDetectado) || Number(nuevo.stock || 0) > 0;

      const scoreActual = puntajeCalidadNombre(actual.nombre, actual.codigo_interno, actual.referencia);
      const scoreNuevo = puntajeCalidadNombre(nuevo.nombre, nuevo.codigo_interno, nuevo.referencia);
      const mejorNombre = scoreNuevo > scoreActual ? nuevo.nombre : actual.nombre;

      const mejorCodigo =
        actual.codigo_interno && !/^PDF-P\d+/i.test(actual.codigo_interno)
          ? actual.codigo_interno
          : nuevo.codigo_interno || actual.codigo_interno;

      const mejorRef =
        nuevo.referencia && (!actual.referencia || nuevo.referencia.length > actual.referencia.length)
          ? nuevo.referencia
          : actual.referencia || nuevo.referencia || '';

      const fusionado = limpiarProductoExtraido({
        ...actual,
        codigo_interno: mejorCodigo,
        referencia: mejorRef,
        nombre: mejorNombre,
        marca: nuevo.marca || actual.marca || '',
        categoria: actual.categoria || nuevo.categoria || 'Accesorios',
        unidad_medida:
          actual.unidad_medida && actual.unidad_medida !== 'Unidad'
            ? actual.unidad_medida
            : nuevo.unidad_medida || actual.unidad_medida || 'Unidad',
        precio: Number(nuevo.precio || 0) > 0 ? Number(nuevo.precio) : Number(actual.precio || 0),
        stock: nuevoTraeStock ? Math.max(0, parseInt(nuevo.stock || 0, 10) || 0) : actual.stock,
        stockDetectado: Boolean(actual.stockDetectado || nuevoTraeStock),
        vehiculos_compatibles: actual.vehiculos_compatibles || nuevo.vehiculos_compatibles || '',
        ubicacion: nuevo.ubicacion || actual.ubicacion || '',
        descripcion:
          actual.descripcion && !/^Importado de |^Foto extra/i.test(actual.descripcion)
            ? actual.descripcion
            : nuevo.descripcion || actual.descripcion || '',
        fotoFile: actual.fotoFile || nuevo.fotoFile || null,
        fotoPreview: actual.fotoPreview || nuevo.fotoPreview || '',
        foto_url: actual.foto_url || nuevo.foto_url || '',
        _combinadoDeArchivos: true,
      });

      resultado[matchIdx] = fusionado;
      registrarIndices(fusionado, matchIdx);
    }
  }

  return resultado.filter(esProductoValido);
}

export function cruzarConInventario(items = [], productosInventario = []) {
  const porCodigo = new Map();
  const porRef = new Map();
  const porNombre = new Map();

  for (const p of productosInventario || []) {
    const cod = normalizarCodigoClave(p.codigo_interno);
    const ref = normalizarCodigoClave(p.referencia);
    const nom = normalizarTexto(p.nombre);
    if (cod && !porCodigo.has(cod)) porCodigo.set(cod, p);
    if (ref && ref.length >= 4 && !porRef.has(ref)) porRef.set(ref, p);
    if (nom && nom.length >= 6 && !porNombre.has(nom)) porNombre.set(nom, p);
  }

  return (items || []).map((it) => {
    const cod = normalizarCodigoClave(it.codigo_interno);
    const ref = normalizarCodigoClave(it.referencia);
    const nom = normalizarTexto(it.nombre);

    let match = null;
    let matchPor = '';

    if (cod && !/^PDF-P\d+/i.test(cod) && porCodigo.has(cod)) {
      match = porCodigo.get(cod);
      matchPor = 'código';
    } else if (ref && ref.length >= 4 && porRef.has(ref)) {
      match = porRef.get(ref);
      matchPor = 'referencia';
    } else if (cod && cod.length >= 4 && porRef.has(cod)) {
      match = porRef.get(cod);
      matchPor = 'referencia';
    } else if (ref && ref.length >= 4 && porCodigo.has(ref)) {
      match = porCodigo.get(ref);
      matchPor = 'código';
    } else if (nom && nom.length >= 6 && porNombre.has(nom)) {
      match = porNombre.get(nom);
      matchPor = 'nombre';
    }

    if (!match) {
      return {
        ...it,
        _productoExistenteId: null,
        _stockActual: null,
        _precioActual: null,
        _tieneFotoActual: false,
        _nombreActual: '',
        _matchPor: '',
      };
    }

    return {
      ...it,
      _productoExistenteId: match.id,
      _stockActual: Number(match.stock || 0),
      _precioActual: Number(match.precio || 0),
      _tieneFotoActual: Boolean(match.foto_url),
      _nombreActual: match.nombre || '',
      _matchPor: matchPor,
    };
  });
}

function resolverRutaZip(baseArchivo, targetRelativo) {
  if (!targetRelativo) return '';
  if (targetRelativo.startsWith('/')) return targetRelativo.slice(1);
  const partesBase = baseArchivo.split('/').slice(0, -1);
  const partesTarget = targetRelativo.split('/');
  for (const parte of partesTarget) {
    if (parte === '..') partesBase.pop();
    else if (parte !== '.' && parte !== '') partesBase.push(parte);
  }
  return partesBase.join('/');
}

function mimePorExtension(ruta) {
  const ext = (ruta.split('.').pop() || '').toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

// ============================================================================
// EXCEL: EXTRAER IMÁGENES INCRUSTADAS POR FILA
// ============================================================================
async function extraerImagenesDeXlsx(arrayBuffer, onProgreso) {
  const imagenesPorFila = {};
  const imagenesSueltas = [];

  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const parser = new DOMParser();

    const archivosRelsHojas = Object.keys(zip.files)
      .filter((f) => /^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/i.test(f))
      .sort();

    let drawingPath = null;
    for (const relPath of archivosRelsHojas) {
      const xmlStr = await zip.file(relPath).async('string');
      const doc = parser.parseFromString(xmlStr, 'application/xml');
      const rels = Array.from(doc.getElementsByTagNameNS('*', 'Relationship'));
      const relDrawing = rels.find((r) =>
        (r.getAttribute('Type') || '').toLowerCase().includes('drawing')
      );
      if (relDrawing) {
        const sheetXmlPath = relPath.replace('_rels/', '').replace('.rels', '');
        drawingPath = resolverRutaZip(sheetXmlPath, relDrawing.getAttribute('Target'));
        break;
      }
    }

    if (drawingPath && zip.file(drawingPath)) {
      if (onProgreso) {
        onProgreso({ texto: 'Extrayendo fotos incrustadas del Excel...', actual: 50, total: 100 });
      }
      const drawingParts = drawingPath.split('/');
      const drawingFileName = drawingParts.pop();
      const drawingRelPath = `${drawingParts.join('/')}/_rels/${drawingFileName}.rels`;

      const ridToMedia = {};
      if (zip.file(drawingRelPath)) {
        const relXml = await zip.file(drawingRelPath).async('string');
        const relDoc = parser.parseFromString(relXml, 'application/xml');
        const rels = Array.from(relDoc.getElementsByTagNameNS('*', 'Relationship'));
        for (const r of rels) {
          const id = r.getAttribute('Id');
          const target = r.getAttribute('Target');
          if (id && target) {
            ridToMedia[id] = resolverRutaZip(drawingPath, target);
          }
        }
      }

      const drawXml = await zip.file(drawingPath).async('string');
      const drawDoc = parser.parseFromString(drawXml, 'application/xml');
      const anchors = [
        ...Array.from(drawDoc.getElementsByTagNameNS('*', 'twoCellAnchor')),
        ...Array.from(drawDoc.getElementsByTagNameNS('*', 'oneCellAnchor')),
      ];

      let contador = 0;
      for (const anchor of anchors) {
        const fromEl = anchor.getElementsByTagNameNS('*', 'from')[0];
        const rowEl = fromEl?.getElementsByTagNameNS('*', 'row')[0];
        const toEl = anchor.getElementsByTagNameNS('*', 'to')[0];
        const toRowEl = toEl?.getElementsByTagNameNS('*', 'row')[0];

        const blipEl = anchor.getElementsByTagNameNS('*', 'blip')[0];
        if (!rowEl || !blipEl) continue;

        const rId =
          blipEl.getAttribute('r:embed') ||
          blipEl.getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'embed'
          ) ||
          blipEl.getAttribute('embed');

        const mediaPath = ridToMedia[rId];
        if (!mediaPath || !zip.file(mediaPath)) continue;

        const fromRow = parseInt(rowEl.textContent, 10);
        const toRow = toRowEl ? parseInt(toRowEl.textContent, 10) : fromRow;
        const filaDestino = toRow > fromRow + 1 ? Math.round((fromRow + toRow) / 2) : fromRow;

        const blobRaw = await zip.file(mediaPath).async('blob');
        const mime = mimePorExtension(mediaPath);
        const ext = (mediaPath.split('.').pop() || 'jpg').toLowerCase();
        const file = new File([blobRaw], `excel_row_${filaDestino}_${++contador}.${ext}`, {
          type: mime,
        });
        const previewUrl = URL.createObjectURL(file);

        if (!imagenesPorFila[filaDestino]) {
          imagenesPorFila[filaDestino] = { file, previewUrl };
        } else if (!imagenesPorFila[fromRow]) {
          imagenesPorFila[fromRow] = { file, previewUrl };
        }
        imagenesSueltas.push({ fila: filaDestino, file, previewUrl });
      }
    } else {
      const mediaFiles = Object.keys(zip.files)
        .filter((f) => /^xl\/media\/image\d+\.(png|jpe?g|webp|gif)$/i.test(f))
        .sort((a, b) => {
          const na = parseInt(a.replace(/\D/g, ''), 10) || 0;
          const nb = parseInt(b.replace(/\D/g, ''), 10) || 0;
          return na - nb;
        });

      for (let i = 0; i < mediaFiles.length; i++) {
        const mediaPath = mediaFiles[i];
        const blobRaw = await zip.file(mediaPath).async('blob');
        const mime = mimePorExtension(mediaPath);
        const ext = (mediaPath.split('.').pop() || 'jpg').toLowerCase();
        const file = new File([blobRaw], `excel_img_${i + 1}.${ext}`, { type: mime });
        imagenesSueltas.push({ fila: null, file, previewUrl: URL.createObjectURL(file) });
      }
    }
  } catch {
    // .csv o .xls binario antiguo sin contenedor zip
  }

  return { imagenesPorFila, imagenesSueltas };
}

export async function analizarCatalogoExcel(file, categoriasDisponibles = [], onProgreso) {
  if (onProgreso) {
    onProgreso({ texto: `Leyendo hojas de "${file.name}"...`, actual: 20, total: 100 });
  }
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const nombreHoja = wb.SheetNames[0];
  const hoja = wb.Sheets[nombreHoja];

  const matriz = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '' });
  if (!matriz || matriz.length === 0) {
    throw new Error('El archivo Excel está vacío.');
  }

  let filaHeaderIdx = 0;
  let mejorScoreHeader = -1;
  const limiteBusqueda = Math.min(12, matriz.length);

  for (let r = 0; r < limiteBusqueda; r++) {
    const fila = matriz[r] || [];
    const noVacias = fila.filter((c) => String(c || '').trim() !== '').length;
    if (noVacias < 2) continue;

    let score = 0;
    for (const celda of fila) {
      for (const campo of Object.keys(ALIAS_COLUMNAS)) {
        const p = puntuarEncabezado(celda, campo);
        if (p >= 50) {
          score += p;
          break;
        }
      }
    }
    if (score > mejorScoreHeader) {
      mejorScoreHeader = score;
      filaHeaderIdx = r;
    }
  }

  const encabezados = (matriz[filaHeaderIdx] || []).map(
    (c, idx) => String(c || '').trim() || `Columna ${idx + 1}`
  );
  const mapeoInicial = autoDetectarMapeo(encabezados);

  let imagenesPorFila = {};
  let imagenesSueltas = [];
  if (file.name.toLowerCase().endsWith('.xlsx')) {
    const resImg = await extraerImagenesDeXlsx(buffer, onProgreso);
    imagenesPorFila = resImg.imagenesPorFila;
    imagenesSueltas = resImg.imagenesSueltas;
  }

  const filasCrudas = [];
  for (let r = filaHeaderIdx + 1; r < matriz.length; r++) {
    const celdas = matriz[r] || [];
    const tieneContenido = celdas.some((c) => String(c || '').trim() !== '');
    if (!tieneContenido) continue;

    let img = imagenesPorFila[r] || null;
    if (!img && imagenesPorFila[r - 1] && r - 1 > filaHeaderIdx && !matriz[r - 1]?.some(Boolean)) {
      img = imagenesPorFila[r - 1];
    }

    filasCrudas.push({
      rowIndex: r,
      celdas,
      fotoFile: img?.file || null,
      fotoPreview: img?.previewUrl || '',
    });
  }

  if (
    Object.keys(imagenesPorFila).length === 0 &&
    imagenesSueltas.length > 0 &&
    filasCrudas.length > 0
  ) {
    filasCrudas.forEach((fila, idx) => {
      if (imagenesSueltas[idx]) {
        fila.fotoFile = imagenesSueltas[idx].file;
        fila.fotoPreview = imagenesSueltas[idx].previewUrl;
      }
    });
  }

  const productos = construirProductosDesdeFilas(filasCrudas, mapeoInicial, categoriasDisponibles);

  return {
    tipoArchivo: 'excel',
    nombreArchivo: file.name,
    encabezados,
    mapeoInicial,
    filasCrudas,
    productos,
    totalImagenesDetectadas: filasCrudas.filter((f) => f.fotoFile).length,
  };
}

export function construirProductosDesdeFilas(filasCrudas, mapeo, categoriasDisponibles = []) {
  const resultado = [];

  filasCrudas.forEach((fila, idx) => {
    const get = (campo) => {
      const col = mapeo[campo];
      if (col === undefined || col < 0) return '';
      return fila.celdas[col] ?? '';
    };

    const nombre = String(get('nombre') || '').trim();
    const codigo = String(get('codigo_interno') || '').trim().toUpperCase();
    const referencia = String(get('referencia') || '').trim().toUpperCase();
    if (!nombre && !codigo && !referencia) return;

    const marca = String(get('marca') || '').trim();
    const catCruda = String(get('categoria') || '').trim();
    const vehiculos = String(get('vehiculos_compatibles') || '').trim();
    const descripcion = String(get('descripcion') || '').trim();
    const unidadCruda = String(get('unidad_medida') || '').trim();
    const precio = Math.max(0, limpiarNumero(get('precio')));
    const stockRaw = get('stock');
    const stockDetectado = mapeo.stock >= 0 && String(stockRaw ?? '').trim() !== '';
    const stock = stockDetectado ? Math.max(0, Math.round(limpiarNumero(stockRaw))) : 0;
    const stockMinRaw = limpiarNumero(get('stock_minimo'));
    const stock_minimo = stockMinRaw > 0 ? Math.round(stockMinRaw) : 5;
    const ubicacion = String(get('ubicacion') || '').trim();
    const fotoUrlExterna = String(get('foto_url') || '').trim();

    const categoria = detectarCategoriaPorTexto(
      catCruda || `${nombre} ${descripcion} ${vehiculos}`,
      categoriasDisponibles,
      codigo
    );
    const unidad_medida = detectarUnidadPorTexto(unidadCruda, `${nombre} ${descripcion}`);

    const limpio = limpiarProductoExtraido({
      _tempId: `imp_${idx}_${fila.rowIndex}_${Date.now()}`,
      seleccionado: true,
      codigo_interno: codigo,
      nombre: nombre || referencia || codigo,
      referencia,
      marca,
      categoria,
      unidad_medida,
      precio,
      stock,
      stockDetectado,
      stockModificado: false,
      stock_minimo,
      vehiculos_compatibles: vehiculos,
      ubicacion,
      descripcion,
      fotoFile: fila.fotoFile || null,
      fotoPreview: fila.fotoPreview || (fotoUrlExterna.startsWith('http') ? fotoUrlExterna : ''),
      foto_url: fotoUrlExterna.startsWith('http') ? fotoUrlExterna : '',
    });

    if (esProductoValido(limpio)) {
      resultado.push(limpio);
    }
  });

  return resultado;
}

// ============================================================================
// PDF: EXTRACCIÓN NATIVA SIN PÉRDIDA (PNG <= 600px / JPEG 96%) + RESPALDO 4.0x
// ============================================================================
async function cerrarPdfSeguro(pdf, loadingTask) {
  try {
    if (pdf && typeof pdf.destroy === 'function') {
      await pdf.destroy();
    } else if (loadingTask && typeof loadingTask.destroy === 'function') {
      await loadingTask.destroy();
    } else if (pdf && typeof pdf.cleanup === 'function') {
      await pdf.cleanup();
    }
  } catch {
    // ignorar error al liberar recursos del PDF
  }
}

export async function inspeccionarPdf(file) {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  await cerrarPdfSeguro(pdf, loadingTask);
  return { numPages };
}

function multiplicarMatrices(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function aplicarMatrizPunto(m, x, y) {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function esImagenEnBlanco(ctx, w, h) {
  try {
    const pasoX = Math.max(1, Math.floor(w / 10));
    const pasoY = Math.max(1, Math.floor(h / 10));
    const data = ctx.getImageData(0, 0, w, h).data;
    const muestras = [];

    for (let y = pasoY; y < h - pasoY; y += pasoY) {
      for (let x = pasoX; x < w - pasoX; x += pasoX) {
        const idx = (y * w + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        muestras.push(lum);
      }
    }
    if (muestras.length < 4) return false;
    const promedio = muestras.reduce((a, b) => a + b, 0) / muestras.length;
    const varianza =
      muestras.reduce((acc, v) => acc + (v - promedio) * (v - promedio), 0) / muestras.length;
    return varianza < 14;
  } catch {
    return false;
  }
}

async function guardarCanvasAltaCalidad(canvas, nombreBase) {
  const maxDim = Math.max(canvas.width, canvas.height);
  // PNG sin pérdida para imágenes <= 600px (evita el pixelado por doble compresión JPEG)
  // JPEG 96% para fotos grandes > 600px para mantener nitidez con peso controlado
  const usarPng = maxDim <= 600;
  const mime = usarPng ? 'image/png' : 'image/jpeg';
  const ext = usarPng ? 'png' : 'jpg';

  const blob = await new Promise((resolve) =>
    usarPng ? canvas.toBlob(resolve, 'image/png') : canvas.toBlob(resolve, 'image/jpeg', 0.96)
  );
  if (!blob || blob.size < 600) return null;

  const nombreFinal = `${nombreBase.replace(/\.[a-z0-9]+$/i, '')}.${ext}`;
  const file = new File([blob], nombreFinal, { type: mime });
  return {
    file,
    previewUrl: URL.createObjectURL(file),
    width: canvas.width,
    height: canvas.height,
  };
}

function obtenerObjetoImagenPdfAsync(pagina, imgName) {
  if (!imgName || typeof imgName !== 'string') return Promise.resolve(null);
  const stores = imgName.startsWith('g_')
    ? [pagina.commonObjs, pagina.objs]
    : [pagina.objs, pagina.commonObjs];

  for (const store of stores) {
    if (!store) continue;
    try {
      if (typeof store.has === 'function' && store.has(imgName)) {
        const val = store.get(imgName);
        if (val) return Promise.resolve(val);
      }
    } catch {
      // continuar con el siguiente almacén
    }
  }

  return new Promise((resolve) => {
    let terminado = false;
    const timer = setTimeout(() => {
      if (!terminado) {
        terminado = true;
        resolve(null);
      }
    }, 200);

    try {
      const store = imgName.startsWith('g_') ? pagina.commonObjs : pagina.objs;
      if (store && typeof store.get === 'function') {
        store.get(imgName, (obj) => {
          if (!terminado) {
            terminado = true;
            clearTimeout(timer);
            resolve(obj || null);
          }
        });
      } else {
        clearTimeout(timer);
        resolve(null);
      }
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

// Extrae la imagen original exacta incrustada en el PDF sin pasar por recorte de página
async function extraerImagenNativaPdf(pagina, caja, nombreBase) {
  if (caja.rotada) return null;

  const imgObj = caja.inlineImg || (await obtenerObjetoImagenPdfAsync(pagina, caja.imgName));
  if (!imgObj) return null;

  const fuenteDirecta =
    (imgObj.bitmap && imgObj.bitmap.width > 0 ? imgObj.bitmap : null) ||
    (typeof ImageBitmap !== 'undefined' && imgObj instanceof ImageBitmap && imgObj.width > 0
      ? imgObj
      : null) ||
    (typeof HTMLImageElement !== 'undefined' && imgObj instanceof HTMLImageElement ? imgObj : null) ||
    (typeof HTMLCanvasElement !== 'undefined' && imgObj instanceof HTMLCanvasElement ? imgObj : null);

  const srcW = fuenteDirecta?.width || imgObj.width || 0;
  const srcH = fuenteDirecta?.height || imgObj.height || 0;

  if (srcW < 36 || srcH < 36) return null;

  // Verificar relación de aspecto coherente
  const ratioNat = srcW / srcH;
  const ratioBox = caja.w / caja.h;
  if (ratioNat / ratioBox > 2.4 || ratioBox / ratioNat > 2.4) return null;

  // Conservar resolución nativa exacta (solo limitar fotos gigantes > 1600px)
  const escala = Math.min(1, 1600 / Math.max(srcW, srcH));
  const tw = Math.max(32, Math.round(srcW * escala));
  const th = Math.max(32, Math.round(srcH * escala));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = tw;
  tempCanvas.height = th;
  const ctx = tempCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);

  // Corregir orientación si la imagen viene volteada horizontal o verticalmente en el PDF
  if (caja.flipX || caja.flipY) {
    ctx.save();
    ctx.translate(caja.flipX ? tw : 0, caja.flipY ? th : 0);
    ctx.scale(caja.flipX ? -1 : 1, caja.flipY ? -1 : 1);
  }

  let rawCanvas = null;

  try {
    if (fuenteDirecta) {
      ctx.drawImage(fuenteDirecta, 0, 0, tw, th);
    } else if (imgObj.data && imgObj.data.length > 0 && imgObj.kind !== 1) {
      const totalPx = srcW * srcH;
      const src = imgObj.data;
      rawCanvas = document.createElement('canvas');
      rawCanvas.width = srcW;
      rawCanvas.height = srcH;
      const rawCtx = rawCanvas.getContext('2d');
      const imageData = rawCtx.createImageData(srcW, srcH);
      const dst = imageData.data;

      if (src.length === totalPx * 4) {
        dst.set(src);
      } else if (src.length === totalPx * 3) {
        for (let s = 0, d = 0; s < src.length; s += 3, d += 4) {
          dst[d] = src[s];
          dst[d + 1] = src[s + 1];
          dst[d + 2] = src[s + 2];
          dst[d + 3] = 255;
        }
      } else if (src.length === totalPx) {
        for (let s = 0, d = 0; s < src.length; s += 1, d += 4) {
          const v = src[s];
          dst[d] = v;
          dst[d + 1] = v;
          dst[d + 2] = v;
          dst[d + 3] = 255;
        }
      } else {
        return null;
      }

      rawCtx.putImageData(imageData, 0, 0);
      ctx.drawImage(rawCanvas, 0, 0, tw, th);
    } else {
      return null;
    }

    if (caja.flipX || caja.flipY) ctx.restore();
    if (esImagenEnBlanco(ctx, tw, th)) return null;

    const guardado = await guardarCanvasAltaCalidad(tempCanvas, nombreBase);
    if (!guardado) return null;
    return { ...guardado, origenFoto: 'nativa' };
  } catch {
    return null;
  } finally {
    tempCanvas.width = 0;
    tempCanvas.height = 0;
    if (rawCanvas) {
      rawCanvas.width = 0;
      rawCanvas.height = 0;
    }
  }
}

async function recortarCajaDeCanvas(offCanvas, box, nombreBase, factorEscala = 1) {
  const sx = Math.max(0, Math.floor(box.minX * factorEscala));
  const sy = Math.max(0, Math.floor(box.minY * factorEscala));
  const ex = Math.min(offCanvas.width, Math.ceil(box.maxX * factorEscala));
  const ey = Math.min(offCanvas.height, Math.ceil(box.maxY * factorEscala));
  const sw = ex - sx;
  const sh = ey - sy;

  if (sw < 28 || sh < 28) return null;

  const escala = Math.min(1, 1600 / Math.max(sw, sh));
  const tw = Math.max(24, Math.round(sw * escala));
  const th = Math.max(24, Math.round(sh * escala));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = tw;
  tempCanvas.height = th;
  const ctx = tempCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(offCanvas, sx, sy, sw, sh, 0, 0, tw, th);

  if (esImagenEnBlanco(ctx, tw, th)) {
    tempCanvas.width = 0;
    tempCanvas.height = 0;
    return null;
  }

  try {
    const guardado = await guardarCanvasAltaCalidad(tempCanvas, nombreBase);
    if (!guardado) return null;
    return { ...guardado, origenFoto: 'hd4x' };
  } finally {
    tempCanvas.width = 0;
    tempCanvas.height = 0;
  }
}

function calcularSolapamiento(a, b) {
  const ix1 = Math.max(a.minX, b.minX);
  const iy1 = Math.max(a.minY, b.minY);
  const ix2 = Math.min(a.maxX, b.maxX);
  const iy2 = Math.min(a.maxY, b.maxY);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = (a.maxX - a.minX) * (a.maxY - a.minY);
  const areaB = (b.maxX - b.minX) * (b.maxY - b.minY);
  return inter / Math.min(areaA, areaB);
}

async function detectarCajasImagenPaginaPdf(pagina, viewport) {
  const opList = await pagina.getOperatorList();
  const OPS = pdfjsLib.OPS;
  let ctm = [1, 0, 0, 1, 0, 0];
  const pila = [];
  const cajas = [];

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (fn === OPS.save) {
      pila.push([...ctm]);
    } else if (fn === OPS.restore) {
      if (pila.length > 0) ctm = pila.pop();
    } else if (fn === OPS.transform) {
      if (Array.isArray(args) && args.length === 6) {
        ctm = multiplicarMatrices(ctm, args);
      }
    } else if (OPS.paintFormXObjectBegin && fn === OPS.paintFormXObjectBegin) {
      pila.push([...ctm]);
      if (Array.isArray(args?.[0]) && args[0].length === 6) {
        ctm = multiplicarMatrices(ctm, args[0]);
      }
    } else if (OPS.paintFormXObjectEnd && fn === OPS.paintFormXObjectEnd) {
      if (pila.length > 0) ctm = pila.pop();
    } else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageXObjectRepeat ||
      (OPS.paintJpegXObject && fn === OPS.paintJpegXObject)
    ) {
      const matCanvas = multiplicarMatrices(viewport.transform, ctm);
      const p0 = aplicarMatrizPunto(matCanvas, 0, 0);
      const p1 = aplicarMatrizPunto(matCanvas, 1, 0);
      const p2 = aplicarMatrizPunto(matCanvas, 0, 1);
      const p3 = aplicarMatrizPunto(matCanvas, 1, 1);

      const minX = Math.min(p0.x, p1.x, p2.x, p3.x);
      const maxX = Math.max(p0.x, p1.x, p2.x, p3.x);
      const minY = Math.min(p0.y, p1.y, p2.y, p3.y);
      const maxY = Math.max(p0.y, p1.y, p2.y, p3.y);
      const w = maxX - minX;
      const h = maxY - minY;

      if (w < 34 || h < 34) continue;
      if (w > viewport.width * 0.78 && h > viewport.height * 0.78) continue;
      const ratio = w / h;
      if (ratio > 5.5 || ratio < 1 / 5.5) continue;

      const rotada = Math.abs(matCanvas[1]) > 0.05 || Math.abs(matCanvas[2]) > 0.05;
      const flipX = matCanvas[0] < 0;
      const flipY = matCanvas[3] > 0;

      const nuevaCaja = {
        minX,
        maxX,
        minY,
        maxY,
        w,
        h,
        xCenter: (minX + maxX) / 2,
        yCenter: (minY + maxY) / 2,
        imgName: typeof args?.[0] === 'string' ? args[0] : null,
        inlineImg:
          fn === OPS.paintInlineImageXObject && args?.[0] && typeof args[0] === 'object'
            ? args[0]
            : null,
        rotada,
        flipX,
        flipY,
      };

      const duplicada = cajas.find((c) => calcularSolapamiento(c, nuevaCaja) > 0.65);
      if (duplicada) {
        if (w * h > duplicada.w * duplicada.h) {
          Object.assign(duplicada, nuevaCaja);
        }
      } else {
        cajas.push(nuevaCaja);
      }
    }
  }

  cajas.sort((a, b) => {
    if (Math.abs(a.yCenter - b.yCenter) > Math.min(a.h, b.h) * 0.45) {
      return a.yCenter - b.yCenter;
    }
    return a.xCenter - b.xCenter;
  });

  return cajas;
}

function esLayoutCuadricula(imagenes) {
  if (imagenes.length < 2) return false;
  let paresEnMismaFila = 0;
  for (let i = 0; i < imagenes.length; i++) {
    for (let j = i + 1; j < imagenes.length; j++) {
      const a = imagenes[i];
      const b = imagenes[j];
      const mismaFila = Math.abs(a.yCenter - b.yCenter) < Math.max(a.h, b.h) * 0.65;
      const separadosX = Math.abs(a.xCenter - b.xCenter) > Math.min(a.w, b.w) * 0.8;
      const tamanoSimilar =
        Math.max(a.w, b.w) / Math.min(a.w, b.w) < 2.2 &&
        Math.max(a.h, b.h) / Math.min(a.h, b.h) < 2.2;
      if (mismaFila && separadosX && tamanoSimilar) {
        paresEnMismaFila += 1;
      }
    }
  }
  return paresEnMismaFila >= 1;
}

function asignarTextosATarjetasCuadricula(imagenesPag, itemsTexto, viewport) {
  const textosPorTarjeta = imagenesPag.map(() => []);
  if (imagenesPag.length === 0) return textosPorTarjeta;

  const filasImg = [];
  imagenesPag.forEach((img, origIdx) => {
    const filaMatch = filasImg.find(
      (f) => Math.abs(f.yRef - img.yCenter) < Math.max(f.hRef, img.h) * 0.65
    );
    if (filaMatch) {
      filaMatch.cards.push({ img, origIdx });
      filaMatch.minY = Math.min(filaMatch.minY, img.minY);
      filaMatch.maxY = Math.max(filaMatch.maxY, img.maxY);
    } else {
      filasImg.push({
        yRef: img.yCenter,
        hRef: img.h,
        minY: img.minY,
        maxY: img.maxY,
        cards: [{ img, origIdx }],
      });
    }
  });

  filasImg.sort((a, b) => a.minY - b.minY);
  filasImg.forEach((f) => f.cards.sort((a, b) => a.img.xCenter - b.img.xCenter));

  const margenArribaPrimera = 32;

  const bandas = filasImg.map((f, rIdx) => {
    const prev = rIdx > 0 ? filasImg[rIdx - 1] : null;
    const next = rIdx < filasImg.length - 1 ? filasImg[rIdx + 1] : null;

    const top = prev
      ? Math.max(prev.maxY + 4, f.minY - 26)
      : Math.max(viewport.height * 0.06, f.minY - margenArribaPrimera);

    const bottom = next
      ? Math.max(f.maxY + 8, next.minY - 26)
      : viewport.height * 0.96;

    return { top, bottom, cards: f.cards };
  });

  for (const it of itemsTexto) {
    if (it.y > viewport.height * 0.95 && /^\d{1,4}$/.test(it.str)) continue;

    let banda = bandas.find((b) => it.y >= b.top && it.y <= b.bottom);
    if (!banda) {
      let mejorDist = 90;
      for (const b of bandas) {
        const d = it.y < b.top ? b.top - it.y : it.y - b.bottom;
        if (d < mejorDist) {
          mejorDist = d;
          banda = b;
        }
      }
    }
    if (!banda) continue;

    const xCentroTexto = it.x + Math.min(it.w, 60) * 0.25;
    let elegida = banda.cards[0];

    for (let c = 0; c < banda.cards.length; c++) {
      const actual = banda.cards[c];
      const izq =
        c === 0
          ? -Infinity
          : (banda.cards[c - 1].img.maxX + actual.img.minX) / 2;
      const der =
        c === banda.cards.length - 1
          ? Infinity
          : (actual.img.maxX + banda.cards[c + 1].img.minX) / 2;

      if (xCentroTexto >= izq && xCentroTexto <= der) {
        elegida = actual;
        break;
      }
    }

    textosPorTarjeta[elegida.origIdx].push(it);
  }

  return textosPorTarjeta;
}

function extraerItemsTextoCanvas(textContent, viewport) {
  return (textContent.items || [])
    .filter((it) => String(it.str || '').trim() !== '')
    .map((it) => {
      const pt = aplicarMatrizPunto(viewport.transform, it.transform[4], it.transform[5]);
      return {
        str: String(it.str).trim(),
        x: pt.x,
        y: pt.y,
        w: Math.max(8, (it.width || 0) * viewport.scale),
      };
    });
}

function agruparItemsEnFilasCanvas(items, toleranciaY = 7) {
  const ordenados = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const filas = [];

  for (const it of ordenados) {
    const ultima = filas[filas.length - 1];
    if (ultima && Math.abs(ultima.y - it.y) <= toleranciaY) {
      ultima.items.push(it);
    } else {
      filas.push({ y: it.y, items: [it] });
    }
  }

  return filas.map((l) => {
    l.items.sort((a, b) => a.x - b.x);
    return {
      y: l.y,
      x: l.items[0]?.x || 0,
      items: l.items,
      texto: l.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(),
    };
  });
}

function agruparTokensEncabezadoProd(items) {
  const grupos = [];
  for (const it of items) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && it.x - ultimo.xFin <= 14) {
      ultimo.str = `${ultimo.str} ${it.str}`.replace(/\s+/g, ' ').trim();
      ultimo.xFin = Math.max(ultimo.xFin, it.x + it.w);
    } else {
      grupos.push({
        str: it.str,
        x: it.x,
        xFin: it.x + it.w,
      });
    }
  }
  return grupos;
}

function identificarColumnaProductoPdf(textoToken) {
  const norm = normalizarTexto(textoToken);
  if (!norm) return null;
  if (/^(c[oó]digo|cod\.?|cod\s+art|cod\s+prod|sku|item|clave)$/.test(norm)) return 'codigo_interno';
  if (/^(descripci[oó]n|producto|art[ií]culo|nombre|repuesto|detalle|mercanc[ií]a)/.test(norm)) {
    return 'nombre';
  }
  if (/^(referencia|ref\.?|oem|nro\.?\s*parte|modelo)/.test(norm)) return 'referencia';
  if (/^(marca|fabricante|brand)/.test(norm)) return 'marca';
  if (/^(categor[ií]a|grupo|l[ií]nea|departamento|rubro|familia)/.test(norm)) return 'categoria';
  if (/^(unidad|u\/m|um|medida|empaque|presentaci[oó]n)/.test(norm)) return 'unidad_medida';
  if (/^(existencia|existencias|exist\.?|stock|cant\.?|cantidad|disponible|disp\.?|saldo|actual|inventario)/.test(norm)) {
    return 'stock';
  }
  if (/^(precio|pvp|usd|divisa|precio\s*\$|precio\s*usd|precio\s*\d|valor|costo|unitario|lista|desc)/.test(norm)) {
    return 'precio';
  }
  if (/^(ubicaci[oó]n|estante|almac[eé]n|dep[oó]sito)/.test(norm)) return 'ubicacion';
  if (/^(foto|imagen|img)$/.test(norm)) return 'foto';
  if (/^(bulto|caja|iva|imp|impuesto|clase|estatus|tipo|moneda|bs)$/.test(norm)) return 'ignorar';
  return null;
}

function detectarTablaInventarioPdf(filas) {
  for (let idx = 0; idx < Math.min(22, filas.length); idx++) {
    const fila = filas[idx];
    const tokens = agruparTokensEncabezadoProd(fila.items);
    const columnas = [];
    const usadas = new Set();
    let cantPrecios = 0;

    for (const tok of tokens) {
      let key = identificarColumnaProductoPdf(tok.str);
      if (key === 'precio') {
        cantPrecios += 1;
        key = cantPrecios === 1 ? 'precio' : `precio_${cantPrecios}`;
      } else if (key === 'ignorar') {
        key = `ignorar_${columnas.length}`;
      } else if (!key && columnas.length > 0 && tok.str.length >= 2) {
        key = `extra_${columnas.length}`;
      }

      if (key && !usadas.has(key)) {
        usadas.add(key);
        columnas.push({
          key,
          x: tok.x,
          xFin: tok.xFin,
          esNumerica: key === 'stock' || key.startsWith('precio'),
          label: tok.str,
        });
      }
    }

    const reconocidas = columnas.filter(
      (c) => !c.key.startsWith('extra_') && !c.key.startsWith('ignorar_')
    ).length;
    const tieneIdentificador = usadas.has('codigo_interno') || usadas.has('nombre');
    const tieneDato = usadas.has('stock') || usadas.has('precio') || usadas.has('nombre');

    if (reconocidas >= 3 && tieneIdentificador && tieneDato) {
      columnas.sort((a, b) => a.x - b.x);
      return { headerIdx: idx, headerY: fila.y, columnas };
    }
  }
  return null;
}

function asignarItemColumnaProd(item, columnas) {
  const itemX = item.x;
  const itemMid = item.x + item.w * 0.5;
  const esNumeroPuro = /^[\s$Bs]*\d{1,6}(?:[.,]\d{1,2})?[\s$%]*$/.test(item.str);

  for (let i = 0; i < columnas.length; i++) {
    const col = columnas[i];
    const next = columnas[i + 1];

    if (!next) return col.key;

    if (next.esNumerica && esNumeroPuro) {
      const limiteNum = Math.min(next.x - 12, (col.xFin + next.x) / 2);
      if (itemMid >= limiteNum) continue;
    }

    const corte = next.esNumerica
      ? Math.max(col.xFin + 6, next.x - 14)
      : next.x - 8;

    if (itemX < corte) {
      return col.key;
    }
  }

  return columnas[columnas.length - 1].key;
}

function esFilaRuidoInventarioPdf(texto) {
  const t = normalizarTexto(texto);
  if (!t || t.length < 2) return true;
  if (/^(pagina|pag|page)\s*\d+/.test(t)) return true;
  if (/^\d+\s*(\/|de)\s*\d+$/.test(t)) return true;
  if (/^(total\s+general|total\s+articulos|total\s+productos|total\s+existencia|subtotal|reporte\s+de\s+inventario|listado\s+de\s+(articulos|productos|inventario)|lista\s+de\s+precios|desde\s+articulo|hasta\s+articulo|ordenado\s+por|leyenda\b|fecha\s*:)/.test(t)) {
    return true;
  }
  return false;
}

function extraerStockInteligente(texto) {
  const mEtiqueta =
    texto.match(
      /(?:stock|existencia|existencias|exist\.?|cant\.?|cantidad|disp\.?|disponible|inventario)\s*[:.#-]?\s*(\d{1,6})(?:[.,]00)?\b/i
    ) ||
    texto.match(/\b(\d{1,5})\s*(?:en\s+stock|disponibles?|existencias?)\b/i);

  if (mEtiqueta) {
    const val = parseInt(mEtiqueta[1], 10);
    if (!isNaN(val) && val >= 0) {
      return { stock: val, stockDetectado: true, fragmento: mEtiqueta[0] };
    }
  }
  return { stock: 0, stockDetectado: false, fragmento: '' };
}

function extraerPrecioInteligente(texto) {
  const mMoneda =
    texto.match(/(?:\$|US\$|USD\s*)\s*(\d{1,5}(?:[.,]\d{1,2})?)/i) ||
    texto.match(/(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:\$|USD)/i);
  if (mMoneda) {
    return { precio: limpiarNumero(mMoneda[1]), fragmento: mMoneda[0] };
  }

  const par = extraerParPreciosDeTexto(texto);
  if (par) {
    return { precio: par.precioLista, fragmento: par.fragmento };
  }

  const sinMedidas = texto.replace(
    /\b\d+(?:[.,]\d+)?\s*(?:mm|cm|m|ml|lt|lts|l|v|w|a|kg|g|oz|hp|cc|pulg|")\b/gi,
    ' '
  );

  const decimales = [...sinMedidas.matchAll(/\b(\d{1,4}[.,]\d{1,2})\b/g)];
  for (let i = decimales.length - 1; i >= 0; i--) {
    const num = limpiarNumero(decimales[i][1]);
    if (num > 0 && num < 10000) {
      return { precio: num, fragmento: decimales[i][0] };
    }
  }

  return { precio: 0, fragmento: '' };
}

function parsearTextoProductoPdf(texto, categoriasDisponibles, categoriaPagina = '') {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!limpio || limpio.length < 3) return null;

  const { stock, stockDetectado, fragmento: fragStock } = extraerStockInteligente(limpio);
  let trabajo = fragStock ? limpio.replace(fragStock, ' ') : limpio;

  const mCod = trabajo.match(
    /\b([A-Z]{2,5}\d{2,5}[-./]\d{2,5}[A-Z0-9]*|[A-Z]{1,4}-\d{2,6}[A-Z0-9-]*)\b/
  );
  const codigo = mCod ? mCod[1].toUpperCase() : '';

  let textoSinCod = mCod ? trabajo.replace(mCod[0], ' ') : trabajo;
  const { precio, fragmento: fragPrecio } = extraerPrecioInteligente(textoSinCod);
  if (fragPrecio) {
    textoSinCod = textoSinCod.replace(fragPrecio, ' ').replace(/\s+/g, ' ').trim();
  }

  const mRef = textoSinCod.match(
    /\b([A-Z0-9]{2,6}-[A-Z0-9]{2,6}(?:-[A-Z0-9]{1,4})?|[A-Z]{1,4}\d{4,7}[A-Z0-9]*)\b/
  );
  const referencia = mRef ? mRef[1].toUpperCase() : '';
  if (mRef) {
    textoSinCod = textoSinCod.replace(mRef[0], ' ').replace(/\s+/g, ' ').trim();
  }

  const nombre = textoSinCod
    .replace(/\b(ref|cod|codigo|precio|usd|bcv|binance|disponible|stock|existencia|pvp)\s*:?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (nombre.length < 2 && !codigo && !referencia) return null;

  const categoria = detectarCategoriaPorTexto(
    `${categoriaPagina} ${nombre}`,
    categoriasDisponibles,
    codigo
  );

  return limpiarProductoExtraido({
    codigo_interno: codigo,
    referencia,
    nombre: nombre || referencia || codigo,
    marca: '',
    categoria,
    unidad_medida: detectarUnidadPorTexto('', limpio),
    precio,
    stock,
    stockDetectado,
    stockModificado: false,
    stock_minimo: 5,
    vehiculos_compatibles: '',
    ubicacion: '',
  });
}

export async function analizarCatalogoPdf(
  file,
  categoriasDisponibles = [],
  onProgreso,
  opciones = {}
) {
  const { paginaInicio = 1, paginaFin = null, cancelRef = null } = opciones;

  if (onProgreso) onProgreso({ texto: `Abriendo "${file.name}"...`, actual: 0, total: 1 });
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const totalPaginasPdf = pdf.numPages;
  const inicio = Math.max(1, Math.min(totalPaginasPdf, Number(paginaInicio) || 1));
  const fin = Math.max(inicio, Math.min(totalPaginasPdf, Number(paginaFin) || totalPaginasPdf));
  const totalPaginasRango = fin - inicio + 1;

  const productos = [];
  let totalImagenes = 0;
  let paginasProcesadas = 0;
  let columnasTablaActivas = null;
  let logsFotos = 0;

  try {
    for (let p = inicio; p <= fin; p++) {
      if (cancelRef?.current) break;

      paginasProcesadas += 1;
      if (onProgreso) {
        onProgreso({
          texto: `[${file.name}] Página ${p} de ${fin} (${productos.length} productos · ${totalImagenes} fotos)...`,
          actual: paginasProcesadas,
          total: totalPaginasRango,
        });
      }

      const ESCALA_BASE = 1.5;
      const ESCALA_HD = 4.0;
      const pagina = await pdf.getPage(p);
      const viewport = pagina.getViewport({ scale: ESCALA_BASE });
      let offCanvas = null;
      let hdCanvas = null;

      try {
        const [textContent, cajasImagen] = await Promise.all([
          pagina.getTextContent(),
          detectarCajasImagenPaginaPdf(pagina, viewport),
        ]);

        const imagenesPag = [];
        if (cajasImagen.length > 0) {
          // Render rápido para que PDF.js decodifique los objetos de imagen originales en pagina.objs
          offCanvas = document.createElement('canvas');
          offCanvas.width = Math.max(1, Math.floor(viewport.width));
          offCanvas.height = Math.max(1, Math.floor(viewport.height));
          const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
          await pagina.render({ canvasContext: offCtx, viewport }).promise;

          const cajasFallback = [];

          for (let idx = 0; idx < cajasImagen.length; idx++) {
            const caja = cajasImagen[idx];
            const nombreBase = `pdf_p${p}_img_${idx + 1}`;
            const nativa = await extraerImagenNativaPdf(pagina, caja, nombreBase);
            if (nativa) {
              if (logsFotos < 5) {
                console.info(
                  `[PDF Foto #${++logsFotos}] Extraída NATIVA: ${nativa.width}x${nativa.height}px (${nativa.file.type})`
                );
              }
              imagenesPag.push({
                ...caja,
                ...nativa,
                usada: false,
              });
            } else {
              cajasFallback.push({ caja, nombreBase });
            }
          }

          // Respaldo Ultra-HD (4.0x ≈ 288 DPI) solo para fotos rotadas o con máscara especial
          if (cajasFallback.length > 0) {
            const vpHd = pagina.getViewport({ scale: ESCALA_HD });
            hdCanvas = document.createElement('canvas');
            hdCanvas.width = Math.max(1, Math.floor(vpHd.width));
            hdCanvas.height = Math.max(1, Math.floor(vpHd.height));
            const hdCtx = hdCanvas.getContext('2d', { willReadFrequently: true });
            await pagina.render({ canvasContext: hdCtx, viewport: vpHd }).promise;

            const factor = ESCALA_HD / ESCALA_BASE;
            for (const { caja, nombreBase } of cajasFallback) {
              const recorte = await recortarCajaDeCanvas(hdCanvas, caja, nombreBase, factor);
              if (recorte) {
                if (logsFotos < 5) {
                  console.info(
                    `[PDF Foto #${++logsFotos}] Extraída HD 4x: ${recorte.width}x${recorte.height}px (${recorte.file.type})`
                  );
                }
                imagenesPag.push({
                  ...caja,
                  ...recorte,
                  usada: false,
                });
              }
            }
          }

          imagenesPag.sort((a, b) => {
            if (Math.abs(a.yCenter - b.yCenter) > Math.min(a.h, b.h) * 0.45) {
              return a.yCenter - b.yCenter;
            }
            return a.xCenter - b.xCenter;
          });

          totalImagenes += imagenesPag.length;
        }

        const itemsTexto = extraerItemsTextoCanvas(textContent, viewport);
        const textoEncabezado = itemsTexto
          .filter((it) => it.y < viewport.height * 0.1)
          .map((it) => it.str)
          .join(' ');

        const esCuadricula = esLayoutCuadricula(imagenesPag);
        const filasTexto = agruparItemsEnFilasCanvas(itemsTexto, 7);
        const tablaDetectada = !esCuadricula ? detectarTablaInventarioPdf(filasTexto) : null;
        if (tablaDetectada) {
          columnasTablaActivas = tablaDetectada.columnas;
        }

        // MODO 1: Catálogo visual en cuadrícula con fotos
        if (esCuadricula && imagenesPag.length > 0) {
          const textosPorTarjeta = asignarTextosATarjetasCuadricula(
            imagenesPag,
            itemsTexto,
            viewport
          );

          imagenesPag.forEach((img, idx) => {
            const lineasCard = agruparItemsEnFilasCanvas(textosPorTarjeta[idx], 10);
            const textoCompleto = lineasCard.map((l) => l.texto).join(' ').trim();
            const parsed = parsearTextoProductoPdf(
              textoCompleto,
              categoriasDisponibles,
              textoEncabezado
            );

            if (parsed) {
              productos.push({
                _tempId: `pdf_g_${p}_${idx}_${productos.length}_${Date.now()}`,
                seleccionado: true,
                ...parsed,
                descripcion: `Importado de ${file.name} (Pág. ${p})`,
                fotoFile: img.file,
                fotoPreview: img.previewUrl,
                foto_url: '',
              });
            } else {
              productos.push({
                _tempId: `pdf_gi_${p}_${idx}_${productos.length}_${Date.now()}`,
                seleccionado: true,
                codigo_interno: `PDF-P${p}-${idx + 1}`,
                referencia: '',
                nombre: `Producto Pág. ${p} #${idx + 1}`,
                marca: '',
                categoria: detectarCategoriaPorTexto(textoEncabezado, categoriasDisponibles),
                unidad_medida: 'Unidad',
                precio: 0,
                stock: 0,
                stockDetectado: false,
                stockModificado: false,
                stock_minimo: 5,
                vehiculos_compatibles: '',
                ubicacion: '',
                descripcion: `Foto extraída de ${file.name} (Pág. ${p})`,
                fotoFile: img.file,
                fotoPreview: img.previewUrl,
                foto_url: '',
              });
            }
          });
        } else if (columnasTablaActivas) {
          // MODO 2: Reporte tabular de inventario / stock / precios por columnas X/Y
          const startIdx = tablaDetectada ? tablaDetectada.headerIdx + 1 : 0;
          const productosPagTabla = [];

          for (let i = startIdx; i < filasTexto.length; i++) {
            const fila = filasTexto[i];
            if (tablaDetectada && fila.y <= tablaDetectada.headerY + 2) continue;
            if (esFilaRuidoInventarioPdf(fila.texto)) continue;

            const celdas = {};
            for (const it of fila.items) {
              const colKey = asignarItemColumnaProd(it, columnasTablaActivas);
              celdas[colKey] = celdas[colKey] ? `${celdas[colKey]} ${it.str}` : it.str;
            }

            const cod = String(celdas.codigo_interno || '').trim().toUpperCase();
            const nom = String(celdas.nombre || '').trim();
            const ref = String(celdas.referencia || '').trim().toUpperCase();
            const marca = String(celdas.marca || '').trim();
            const cat = String(celdas.categoria || '').trim();
            const und = String(celdas.unidad_medida || '').trim();
            const ubic = String(celdas.ubicacion || '').trim();
            const stockStr = String(celdas.stock || '').trim();

            const preciosFila = Object.keys(celdas)
              .filter((k) => k === 'precio' || k.startsWith('precio_'))
              .map((k) => limpiarNumero(celdas[k]))
              .filter((v) => v > 0 && v < 100000);
            const precioVal = preciosFila.length > 0 ? Math.max(...preciosFila) : 0;

            if (!cod && !nom && !ref && precioVal <= 0 && !stockStr) continue;

            const tieneStockValido = stockStr !== '' && /\d/.test(stockStr);
            const tienePrecioValido = precioVal > 0;
            const esCodBasura =
              /^\d{1,3}$/.test(cod) &&
              !tienePrecioValido &&
              !tieneStockValido &&
              nom.replace(/[^a-zA-Z]/g, '').length < 3;
            if (esCodBasura) continue;

            const ultimo = productosPagTabla[productosPagTabla.length - 1];
            const codValidoProducto =
              Boolean(cod) &&
              (!/^\d{1,3}$/.test(cod) || tienePrecioValido || tieneStockValido || nom.length >= 4);

            const iniciaNuevo =
              codValidoProducto ||
              !ultimo ||
              (Boolean(nom) && (tieneStockValido || tienePrecioValido || Boolean(ref)));

            if (iniciaNuevo) {
              const stockVal = tieneStockValido
                ? Math.max(0, Math.round(limpiarNumero(stockStr)))
                : 0;

              const candidato = limpiarProductoExtraido({
                _tempId: `pdf_tab_${p}_${productos.length}_${productosPagTabla.length}_${Date.now()}`,
                _y: fila.y,
                seleccionado: true,
                codigo_interno: cod,
                referencia: ref,
                nombre: nom || ref || cod,
                marca,
                categoria: detectarCategoriaPorTexto(
                  cat || `${textoEncabezado} ${nom}`,
                  categoriasDisponibles,
                  cod
                ),
                unidad_medida: detectarUnidadPorTexto(und, nom),
                precio: precioVal,
                stock: stockVal,
                stockDetectado: tieneStockValido,
                stockModificado: false,
                stock_minimo: 5,
                vehiculos_compatibles: '',
                ubicacion: ubic,
                descripcion: `Importado de ${file.name} (Pág. ${p})`,
                fotoFile: null,
                fotoPreview: '',
                foto_url: '',
              });

              if (esProductoValido(candidato)) {
                productosPagTabla.push(candidato);
              }
            } else {
              if (nom) {
                ultimo.nombre = `${ultimo.nombre} ${nom}`.replace(/\s+/g, ' ').trim();
              }
              if (tieneStockValido && !ultimo.stockDetectado) {
                ultimo.stock = Math.max(0, Math.round(limpiarNumero(stockStr)));
                ultimo.stockDetectado = true;
              }
              if (tienePrecioValido && ultimo.precio === 0) {
                ultimo.precio = precioVal;
              }
              if (marca && !ultimo.marca) ultimo.marca = marca;
              if (ubic && !ultimo.ubicacion) ultimo.ubicacion = ubic;
            }
          }

          for (const prod of productosPagTabla) {
            if (imagenesPag.length > 0) {
              let mejorImg = null;
              let mejorDist = Infinity;
              for (const img of imagenesPag) {
                if (img.usada) continue;
                const dy = Math.abs(img.yCenter - prod._y);
                if (dy < mejorDist && dy < 70) {
                  mejorDist = dy;
                  mejorImg = img;
                }
              }
              if (mejorImg) {
                mejorImg.usada = true;
                prod.fotoFile = mejorImg.file;
                prod.fotoPreview = mejorImg.previewUrl;
              }
            }
            delete prod._y;
            const finalProd = limpiarProductoExtraido(prod);
            if (esProductoValido(finalProd)) {
              productos.push(finalProd);
            }
          }
        } else {
          // MODO 3: Listado libre por líneas
          const lineas = agruparItemsEnFilasCanvas(itemsTexto, 10);
          const candidatosPag = [];

          for (const linea of lineas) {
            const t = linea.texto;
            if (
              t.length < 4 ||
              esFilaRuidoInventarioPdf(t) ||
              /^(cat[áa]logo|lista de precios|\d+)$/i.test(t)
            ) {
              continue;
            }

            const tieneCodigo = /\b([A-Z]{2,5}\d{2,5}[-./]\d{2,5}[A-Z0-9]*|[A-Z]{1,4}-\d{2,6}[A-Z0-9-]*)\b/.test(
              t
            );
            const tienePrecio = /(\$|USD|\d+[.,]\d{1,2})/i.test(t);
            const tieneStock = /(stock|exist|cant|disp)/i.test(t) && /\d+/.test(t);

            if (tieneCodigo || tienePrecio || tieneStock) {
              const parsed = parsearTextoProductoPdf(t, categoriasDisponibles, textoEncabezado);
              if (parsed) {
                candidatosPag.push({ ...parsed, _y: linea.y, _x: linea.x, _pagina: p });
              }
            } else if (
              candidatosPag.length > 0 &&
              Math.abs(linea.y - candidatosPag[candidatosPag.length - 1]._y) < 28 &&
              t.length > 3
            ) {
              const ult = candidatosPag[candidatosPag.length - 1];
              if (ult.nombre.length < 75) {
                ult.nombre = `${ult.nombre} ${t}`.replace(/\s+/g, ' ').trim();
              }
            }
          }

          for (const prod of candidatosPag) {
            let mejorImg = null;
            let mejorDist = Infinity;

            for (const img of imagenesPag) {
              if (img.usada) continue;
              const dist = Math.hypot((img.yCenter - prod._y) * 1.5, (img.xCenter - prod._x) * 0.25);
              if (dist < mejorDist && dist < viewport.height * 0.3) {
                mejorDist = dist;
                mejorImg = img;
              }
            }

            if (mejorImg) mejorImg.usada = true;

            const finalProd = limpiarProductoExtraido({
              _tempId: `pdf_t_${p}_${productos.length}_${Date.now()}`,
              seleccionado: true,
              codigo_interno: prod.codigo_interno,
              nombre: prod.nombre,
              referencia: prod.referencia,
              marca: prod.marca,
              categoria: prod.categoria,
              unidad_medida: prod.unidad_medida,
              precio: prod.precio,
              stock: prod.stock,
              stockDetectado: prod.stockDetectado,
              stockModificado: false,
              stock_minimo: prod.stock_minimo,
              vehiculos_compatibles: prod.vehiculos_compatibles,
              ubicacion: prod.ubicacion,
              descripcion: `Importado de ${file.name} (Pág. ${p})`,
              fotoFile: mejorImg?.file || null,
              fotoPreview: mejorImg?.previewUrl || '',
              foto_url: '',
            });

            if (esProductoValido(finalProd)) {
              productos.push(finalProd);
            }
          }

          if (candidatosPag.length === 0 && imagenesPag.length > 0) {
            imagenesPag.forEach((img, idx) => {
              productos.push({
                _tempId: `pdf_img_${p}_${idx}_${Date.now()}`,
                seleccionado: true,
                codigo_interno: `PDF-P${p}-${idx + 1}`,
                nombre: `Producto Página ${p} #${idx + 1}`,
                referencia: '',
                marca: '',
                categoria: detectarCategoriaPorTexto(textoEncabezado, categoriasDisponibles),
                unidad_medida: 'Unidad',
                precio: 0,
                stock: 0,
                stockDetectado: false,
                stockModificado: false,
                stock_minimo: 5,
                vehiculos_compatibles: '',
                ubicacion: '',
                descripcion: `Foto extraída de ${file.name} (Pág. ${p})`,
                fotoFile: img.file,
                fotoPreview: img.previewUrl,
                foto_url: '',
              });
            });
          }
        }
      } finally {
        if (offCanvas) {
          offCanvas.width = 0;
          offCanvas.height = 0;
        }
        if (hdCanvas) {
          hdCanvas.width = 0;
          hdCanvas.height = 0;
        }
        if (pagina && typeof pagina.cleanup === 'function') {
          pagina.cleanup();
        }
      }
    }
  } finally {
    await cerrarPdfSeguro(pdf, loadingTask);
  }

  return {
    tipoArchivo: 'pdf',
    nombreArchivo: file.name,
    totalPaginasPdf,
    rangoAnalizado: `${inicio} - ${inicio + paginasProcesadas - 1}`,
    encabezados: [],
    mapeoInicial: {},
    filasCrudas: [],
    productos: productos.filter(esProductoValido),
    totalImagenesDetectadas: productos.filter((p) => p.fotoFile).length,
  };
}