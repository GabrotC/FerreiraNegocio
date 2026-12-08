import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Alias para detección automática de columnas en cualquier Excel/CSV de proveedores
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
  // Manejar formato europeo/venezolano (1.250,50 -> 1250.50)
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

export function detectarCategoriaPorTexto(texto, categoriasDisponibles = []) {
  const t = normalizarTexto(texto);
  if (!t) return categoriasDisponibles[0] || 'Partes de Carros';

  // Coincidencia exacta con categorías existentes
  const exacta = categoriasDisponibles.find((c) => normalizarTexto(c) === t);
  if (exacta) return exacta;

  // Inferencia inteligente por palabras clave del repuesto
  if (/\b(moto|bera|empire|keeway|sbr|horse|ek|tx|dt|gn125|en125|casco|cadena moto|piñon|catalina)\b/.test(t)) {
    return categoriasDisponibles.find((c) => /moto/i.test(c)) || 'Partes de Motos';
  }
  if (/\b(aceite|lubricante|refrigerante|coolant|liga|limpiador|aditivo|grasa|spray|silicon|wd40|10w|15w|20w|5w|sae|dot3|dot4|atf|quimico)\b/.test(t)) {
    return (
      categoriasDisponibles.find((c) => /quimic|lubric/i.test(c)) || 'Productos Químicos'
    );
  }
  if (/\b(bujia|bobina|alternador|arranque|sensor|fusible|rele|relay|bombillo|led|faro|bateria|cable bujia|switch|electroventilador|regulador|estator|cdi|electric)\b/.test(t)) {
    return categoriasDisponibles.find((c) => /electr/i.test(c)) || 'Partes Eléctricas';
  }
  if (/\b(pastilla|banda freno|disco freno|amortiguador|meseta|terminal|rotula|muñon|buje|espiral|freno|suspension|tripode|punta tripoide)\b/.test(t)) {
    return (
      categoriasDisponibles.find((c) => /freno|suspens|mecan/i.test(c)) || 'Partes Mecánicas'
    );
  }
  if (/\b(correa|empaque|empacadura|piston|anillo|valvula|bomba agua|bomba gasolina|termostato|radiador|estopera|rolinera|rodamiento|kit tiempo|tensor|clutch|croche|mecan)\b/.test(t)) {
    return categoriasDisponibles.find((c) => /mecan|carro/i.test(c)) || 'Partes Mecánicas';
  }
  return categoriasDisponibles[0] || 'Partes de Carros';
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

  // Resolver primero los campos de mayor prioridad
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

  // Si 'descripcion' quedó mapeada en lugar de 'nombre' y no hay 'nombre', promoverla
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
// EXTRAER IMÁGENES EMBEBIDAS DE UN ARCHIVO .XLSX MAPEADAS POR NÚMERO DE FILA
// ============================================================================
async function extraerImagenesDeXlsx(arrayBuffer, onProgreso) {
  const imagenesPorFila = {}; // { [fila0Indexed]: { file, previewUrl } }
  const imagenesSueltas = [];

  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const parser = new DOMParser();

    // 1. Buscar relaciones de hojas con drawings
    const archivosRelsHojas = Object.keys(zip.files).filter((f) =>
      /^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/i.test(f)
    );
    archivosRelsHojas.sort();

    // Usar la primera hoja que tenga drawing (o sheet1)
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
      if (onProgreso) onProgreso('Extrayendo fotos incrustadas del Excel...');
      const drawingParts = drawingPath.split('/');
      const drawingFileName = drawingParts.pop();
      const drawingRelPath = `${drawingParts.join('/')}/_rels/${drawingFileName}.rels`;

      // Mapa rId -> ruta de imagen en xl/media/...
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

      // Leer anclas (twoCellAnchor / oneCellAnchor) para obtener la fila exacta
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
        // Si la imagen ocupa el borde superior y cae un poco en la fila siguiente, tomar fila central o inicial
        const filaDestino = toRow > fromRow + 1 ? Math.round((fromRow + toRow) / 2) : fromRow;

        const blobRaw = await zip.file(mediaPath).async('blob');
        const mime = mimePorExtension(mediaPath);
        const ext = (mediaPath.split('.').pop() || 'jpg').toLowerCase();
        const file = new File([blobRaw], `excel_row_${filaDestino}_${++contador}.${ext}`, {
          type: mime,
        });
        const previewUrl = URL.createObjectURL(file);

        // Guardar en la fila exacta (si no hay ya una en esa fila)
        if (!imagenesPorFila[filaDestino]) {
          imagenesPorFila[filaDestino] = { file, previewUrl };
        } else if (!imagenesPorFila[fromRow]) {
          imagenesPorFila[fromRow] = { file, previewUrl };
        }
        imagenesSueltas.push({ fila: filaDestino, file, previewUrl });
      }
    } else {
      // Fallback: Excel 365 "Imagen en celda" (xl/media/* sin drawings tradicionales)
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
    // Si es .csv o .xls binario antiguo, simplemente no tendrá zip de imágenes
  }

  return { imagenesPorFila, imagenesSueltas };
}

