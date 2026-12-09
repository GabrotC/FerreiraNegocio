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
    'stock', 'existencia', 'existencias', 'cantidad', 'cant', 'cant.', 'disponible',
    'disponibilidad', 'inventario', 'qty', 'saldo', 'unidades',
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

export function detectarCategoriaPorTexto(texto, categoriasDisponibles = [], codigo = '') {
  const t = normalizarTexto(texto);
  const cod = String(codigo || '').toUpperCase().trim();
  const catsLimpias = categoriasDisponibles.filter((c) => !/^ac\.?$/i.test(c.trim()));

  if (t) {
    const exacta = catsLimpias.find((c) => normalizarTexto(c) === t);
    if (exacta) return exacta;
  }

  // Prefijo AC... o palabras de accesorios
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
    return (
      catsLimpias.find((c) => /quimic|lubric|filtro/i.test(c)) || 'Productos Químicos'
    );
  }
  if (/\b(bujia|bobina|alternador|arranque|sensor|fusible|rele|relay|bombillo|led|faro|bateria|cable bujia|switch|electroventilador|regulador|estator|cdi|electric|corneta|pito)\b/.test(t)) {
    return catsLimpias.find((c) => /electr/i.test(c)) || 'Partes Eléctricas';
  }
  if (/\b(pastilla|banda freno|disco freno|amortiguador|meseta|terminal|rotula|munon|buje|espiral|freno|suspension|tripode|punta tripoide)\b/.test(t)) {
    return (
      catsLimpias.find((c) => /freno|suspens|mecan/i.test(c)) || 'Frenos y Suspensión'
    );
  }
  if (/\b(correa|empaque|empacadura|piston|anillo|valvula|bomba agua|bomba gasolina|termostato|radiador|estopera|rolinera|rodamiento|kit tiempo|tensor|clutch|croche|mecan)\b/.test(t)) {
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
      if (onProgreso) onProgreso({ texto: 'Extrayendo fotos incrustadas del Excel...', actual: 50, total: 100 });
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
  if (onProgreso) onProgreso({ texto: 'Leyendo hojas del archivo Excel...', actual: 20, total: 100 });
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
    const stock = Math.max(0, Math.round(limpiarNumero(get('stock'))));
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

    resultado.push({
      _tempId: `imp_${idx}_${fila.rowIndex}`,
      seleccionado: true,
      codigo_interno: codigo,
      nombre: nombre || referencia || codigo,
      referencia,
      marca,
      categoria,
      unidad_medida,
      precio,
      stock,
      stock_minimo,
      vehiculos_compatibles: vehiculos,
      ubicacion,
      descripcion,
      fotoFile: fila.fotoFile || null,
      fotoPreview: fila.fotoPreview || (fotoUrlExterna.startsWith('http') ? fotoUrlExterna : ''),
      foto_url: fotoUrlExterna.startsWith('http') ? fotoUrlExterna : '',
    });
  });

  return resultado;
}

// ============================================================================
// PDF: INSPECCIÓN RÁPIDA + EXTRACCIÓN COMPLETA SIN LÍMITE DE 35 PÁGINAS
// ============================================================================
export async function inspeccionarPdf(file) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const numPages = pdf.numPages;
  await pdf.destroy();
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