// ============================================================================
// LEER Y ANALIZAR CATÁLOGO EN EXCEL / CSV
// ============================================================================
export async function analizarCatalogoExcel(file, categoriasDisponibles = [], onProgreso) {
  if (onProgreso) onProgreso('Leyendo hojas del archivo Excel...');
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const nombreHoja = wb.SheetNames[0];
  const hoja = wb.Sheets[nombreHoja];

  // Matriz cruda [ [col0, col1, ...], ... ] conservando índices exactos de fila
  const matriz = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '' });
  if (!matriz || matriz.length === 0) {
    throw new Error('El archivo Excel está vacío.');
  }

  // Detectar automáticamente qué fila (entre las primeras 12) contiene los encabezados reales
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

  const encabezados = (matriz[filaHeaderIdx] || []).map((c, idx) =>
    String(c || '').trim() || `Columna ${idx + 1}`
  );
  const mapeoInicial = autoDetectarMapeo(encabezados);

  // Extraer fotos embebidas del .xlsx
  let imagenesPorFila = {};
  let imagenesSueltas = [];
  if (file.name.toLowerCase().endsWith('.xlsx')) {
    const resImg = await extraerImagenesDeXlsx(buffer, onProgreso);
    imagenesPorFila = resImg.imagenesPorFila;
    imagenesSueltas = resImg.imagenesSueltas;
  }

  // Filas de datos con su índice original para emparejar las fotos
  const filasCrudas = [];
  for (let r = filaHeaderIdx + 1; r < matriz.length; r++) {
    const celdas = matriz[r] || [];
    const tieneContenido = celdas.some((c) => String(c || '').trim() !== '');
    if (!tieneContenido) continue;

    // Buscar imagen exactamente en la fila r (o ±1 si la foto quedó anclada al borde)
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

  // Fallback para Excel 365 "Imagen en celda": si no hubo anclas por fila pero sí imágenes en orden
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
      categoriasDisponibles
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
// EXTRAER PRODUCTOS + FOTOS EMBEBIDAS DE UN CATÁLOGO EN PDF
// ============================================================================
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

async function imagenPdfAArchivo(imgObj, nombreArchivo) {
  try {
    const w = imgObj.width;
    const h = imgObj.height;
    if (!w || !h || w < 42 || h < 42) return null; // ignorar íconos, líneas y viñetas

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    if (imgObj.bitmap) {
      ctx.drawImage(imgObj.bitmap, 0, 0, w, h);
    } else if (imgObj.data) {
      const rgba = new Uint8ClampedArray(w * h * 4);
      const data = imgObj.data;
      if (data.length === w * h * 4) {
        rgba.set(data);
      } else if (data.length === w * h * 3) {
        for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
          rgba[j] = data[i];
          rgba[j + 1] = data[i + 1];
          rgba[j + 2] = data[i + 2];
          rgba[j + 3] = 255;
        }
      } else {
        return null;
      }
      ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
    } else {
      return null;
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size < 800) return null;
    const file = new File([blob], nombreArchivo, { type: 'image/jpeg' });
    return { file, previewUrl: URL.createObjectURL(file) };
  } catch {
    return null;
  }
}

async function extraerImagenesDePaginaPdf(pagina, pageNum) {
  const viewport = pagina.getViewport({ scale: 1 });
  // Renderizar en canvas oculto asegura que pdf.js decodifique todos los XObjects en page.objs
  const offCanvas = document.createElement('canvas');
  offCanvas.width = Math.max(1, Math.floor(viewport.width));
  offCanvas.height = Math.max(1, Math.floor(viewport.height));
  const offCtx = offCanvas.getContext('2d');
  await pagina.render({ canvasContext: offCtx, viewport }).promise;

  const opList = await pagina.getOperatorList();
  const OPS = pdfjsLib.OPS;
  let ctm = [1, 0, 0, 1, 0, 0];
  const pila = [];
  const vistas = new Set();
  const imagenes = [];

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (fn === OPS.save) {
      pila.push([...ctm]);
    } else if (fn === OPS.restore) {
      if (pila.length > 0) ctm = pila.pop();
    } else if (fn === OPS.transform) {
      ctm = multiplicarMatrices(ctm, args);
    } else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageXObjectRepeat
    ) {
      let imgObj = null;
      let key = '';
      if (fn === OPS.paintInlineImageXObject) {
        imgObj = args[0];
        key = `inline_${i}`;
      } else {
        const imgName = args[0];
        key = `${imgName}_${Math.round(ctm[4])}_${Math.round(ctm[5])}`;
        if (vistas.has(key)) continue;
        vistas.add(key);

        if (pagina.objs.has(imgName)) {
          imgObj = pagina.objs.get(imgName);
        } else if (pagina.commonObjs.has(imgName)) {
          imgObj = pagina.commonObjs.get(imgName);
        }
      }

      if (!imgObj) continue;
      // Ignorar imágenes enormes de fondo de página completa (>85% de la página)
      const anchoPintado = Math.abs(ctm[0]);
      const altoPintado = Math.abs(ctm[3]);
      if (anchoPintado > viewport.width * 0.85 && altoPintado > viewport.height * 0.85) {
        continue;
      }

      const resultado = await imagenPdfAArchivo(
        imgObj,
        `pdf_p${pageNum}_img_${imagenes.length + 1}.jpg`
      );
      if (resultado) {
        // Coordenada Y invertida (arriba = 0) para empatar con el texto
        const yTop = viewport.height - ctm[5] - altoPintado / 2;
        const xCenter = ctm[4] + anchoPintado / 2;
        imagenes.push({
          ...resultado,
          x: xCenter,
          y: yTop,
          usada: false,
        });
      }
    }
  }

  return imagenes.sort((a, b) => a.y - b.y || a.x - b.x);
}