async function recortarCajaDeCanvas(offCanvas, box, nombreArchivo) {
  const sx = Math.max(0, Math.floor(box.minX));
  const sy = Math.max(0, Math.floor(box.minY));
  const ex = Math.min(offCanvas.width, Math.ceil(box.maxX));
  const ey = Math.min(offCanvas.height, Math.ceil(box.maxY));
  const sw = ex - sx;
  const sh = ey - sy;

  if (sw < 28 || sh < 28) return null;

  const escala = Math.min(1, 420 / Math.max(sw, sh));
  const tw = Math.max(24, Math.round(sw * escala));
  const th = Math.max(24, Math.round(sh * escala));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = tw;
  tempCanvas.height = th;
  const ctx = tempCanvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(offCanvas, sx, sy, sw, sh, 0, 0, tw, th);

  if (esImagenEnBlanco(ctx, tw, th)) {
    tempCanvas.width = 0;
    tempCanvas.height = 0;
    return null;
  }

  const blob = await new Promise((resolve) => tempCanvas.toBlob(resolve, 'image/jpeg', 0.82));
  tempCanvas.width = 0;
  tempCanvas.height = 0;

  if (!blob || blob.size < 900) return null;
  const file = new File([blob], nombreArchivo, { type: 'image/jpeg' });
  return { file, previewUrl: URL.createObjectURL(file) };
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

// Extrae las cajas de imágenes (incluyendo Form XObjects) en coordenadas exactas del canvas
async function extraerImagenesDePaginaPdf(pagina, viewport, offCanvas, pageNum) {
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

      // Descartar íconos diminutos, líneas finas y fondos de página completa
      if (w < 34 || h < 34) continue;
      if (w > viewport.width * 0.78 && h > viewport.height * 0.78) continue;
      const ratio = w / h;
      if (ratio > 5.5 || ratio < 1 / 5.5) continue;

      const nuevaCaja = {
        minX,
        maxX,
        minY,
        maxY,
        w,
        h,
        xCenter: (minX + maxX) / 2,
        yCenter: (minY + maxY) / 2,
      };

      // Deduplicar imágenes superpuestas (ej: imagen + máscara en la misma posición)
      const duplicada = cajas.find((c) => calcularSolapamiento(c, nuevaCaja) > 0.65);
      if (duplicada) {
        // Conservar la caja ligeramente más grande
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

  const imagenes = [];
  for (let idx = 0; idx < cajas.length; idx++) {
    const caja = cajas[idx];
    const recorte = await recortarCajaDeCanvas(
      offCanvas,
      caja,
      `pdf_p${pageNum}_img_${idx + 1}.jpg`
    );
    if (recorte) {
      imagenes.push({
        ...caja,
        ...recorte,
        usada: false,
      });
    }
  }

  return imagenes;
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

function agruparItemsEnLineas(items, toleranciaY = 9) {
  const ordenados = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lineas = [];

  for (const it of ordenados) {
    const ultima = lineas[lineas.length - 1];
    if (ultima && Math.abs(ultima.y - it.y) <= toleranciaY) {
      ultima.items.push(it);
    } else {
      lineas.push({ y: it.y, items: [it] });
    }
  }

  return lineas.map((l) => {
    l.items.sort((a, b) => a.x - b.x);
    return {
      y: l.y,
      x: l.items[0]?.x || 0,
      texto: l.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(),
    };
  });
}

function extraerPrecioInteligente(texto) {
  // 1. Precio explícito con $ o USD
  const mMoneda =
    texto.match(/(?:\$|US\$|USD\s*)\s*(\d{1,5}(?:[.,]\d{1,2})?)/i) ||
    texto.match(/(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:\$|USD)/i);
  if (mMoneda) {
    return { precio: limpiarNumero(mMoneda[1]), fragmento: mMoneda[0] };
  }

  // 2. Números al final del texto tipo "24,5 35" o "12,50" (evitando medidas y años)
  const sinMedidas = texto.replace(
    /\b\d+(?:[.,]\d+)?\s*(?:mm|cm|m|ml|lt|lts|l|v|w|a|kg|g|oz|hp|cc|pulg|")\b/gi,
    ' '
  );

  // Par de precios al final (ej: costo/mayor + pvp: "24,5 35" -> pvp 35)
  const mParFinal = sinMedidas.match(/(\d{1,4}[.,]\d{1,2})\s+(\d{1,4}(?:[.,]\d{1,2})?)\s*$/);
  if (mParFinal) {
    const n1 = limpiarNumero(mParFinal[1]);
    const n2 = limpiarNumero(mParFinal[2]);
    if (n2 > 0 && n2 < 10000 && !(n2 >= 1980 && n2 <= 2030)) {
      return { precio: n2, fragmento: mParFinal[0] };
    }
    if (n1 > 0 && n1 < 10000) {
      return { precio: n1, fragmento: mParFinal[0] };
    }
  }

  // Un solo número decimal con 1 o 2 decimales (ej: 14,50 o 24,5)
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

  // Código interno típico de catálogos (ej: AC001-005, REP-001, 12345-ABC)
  const mCod = limpio.match(/\b([A-Z]{2,5}\d{2,5}[-./]\d{2,5}[A-Z0-9]*|[A-Z]{1,4}-\d{2,6}[A-Z0-9-]*)\b/);
  const codigo = mCod ? mCod[1].toUpperCase() : '';

  // Referencia secundaria si existe otro código alfanumérico (ej: CA001, BKR6EIX)
  let textoSinCod = mCod ? limpio.replace(mCod[0], ' ') : limpio;
  const mRef = textoSinCod.match(/\b([A-Z]{1,4}\d{3,6}[A-Z0-9-]*|\d{3,6}-[A-Z0-9]{2,6})\b/);
  const referencia = mRef ? mRef[1].toUpperCase() : codigo;

  const { precio, fragmento } = extraerPrecioInteligente(textoSinCod);

  let nombre = textoSinCod;
  if (fragmento) nombre = nombre.replace(fragmento, ' ');
  nombre = nombre
    .replace(/\b(ref|cod|codigo|precio|usd|bcv|binance|disponible|stock|pvp)\s*:?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (nombre.length < 2 && !codigo) return null;

  const categoria = detectarCategoriaPorTexto(
    `${categoriaPagina} ${nombre}`,
    categoriasDisponibles,
    codigo
  );

  return {
    codigo_interno: codigo,
    referencia,
    nombre: nombre || referencia || codigo,
    marca: '',
    categoria,
    unidad_medida: detectarUnidadPorTexto('', limpio),
    precio,
    stock: 0,
    stock_minimo: 5,
    vehiculos_compatibles: '',
    ubicacion: '',
  };
}

export async function analizarCatalogoPdf(
  file,
  categoriasDisponibles = [],
  onProgreso,
  opciones = {}
) {
  const { paginaInicio = 1, paginaFin = null, cancelRef = null } = opciones;

  if (onProgreso) onProgreso({ texto: 'Abriendo catálogo PDF...', actual: 0, total: 1 });
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  const inicio = Math.max(1, Math.min(pdf.numPages, Number(paginaInicio) || 1));
  const fin = Math.max(inicio, Math.min(pdf.numPages, Number(paginaFin) || pdf.numPages));
  const totalPaginasRango = fin - inicio + 1;

  const productos = [];
  let totalImagenes = 0;
  let paginasProcesadas = 0;

  try {
    for (let p = inicio; p <= fin; p++) {
      if (cancelRef?.current) break;

      paginasProcesadas += 1;
      if (onProgreso) {
        onProgreso({
          texto: `Analizando página ${p} de ${fin} (${productos.length} productos · ${totalImagenes} fotos)...`,
          actual: paginasProcesadas,
          total: totalPaginasRango,
        });
      }

      const pagina = await pdf.getPage(p);
      const viewport = pagina.getViewport({ scale: 1.5 });
      const offCanvas = document.createElement('canvas');
      offCanvas.width = Math.max(1, Math.floor(viewport.width));
      offCanvas.height = Math.max(1, Math.floor(viewport.height));
      const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });

      try {
        await pagina.render({ canvasContext: offCtx, viewport }).promise;

        const [textContent, imagenesPag] = await Promise.all([
          pagina.getTextContent(),
          extraerImagenesDePaginaPdf(pagina, viewport, offCanvas, p),
        ]);
        totalImagenes += imagenesPag.length;

        const itemsTexto = extraerItemsTextoCanvas(textContent, viewport);

        // Detectar posible título de categoría en la parte superior de la página
        const textoEncabezado = itemsTexto
          .filter((it) => it.y < viewport.height * 0.11)
          .map((it) => it.str)
          .join(' ');

        const esCuadricula = esLayoutCuadricula(imagenesPag);

        if (esCuadricula && imagenesPag.length > 0) {
          // ==================================================================
          // MODO CUADRÍCULA: asignar cada texto a su tarjeta/foto más cercana
          // ==================================================================
          const textosPorTarjeta = imagenesPag.map(() => []);
          const minYImagenes = Math.min(...imagenesPag.map((im) => im.minY));

          for (const it of itemsTexto) {
            // Saltar cabecera superior de página (logo / título / número de página)
            if (it.y < minYImagenes - 48) continue;
            if (it.y > viewport.height * 0.95 && /^\d{1,4}$/.test(it.str)) continue;

            let mejorIdx = -1;
            let mejorScore = Infinity;

            for (let i = 0; i < imagenesPag.length; i++) {
              const img = imagenesPag[i];
              const dx = it.x - img.xCenter;
              const dy = it.y - img.yCenter;

              // Preferir texto debajo o a la derecha de la foto (layout estándar de catálogos)
              const pesoY = dy >= -img.h * 0.6 ? 1.0 : 2.6;
              const pesoX = Math.abs(dx) <= img.w * 0.75 ? 0.8 : 1.7;
              const score = Math.hypot(dx * pesoX, dy * pesoY);

              if (score < mejorScore) {
                mejorScore = score;
                mejorIdx = i;
              }
            }

            if (mejorIdx !== -1 && mejorScore < Math.max(viewport.width, viewport.height) * 0.45) {
              textosPorTarjeta[mejorIdx].push(it);
            }
          }

          imagenesPag.forEach((img, idx) => {
            const lineasCard = agruparItemsEnLineas(textosPorTarjeta[idx], 10);
            const textoCompleto = lineasCard.map((l) => l.texto).join(' ').trim();
            const parsed = parsearTextoProductoPdf(
              textoCompleto,
              categoriasDisponibles,
              textoEncabezado
            );

            if (parsed) {
              productos.push({
                _tempId: `pdf_g_${p}_${idx}_${productos.length}`,
                seleccionado: true,
                ...parsed,
                descripcion: `Importado de PDF (Pág. ${p})`,
                fotoFile: img.file,
                fotoPreview: img.previewUrl,
                foto_url: '',
              });
            } else {
              productos.push({
                _tempId: `pdf_gi_${p}_${idx}_${productos.length}`,
                seleccionado: true,
                codigo_interno: `PDF-P${p}-${idx + 1}`,
                referencia: '',
                nombre: `Producto Pág. ${p} #${idx + 1}`,
                marca: '',
                categoria: detectarCategoriaPorTexto(textoEncabezado, categoriasDisponibles),
                unidad_medida: 'Unidad',
                precio: 0,
                stock: 0,
                stock_minimo: 5,
                vehiculos_compatibles: '',
                ubicacion: '',
                descripcion: `Foto extraída de PDF (Pág. ${p})`,
                fotoFile: img.file,
                fotoPreview: img.previewUrl,
                foto_url: '',
              });
            }
          });
        } else {
          // ==================================================================
          // MODO TABLA / LISTADO VERTICAL
          // ==================================================================
          const lineas = agruparItemsEnLineas(itemsTexto, 10);
          const candidatosPag = [];

          for (const linea of lineas) {
            const t = linea.texto;
            if (t.length < 4 || /^(p[áa]gina|page|cat[áa]logo|lista de precios|\d+)$/i.test(t)) {
              continue;
            }

            const tieneCodigo = /\b([A-Z]{2,5}\d{2,5}[-./]\d{2,5}[A-Z0-9]*|[A-Z]{1,4}-\d{2,6}[A-Z0-9-]*)\b/.test(
              t
            );
            const tienePrecio = /(\$|USD|\d+[.,]\d{1,2})/i.test(t);

            if (tieneCodigo || tienePrecio) {
              const parsed = parsearTextoProductoPdf(t, categoriasDisponibles, textoEncabezado);
              if (parsed) {
                candidatosPag.push({ ...parsed, _y: linea.y, _x: linea.x, _pagina: p });
              }
            } else if (
              candidatosPag.length > 0 &&
              Math.abs(linea.y - candidatosPag[candidatosPag.length - 1]._y) < 28 &&
              t.length > 3
            ) {
              // Línea de continuación del nombre del producto anterior
              const ult = candidatosPag[candidatosPag.length - 1];
              if (ult.nombre.length < 65) {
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

            productos.push({
              _tempId: `pdf_t_${p}_${productos.length}`,
              seleccionado: true,
              codigo_interno: prod.codigo_interno,
              nombre: prod.nombre,
              referencia: prod.referencia,
              marca: prod.marca,
              categoria: prod.categoria,
              unidad_medida: prod.unidad_medida,
              precio: prod.precio,
              stock: prod.stock,
              stock_minimo: prod.stock_minimo,
              vehiculos_compatibles: prod.vehiculos_compatibles,
              ubicacion: prod.ubicacion,
              descripcion: `Importado de PDF (Pág. ${p})`,
              fotoFile: mejorImg?.file || null,
              fotoPreview: mejorImg?.previewUrl || '',
              foto_url: '',
            });
          }

          if (candidatosPag.length === 0 && imagenesPag.length > 0) {
            imagenesPag.forEach((img, idx) => {
              productos.push({
                _tempId: `pdf_img_${p}_${idx}`,
                seleccionado: true,
                codigo_interno: `PDF-P${p}-${idx + 1}`,
                nombre: `Producto Página ${p} #${idx + 1}`,
                referencia: '',
                marca: '',
                categoria: detectarCategoriaPorTexto(textoEncabezado, categoriasDisponibles),
                unidad_medida: 'Unidad',
                precio: 0,
                stock: 0,
                stock_minimo: 5,
                vehiculos_compatibles: '',
                ubicacion: '',
                descripcion: `Foto extraída de PDF (Pág. ${p})`,
                fotoFile: img.file,
                fotoPreview: img.previewUrl,
                foto_url: '',
              });
            });
          }
        }
      } finally {
        offCanvas.width = 0;
        offCanvas.height = 0;
        pagina.cleanup();
      }
    }
  } finally {
    await pdf.destroy();
  }

  return {
    tipoArchivo: 'pdf',
    nombreArchivo: file.name,
    totalPaginasPdf: pdf.numPages,
    rangoAnalizado: `${inicio} - ${inicio + paginasProcesadas - 1}`,
    encabezados: [],
    mapeoInicial: {},
    filasCrudas: [],
    productos,
    totalImagenesDetectadas: productos.filter((p) => p.fotoFile).length,
  };
}