function agruparLineasTextoPdf(textContent, viewportHeight) {
  const items = (textContent.items || [])
    .filter((it) => String(it.str || '').trim() !== '')
    .map((it) => ({
      str: it.str.trim(),
      x: it.transform[4],
      y: viewportHeight - it.transform[5],
    }));

  items.sort((a, b) => a.y - b.y || a.x - b.x);

  const lineas = [];
  for (const it of items) {
    const ultima = lineas[lineas.length - 1];
    if (ultima && Math.abs(ultima.y - it.y) <= 6) {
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

function parsearLineaProductoPdf(texto, categoriasDisponibles) {
  // Buscar precio (ej: $12.50, 12,50$, USD 15.00, 14.50)
  const matchPrecio =
    texto.match(/(?:\$|USD\s*)\s*(\d{1,5}(?:[.,]\d{1,2})?)/i) ||
    texto.match(/(\d{1,5}[.,]\d{2})\s*(?:\$|USD)/i) ||
    texto.match(/\b(\d{1,4}[.,]\d{2})\b/);

  const precio = matchPrecio ? limpiarNumero(matchPrecio[1]) : 0;

  // Buscar código/referencia alfanumérica (ej: REP-001, BKR6EIX, 12345-ABC)
  const matchCod = texto.match(/\b([A-Z]{1,5}[-./]?\d{2,7}[A-Z0-9-]*|\d{3,6}-[A-Z0-9]{1,5})\b/);
  const codigo = matchCod ? matchCod[1].toUpperCase() : '';

  // Limpiar nombre quitando el precio y símbolos sobrantes
  let nombre = texto;
  if (matchPrecio) nombre = nombre.replace(matchPrecio[0], ' ');
  if (matchCod) nombre = nombre.replace(matchCod[0], ' ');
  nombre = nombre
    .replace(/\b(ref|cod|codigo|precio|usd|bcv|binance|disponible|stock)\s*:?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (nombre.length < 3 && !codigo) return null;

  return {
    codigo_interno: codigo,
    referencia: codigo,
    nombre: nombre || codigo,
    marca: '',
    categoria: detectarCategoriaPorTexto(texto, categoriasDisponibles),
    unidad_medida: detectarUnidadPorTexto('', texto),
    precio,
    stock: 0,
    stock_minimo: 5,
    vehiculos_compatibles: '',
    ubicacion: '',
    descripcion: '',
  };
}

export async function analizarCatalogoPdf(file, categoriasDisponibles = [], onProgreso) {
  if (onProgreso) onProgreso('Abriendo catálogo PDF...');
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const maxPaginas = Math.min(pdf.numPages, 35);
  const productos = [];
  let totalImagenes = 0;

  for (let p = 1; p <= maxPaginas; p++) {
    if (onProgreso) onProgreso(`Analizando página ${p} de ${maxPaginas} (texto y fotos)...`);
    const pagina = await pdf.getPage(p);
    const viewport = pagina.getViewport({ scale: 1 });

    const [textContent, imagenesPag] = await Promise.all([
      pagina.getTextContent(),
      extraerImagenesDePaginaPdf(pagina, p),
    ]);
    totalImagenes += imagenesPag.length;

    const lineas = agruparLineasTextoPdf(textContent, viewport.height);
    const candidatosPag = [];

    for (const linea of lineas) {
      const t = linea.texto;
      // Saltar encabezados repetitivos o números de página
      if (t.length < 4 || /^(p[áa]gina|page|cat[áa]logo|lista de precios|\d+)$/i.test(t)) continue;

      const tienePrecioOCodigo =
        /(\$|USD|\d+[.,]\d{2})/i.test(t) ||
        /\b([A-Z]{2,5}[-./]?\d{2,7}[A-Z0-9-]*)\b/.test(t);

      if (tienePrecioOCodigo) {
        const parsed = parsearLineaProductoPdf(t, categoriasDisponibles);
        if (parsed) {
          candidatosPag.push({ ...parsed, _y: linea.y, _x: linea.x, _pagina: p });
        }
      }
    }

    // Asociar cada producto de la página con su imagen embebida más cercana
    for (const prod of candidatosPag) {
      let mejorImg = null;
      let mejorDist = Infinity;

      for (const img of imagenesPag) {
        if (img.usada) continue;
        const dist = Math.hypot((img.y - prod._y) * 1.4, (img.x - prod._x) * 0.4);
        if (dist < mejorDist && dist < 260) {
          mejorDist = dist;
          mejorImg = img;
        }
      }

      if (mejorImg) mejorImg.usada = true;

      productos.push({
        _tempId: `pdf_${p}_${productos.length}`,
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

    // Si en una página hubo fotos pero el texto era imagen (PDF escaneado), crear tarjetas con las fotos para editar rápido
    if (candidatosPag.length === 0 && imagenesPag.length > 0) {
      imagenesPag.forEach((img, idx) => {
        productos.push({
          _tempId: `pdf_img_${p}_${idx}`,
          seleccionado: true,
          codigo_interno: `PDF-P${p}-${idx + 1}`,
          nombre: `Producto Página ${p} #${idx + 1}`,
          referencia: '',
          marca: '',
          categoria: categoriasDisponibles[0] || 'Partes de Carros',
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

  return {
    tipoArchivo: 'pdf',
    nombreArchivo: file.name,
    encabezados: [],
    mapeoInicial: {},
    filasCrudas: [],
    productos,
    totalImagenesDetectadas: totalImagenes,
  };
}