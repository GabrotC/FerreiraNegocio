import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const ALIAS_CLIENTES = {
  codigo_interno: [
    'codigo', 'codigo interno', 'codigo_interno', 'cod', 'cod.', 'cod cliente',
    'codigo cliente', 'id', 'nro', 'numero', 'clave', 'cli',
  ],
  razon_social: [
    'razon social', 'razon_social', 'nombre', 'cliente', 'empresa', 'denominacion',
    'comercio', 'compania', 'descripcion', 'nombre o razon social', 'titular',
  ],
  rif: [
    'rif', 'r.i.f', 'r.i.f.', 'cedula', 'ci', 'c.i', 'documento', 'nit', 'identificacion',
  ],
  representante: [
    'representante', 'contacto', 'encargado', 'propietario', 'persona contacto', 'vendedor',
  ],
  telefono: [
    'telefono', 'telefonos', 'telf', 'telf.', 'tel', 'tel.', 'celular', 'movil', 'whatsapp', 'tlf',
  ],
  correo: [
    'correo', 'email', 'e-mail', 'mail', 'correo electronico',
  ],
  zona: [
    'zona', 'ciudad', 'estado', 'sector', 'ruta', 'region', 'municipio', 'ubicacion',
  ],
  direccion: [
    'direccion', 'domicilio', 'domicilio fiscal', 'direccion fiscal', 'dir', 'dir.', 'calle',
  ],
  limite_credito: [
    'limite credito', 'limite_credito', 'limite', 'credito', 'cupo', 'monto credito',
  ],
  dias_credito_default: [
    'dias credito', 'dias_credito_default', 'dias', 'plazo', 'plazo dias', 'dias plazo',
  ],
};

function normalizar(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/_.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function limpiarNumero(val) {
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
    str = partes[partes.length - 1].length <= 2 ? str.replace(',', '.') : str.replace(/,/g, '');
  }
  const n = parseFloat(str);
  return isNaN(n) ? 0 : n;
}

export function formatearRif(valor) {
  const limpio = String(valor || '')
    .toUpperCase()
    .replace(/[^JVEGPC0-9]/g, '');
  const m = limpio.match(/^([JVEGPC])(\d{6,9})$/);
  if (!m) return String(valor || '').trim().toUpperCase();
  const letra = m[1];
  const digitos = m[2];
  if (digitos.length === 9) {
    return `${letra}-${digitos.slice(0, 8)}-${digitos.slice(8)}`;
  }
  return `${letra}-${digitos}`;
}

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
    // ignorar al liberar memoria
  }
}

async function ejecutarOcrImagen(fuente, onEstado) {
  const mod = await import('tesseract.js');
  const recognize = mod.recognize || mod.default?.recognize;
  if (typeof recognize !== 'function') {
    throw new Error('Motor OCR no disponible en este navegador.');
  }
  const res = await recognize(fuente, 'spa', {
    logger: (m) => {
      if (onEstado && m?.status === 'recognizing text') {
        onEstado(Math.round((m.progress || 0) * 100));
      }
    },
  });
  return res?.data?.text || '';
}

function puntuarHeader(celda, campo) {
  const norm = normalizar(celda);
  if (!norm) return 0;
  const aliases = ALIAS_CLIENTES[campo] || [];
  if (aliases.includes(norm)) return 100;
  for (const a of aliases) {
    if (norm === a) return 100;
    if (norm.includes(a) && a.length >= 3) return 75;
    if (a.includes(norm) && norm.length >= 3) return 50;
  }
  return 0;
}

function autoMapearColumnas(encabezados) {
  const mapeo = {};
  const usadas = new Set();
  for (const campo of Object.keys(ALIAS_CLIENTES)) {
    let mejorIdx = -1;
    let mejorScore = 0;
    encabezados.forEach((h, idx) => {
      if (usadas.has(idx)) return;
      const p = puntuarHeader(h, campo);
      if (p > mejorScore) {
        mejorScore = p;
        mejorIdx = idx;
      }
    });
    if (mejorIdx !== -1 && mejorScore >= 50) {
      mapeo[campo] = mejorIdx;
      usadas.add(mejorIdx);
    } else {
      mapeo[campo] = -1;
    }
  }
  return mapeo;
}

function esLineaRuido(linea) {
  const t = normalizar(linea);
  if (!t || t.length < 2) return true;
  if (/^(pagina|pag|page)\s*\d+/.test(t)) return true;
  if (/^\d+\s*(\/|de)\s*\d+$/.test(t)) return true;
  if (/^(listado|reporte|directorio|catalogo)\s+de\s+clientes/.test(t)) return true;
  if (/^(fecha|hora|usuario|impreso|emitido|total clientes|total registros)\s*:?/.test(t)) {
    return true;
  }
  // Encabezado típico de tabla
  const palabrasHeader = ['codigo', 'razon social', 'cliente', 'rif', 'telefono', 'direccion', 'zona', 'saldo', 'credito'];
  const coincidencias = palabrasHeader.filter((p) => t.includes(p)).length;
  if (coincidencias >= 3 && !/[JVEGPC]-?\d{7,9}/i.test(linea)) return true;
  return false;
}

function extraerDatosDeTextoLinea(lineaCruda) {
  let texto = String(lineaCruda || '').replace(/\s+/g, ' ').trim();

  // 1. Correo
  const mEmail = texto.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const correo = mEmail ? mEmail[0].toLowerCase() : '';
  if (mEmail) texto = texto.replace(mEmail[0], ' ');

  // 2. RIF / Cédula venezolana
  const mRif = texto.match(/\b([JVEGPC])\s*[-.]?\s*(\d{6,9})(?:\s*[-.]?\s*(\d))?\b/i);
  let rif = '';
  if (mRif) {
    const digitos = `${mRif[2]}${mRif[3] || ''}`;
    rif = formatearRif(`${mRif[1]}${digitos}`);
    texto = texto.replace(mRif[0], ' ');
  }

  // 3. Teléfono venezolano o internacional
  const mTel = texto.match(
    /(?:\+?58[\s.-]?)?(?:0?4(?:12|14|16|24|26)|0?2\d{2})[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b|\b\d{4}[-\s]\d{7}\b/
  );
  const telefono = mTel ? mTel[0].replace(/\s+/g, '').trim() : '';
  if (mTel) texto = texto.replace(mTel[0], ' ');

  // 4. Código al inicio de la línea (ej: 0001, C-001, CLI-012, 1045)
  let codigo_interno = '';
  const mCodInicio = texto.match(/^([A-Z]{0,4}[-.]?\d{1,7}[A-Z0-9-]*)\s+(.+)$/i);
  if (mCodInicio && !/^0?4(12|14|16|24|26)/.test(mCodInicio[1])) {
    const candidato = mCodInicio[1].toUpperCase();
    // Evitar confundir años o números sueltos con texto muy corto
    if (candidato.length <= 12 && mCodInicio[2].trim().length >= 3) {
      codigo_interno = candidato;
      texto = mCodInicio[2].trim();
    }
  }

  texto = texto
    .replace(/\b(rif|r\.i\.f\.?|telf?\.?|tel[eé]fono|cel\.?|correo|email|cod\.?|c[oó]digo)\s*:?/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[-–—|:.,;]+|[-–—|:.,;]+$/g, '')
    .trim();

  return { codigo_interno, rif, telefono, correo, resto: texto };
}

function parsearBloquesConEtiquetas(lineas) {
  const clientes = [];
  let actual = null;

  const guardarActual = () => {
    if (actual && (actual.razon_social || actual.rif)) {
      clientes.push(actual);
    }
    actual = null;
  };

  for (const linea of lineas) {
    if (esLineaRuido(linea)) continue;

    const mNom = linea.match(/^(?:cliente|raz[oó]n\s+social|nombre|empresa)\s*[:#-]\s*(.+)$/i);
    if (mNom) {
      guardarActual();
      actual = {
        codigo_interno: '',
        razon_social: mNom[1].trim(),
        rif: '',
        representante: '',
        telefono: '',
        correo: '',
        zona: '',
        direccion: '',
        limite_credito: 0,
        dias_credito_default: 15,
      };
      continue;
    }

    if (!actual) continue;

    const mCod = linea.match(/^(?:c[oó]digo(?:\s+interno)?|cod\.?)\s*[:#-]\s*(.+)$/i);
    if (mCod) {
      actual.codigo_interno = mCod[1].trim().toUpperCase();
      continue;
    }
    const mRif = linea.match(/^(?:rif|r\.i\.f\.?|c[eé]dula)\s*[:#-]\s*(.+)$/i);
    if (mRif) {
      actual.rif = formatearRif(mRif[1]);
      continue;
    }
    const mTel = linea.match(/^(?:tel[eé]fono|telf?\.?|cel\.?|whatsapp)\s*[:#-]\s*(.+)$/i);
    if (mTel) {
      actual.telefono = mTel[1].trim();
      continue;
    }
    const mMail = linea.match(/^(?:correo|email|e-mail)\s*[:#-]\s*(.+)$/i);
    if (mMail) {
      actual.correo = mMail[1].trim().toLowerCase();
      continue;
    }
    const mZona = linea.match(/^(?:zona|ciudad|estado|sector|ruta)\s*[:#-]\s*(.+)$/i);
    if (mZona) {
      actual.zona = mZona[1].trim();
      continue;
    }
    const mDir = linea.match(/^(?:direcci[oó]n|domicilio(?:\s+fiscal)?|dir\.?)\s*[:#-]\s*(.+)$/i);
    if (mDir) {
      actual.direccion = mDir[1].trim();
      continue;
    }
    const mRep = linea.match(/^(?:representante|contacto|encargado)\s*[:#-]\s*(.+)$/i);
    if (mRep) {
      actual.representante = mRep[1].trim();
      continue;
    }
    const mLim = linea.match(/^(?:l[ií]mite(?:\s+de)?\s+cr[eé]dito|cr[eé]dito|cupo)\s*[:#-]\s*(.+)$/i);
    if (mLim) {
      actual.limite_credito = Math.max(0, limpiarNumero(mLim[1]));
      continue;
    }
  }

  guardarActual();
  return clientes;
}

export function parsearLineasTextoClientes(lineasCrudas) {
  const lineas = (lineasCrudas || [])
    .map((l) => String(l || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (lineas.length === 0) return [];

  // 1. Revisar si el archivo viene en formato de bloques etiquetados (Cliente: ... / RIF: ...)
  const cantEtiquetasCliente = lineas.filter((l) =>
    /^(?:cliente|raz[oó]n\s+social|nombre|empresa)\s*[:#-]\s*.+/i.test(l)
  ).length;
  if (cantEtiquetasCliente >= 2) {
    const porBloques = parsearBloquesConEtiquetas(lineas);
    if (porBloques.length > 0) return porBloques;
  }

  // 2. Formato tabular / listado (típico de PDFs de Profit, Saint, Valery, A2, Galac o TXT)
  const clientes = [];

  for (const linea of lineas) {
    if (esLineaRuido(linea)) continue;

    // Si tiene separadores claros (tabulador, punto y coma o pipe)
    const separador = linea.includes('\t')
      ? '\t'
      : linea.includes('|')
        ? '|'
        : linea.includes(';')
          ? ';'
          : null;

    if (separador) {
      const partes = linea.split(separador).map((p) => p.trim()).filter(Boolean);
      if (partes.length >= 2) {
        const extraido = extraerDatosDeTextoLinea(linea);
        const nombreCandidato =
          partes.find(
            (p) =>
              p.length >= 3 &&
              p.toUpperCase() !== extraido.codigo_interno &&
              formatearRif(p) !== extraido.rif &&
              p !== extraido.telefono &&
              p.toLowerCase() !== extraido.correo
          ) || extraido.resto;

        if (nombreCandidato && nombreCandidato.length >= 2) {
          clientes.push({
            codigo_interno: extraido.codigo_interno,
            razon_social: nombreCandidato,
            rif: extraido.rif,
            representante: '',
            telefono: extraido.telefono,
            correo: extraido.correo,
            zona: '',
            direccion: '',
            limite_credito: 0,
            dias_credito_default: 15,
          });
          continue;
        }
      }
    }

    // Detectar líneas explícitas de dirección/contacto pertenecientes al cliente anterior
    const ultimo = clientes[clientes.length - 1];
    const mDirCont = linea.match(/^(?:dir\.?|direcci[oó]n|domicilio)\s*[:.-]?\s*(.+)$/i);
    if (mDirCont && ultimo && !ultimo.direccion) {
      ultimo.direccion = mDirCont[1].trim();
      continue;
    }
    const mZonaCont = linea.match(/^(?:zona|ciudad|estado|sector)\s*[:.-]?\s*(.+)$/i);
    if (mZonaCont && ultimo && !ultimo.zona) {
      ultimo.zona = mZonaCont[1].trim();
      continue;
    }
    const mRepCont = linea.match(/^(?:contacto|representante|atn\.?)\s*[:.-]?\s*(.+)$/i);
    if (mRepCont && ultimo && !ultimo.representante) {
      ultimo.representante = mRepCont[1].trim();
      continue;
    }

    const extraido = extraerDatosDeTextoLinea(linea);
    const pareceNuevoCliente =
      Boolean(extraido.rif) ||
      Boolean(extraido.codigo_interno) ||
      (extraido.resto.length >= 4 && Boolean(extraido.telefono || extraido.correo));

    if (pareceNuevoCliente) {
      // Si la línea solo traía teléfono/correo sin nombre y ya hay un cliente previo sin esos datos, adjuntarlo
      if (
        !extraido.rif &&
        !extraido.codigo_interno &&
        extraido.resto.length < 3 &&
        ultimo
      ) {
        if (extraido.telefono && !ultimo.telefono) ultimo.telefono = extraido.telefono;
        if (extraido.correo && !ultimo.correo) ultimo.correo = extraido.correo;
        continue;
      }

      // Separar posible zona al final si viene dividida por " - " o " / "
      let razon = extraido.resto || extraido.rif || extraido.codigo_interno;
      let zona = '';
      const partesGuion = razon.split(/\s+[-–|]\s+/);
      if (partesGuion.length >= 2 && partesGuion[0].length >= 4 && partesGuion[partesGuion.length - 1].length <= 32) {
        zona = partesGuion.pop().trim();
        razon = partesGuion.join(' - ').trim();
      }

      clientes.push({
        codigo_interno: extraido.codigo_interno,
        razon_social: razon,
        rif: extraido.rif,
        representante: '',
        telefono: extraido.telefono,
        correo: extraido.correo,
        zona,
        direccion: '',
        limite_credito: 0,
        dias_credito_default: 15,
      });
    } else if (ultimo) {
      // Línea de continuación (ej. dirección debajo de la razón social)
      if (extraido.telefono && !ultimo.telefono) ultimo.telefono = extraido.telefono;
      if (extraido.correo && !ultimo.correo) ultimo.correo = extraido.correo;
      if (extraido.resto.length >= 4) {
        if (!ultimo.direccion) {
          ultimo.direccion = extraido.resto;
        } else if (ultimo.direccion.length < 120) {
          ultimo.direccion = `${ultimo.direccion}, ${extraido.resto}`;
        }
      }
    } else if (extraido.resto.length >= 4) {
      // Lista simple de nombres (uno por línea)
      clientes.push({
        codigo_interno: '',
        razon_social: extraido.resto,
        rif: '',
        representante: '',
        telefono: extraido.telefono,
        correo: extraido.correo,
        zona: '',
        direccion: '',
        limite_credito: 0,
        dias_credito_default: 15,
      });
    }
  }

  return clientes;
}

function asegurarCodigosUnicos(listaCruda, codigosExistentes = []) {
  const existentes = new Set(
    (codigosExistentes || []).map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
  );
  const usadosEnLote = new Set();

  // Calcular correlativo libre para nuevos códigos automáticos CLI-001...
  let correlativo = 1;
  existentes.forEach((c) => {
    const m = c.match(/^CLI-(\d+)$/);
    if (m) correlativo = Math.max(correlativo, parseInt(m[1], 10) + 1);
  });

  const generarNuevoCodigo = () => {
    let candidato = `CLI-${String(correlativo).padStart(3, '0')}`;
    while (existentes.has(candidato) || usadosEnLote.has(candidato)) {
      correlativo += 1;
      candidato = `CLI-${String(correlativo).padStart(3, '0')}`;
    }
    correlativo += 1;
    return candidato;
  };

  return (listaCruda || [])
    .filter((c) => String(c.razon_social || '').trim().length > 0)
    .map((c, idx) => {
      let cod = String(c.codigo_interno || '').trim().toUpperCase();
      if (!cod) {
        cod = generarNuevoCodigo();
      } else if (usadosEnLote.has(cod)) {
        // Evitar duplicados dentro del mismo lote (fallo ON CONFLICT en PostgreSQL)
        let sufijo = 2;
        while (usadosEnLote.has(`${cod}-${sufijo}`)) sufijo += 1;
        cod = `${cod}-${sufijo}`;
      }
      usadosEnLote.add(cod);

      return {
        _tempId: `cli_imp_${idx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        seleccionado: true,
        codigo_interno: cod,
        razon_social: String(c.razon_social || '').trim(),
        rif: c.rif ? formatearRif(c.rif) : '',
        representante: String(c.representante || '').trim(),
        telefono: String(c.telefono || '').trim(),
        correo: String(c.correo || '').trim().toLowerCase(),
        zona: String(c.zona || '').trim(),
        direccion: String(c.direccion || '').trim(),
        limite_credito: Math.max(0, Number(c.limite_credito || 0)),
        dias_credito_default: Math.max(0, parseInt(c.dias_credito_default ?? 15, 10) || 0),
      };
    });
}

// ============================================================================
// EXCEL / CSV / ODS
// ============================================================================
async function analizarClientesExcel(file, onProgreso) {
  if (onProgreso) onProgreso({ texto: 'Leyendo hoja de cálculo...', actual: 30, total: 100 });
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const hoja = wb.Sheets[wb.SheetNames[0]];
  const matriz = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '' });

  if (!matriz || matriz.length === 0) {
    throw new Error('El archivo está vacío.');
  }

  let headerIdx = 0;
  let mejorScore = -1;
  const maxFilasHeader = Math.min(12, matriz.length);

  for (let r = 0; r < maxFilasHeader; r++) {
    const fila = matriz[r] || [];
    if (fila.filter((c) => String(c || '').trim() !== '').length < 2) continue;
    let score = 0;
    for (const celda of fila) {
      for (const campo of Object.keys(ALIAS_CLIENTES)) {
        const p = puntuarHeader(celda, campo);
        if (p >= 50) {
          score += p;
          break;
        }
      }
    }
    if (score > mejorScore) {
      mejorScore = score;
      headerIdx = r;
    }
  }

  const encabezados = (matriz[headerIdx] || []).map((c, i) => String(c || '').trim() || `Col ${i + 1}`);
  const mapeo = autoMapearColumnas(encabezados);

  // Si no detectó encabezados claros, tratar cada fila como texto libre
  if (mapeo.razon_social === -1 && mejorScore < 75) {
    const lineasTexto = matriz
      .map((fila) => fila.map((c) => String(c || '').trim()).filter(Boolean).join('\t'))
      .filter(Boolean);
    return {
      clientes: parsearLineasTextoClientes(lineasTexto),
      textoMuestra: lineasTexto.slice(0, 15).join('\n'),
    };
  }

  const clientes = [];
  for (let r = headerIdx + 1; r < matriz.length; r++) {
    const fila = matriz[r] || [];
    if (!fila.some((c) => String(c || '').trim() !== '')) continue;
    const get = (campo) => {
      const idx = mapeo[campo];
      return idx !== undefined && idx >= 0 ? fila[idx] ?? '' : '';
    };

    const razon = String(get('razon_social') || '').trim();
    const rif = String(get('rif') || '').trim();
    const cod = String(get('codigo_interno') || '').trim().toUpperCase();
    if (!razon && !rif && !cod) continue;

    clientes.push({
      codigo_interno: cod,
      razon_social: razon || rif || cod,
      rif: formatearRif(rif),
      representante: String(get('representante') || '').trim(),
      telefono: String(get('telefono') || '').trim(),
      correo: String(get('correo') || '').trim().toLowerCase(),
      zona: String(get('zona') || '').trim(),
      direccion: String(get('direccion') || '').trim(),
      limite_credito: Math.max(0, limpiarNumero(get('limite_credito'))),
      dias_credito_default:
        get('dias_credito_default') !== ''
          ? Math.max(0, Math.round(limpiarNumero(get('dias_credito_default'))))
          : 15,
    });
  }

  return { clientes, textoMuestra: '' };
}

// ============================================================================
// PDF (TEXTO NATIVO + RESPALDO AUTOMÁTICO CON OCR PARA PDFs ESCANEADOS)
// ============================================================================
function agruparTextoPaginaPdf(textContent) {
  const items = (textContent.items || [])
    .filter((it) => String(it.str || '').trim() !== '')
    .map((it) => ({
      str: String(it.str).trim(),
      x: it.transform[4],
      y: it.transform[5],
    }));

  // En PDF el eje Y crece hacia arriba -> ordenar de mayor Y a menor Y
  items.sort((a, b) => b.y - a.y || a.x - b.x);

  const filas = [];
  for (const it of items) {
    const ultima = filas[filas.length - 1];
    if (ultima && Math.abs(ultima.y - it.y) <= 4.5) {
      ultima.items.push(it);
    } else {
      filas.push({ y: it.y, items: [it] });
    }
  }

  return filas.map((f) => {
    f.items.sort((a, b) => a.x - b.x);
    return f.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  });
}

async function analizarClientesPdf(file, onProgreso, cancelRef) {
  if (onProgreso) onProgreso({ texto: 'Abriendo archivo PDF...', actual: 0, total: 1 });
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const totalPaginas = pdf.numPages;

  const todasLasLineas = [];
  let caracteresExtraidos = 0;

  try {
    // 1. Extracción rápida de texto seleccionable en todas las páginas
    for (let p = 1; p <= totalPaginas; p++) {
      if (cancelRef?.current) break;
      if (onProgreso) {
        onProgreso({
          texto: `Leyendo página ${p} de ${totalPaginas} del PDF...`,
          actual: p,
          total: totalPaginas,
        });
      }
      const pagina = await pdf.getPage(p);
      try {
        const textContent = await pagina.getTextContent();
        const lineasPag = agruparTextoPaginaPdf(textContent);
        lineasPag.forEach((l) => {
          caracteresExtraidos += l.length;
          todasLasLineas.push(l);
        });
      } finally {
        if (typeof pagina.cleanup === 'function') pagina.cleanup();
      }
    }

    // 2. Si el PDF es escaneado (sin texto seleccionable), aplicar OCR automáticamente
    if (caracteresExtraidos < 25 && !cancelRef?.current) {
      const limiteOcr = Math.min(totalPaginas, 40);
      for (let p = 1; p <= limiteOcr; p++) {
        if (cancelRef?.current) break;
        if (onProgreso) {
          onProgreso({
            texto: `PDF escaneado detectado: leyendo página ${p} de ${limiteOcr} con OCR...`,
            actual: p,
            total: limiteOcr,
          });
        }
        const pagina = await pdf.getPage(p);
        const viewport = pagina.getViewport({ scale: 1.8 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        try {
          await pagina.render({ canvasContext: ctx, viewport }).promise;
          const textoOcr = await ejecutarOcrImagen(canvas);
          textoOcr
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .forEach((l) => todasLasLineas.push(l));
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          if (typeof pagina.cleanup === 'function') pagina.cleanup();
        }
      }
    }
  } finally {
    await cerrarPdfSeguro(pdf, loadingTask);
  }

  return {
    clientes: parsearLineasTextoClientes(todasLasLineas),
    totalPaginas,
    textoMuestra: todasLasLineas.slice(0, 20).join('\n'),
  };
}

// ============================================================================
// PUNTO DE ENTRADA UNIVERSAL: ACEPTA CUALQUIER ARCHIVO DE CLIENTES
// ============================================================================
export async function analizarArchivoClientes(
  file,
  codigosExistentes = [],
  onProgreso,
  cancelRef = null
) {
  if (!file) throw new Error('No se seleccionó ningún archivo.');

  const nombre = (file.name || '').toLowerCase();
  const tipo = (file.type || '').toLowerCase();

  let clientesCrudos = [];
  let detalleFormato = 'Archivo de texto';
  let textoMuestra = '';

  if (
    nombre.endsWith('.xlsx') ||
    nombre.endsWith('.xls') ||
    nombre.endsWith('.csv') ||
    nombre.endsWith('.ods') ||
    tipo.includes('spreadsheet') ||
    tipo.includes('excel') ||
    tipo === 'text/csv'
  ) {
    detalleFormato = 'Hoja de cálculo (Excel / CSV)';
    const res = await analizarClientesExcel(file, onProgreso);
    clientesCrudos = res.clientes;
    textoMuestra = res.textoMuestra;
  } else if (nombre.endsWith('.pdf') || tipo === 'application/pdf') {
    const res = await analizarClientesPdf(file, onProgreso, cancelRef);
    detalleFormato = `PDF (${res.totalPaginas} pág.)`;
    clientesCrudos = res.clientes;
    textoMuestra = res.textoMuestra;
  } else if (
    tipo.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|bmp|gif|tif|tiff)$/.test(nombre)
  ) {
    detalleFormato = 'Imagen (OCR automático)';
    if (onProgreso) onProgreso({ texto: 'Leyendo texto de la imagen con OCR...', actual: 20, total: 100 });
    const texto = await ejecutarOcrImagen(file, (pct) => {
      if (onProgreso) onProgreso({ texto: `Leyendo imagen con OCR (${pct}%)...`, actual: pct, total: 100 });
    });
    const lineas = texto.split(/\r?\n/);
    clientesCrudos = parsearLineasTextoClientes(lineas);
    textoMuestra = lineas.slice(0, 20).join('\n');
  } else if (nombre.endsWith('.json') || tipo.includes('json')) {
    detalleFormato = 'Archivo JSON';
    const raw = await file.text();
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : parsed?.clientes || parsed?.data || [];
    clientesCrudos = arr.map((item) => ({
      codigo_interno: item.codigo_interno || item.codigo || '',
      razon_social: item.razon_social || item.nombre || item.cliente || '',
      rif: item.rif || '',
      representante: item.representante || item.contacto || '',
      telefono: item.telefono || '',
      correo: item.correo || item.email || '',
      zona: item.zona || item.ciudad || '',
      direccion: item.direccion || '',
      limite_credito: limpiarNumero(item.limite_credito || item.credito || 0),
      dias_credito_default: parseInt(item.dias_credito_default || item.dias || 15, 10) || 15,
    }));
  } else {
    // Cualquier otro archivo (.txt, .tsv, .xml, .dat, etc.): leer como texto plano
    detalleFormato = 'Archivo de texto / datos';
    if (onProgreso) onProgreso({ texto: 'Leyendo contenido del archivo...', actual: 50, total: 100 });
    const raw = await file.text();
    const lineas = raw.split(/\r?\n/);
    clientesCrudos = parsearLineasTextoClientes(lineas);
    textoMuestra = lineas.slice(0, 20).join('\n');
  }

  const clientesFinales = asegurarCodigosUnicos(clientesCrudos, codigosExistentes);

  return {
    nombreArchivo: file.name,
    detalleFormato,
    clientes: clientesFinales,
    textoMuestra,
  };
}

// ============================================================================
// LECTOR INDIVIDUAL DE RIF DESDE PDF O FOTO (PARA EL FORMULARIO NUEVO CLIENTE)
// ============================================================================
export async function extraerDatosDeDocumentoRif(file) {
  if (!file) return {};
  const nombre = (file.name || '').toLowerCase();
  const tipo = (file.type || '').toLowerCase();
  let texto = '';

  if (nombre.endsWith('.pdf') || tipo === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    try {
      const pagina = await pdf.getPage(1);
      const tc = await pagina.getTextContent();
      texto = agruparTextoPaginaPdf(tc).join('\n');

      if (texto.trim().length < 20) {
        const viewport = pagina.getViewport({ scale: 1.8 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await pagina.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        texto = await ejecutarOcrImagen(canvas);
        canvas.width = 0;
        canvas.height = 0;
      }
      if (typeof pagina.cleanup === 'function') pagina.cleanup();
    } finally {
      await cerrarPdfSeguro(pdf, loadingTask);
    }
  } else if (tipo.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp)$/.test(nombre)) {
    texto = await ejecutarOcrImagen(file);
  } else {
    texto = await file.text();
  }

  const mRif = texto.match(/\b([JVEGPC])\s*[-.]?\s*(\d{6,9})(?:\s*[-.]?\s*(\d))?\b/i);
  const rif = mRif ? formatearRif(`${mRif[1]}${mRif[2]}${mRif[3] || ''}`) : '';

  let razon_social = '';
  let direccion = '';

  const lineas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (!razon_social && mRif && l.toUpperCase().includes(mRif[2])) {
      const resto = l.replace(mRif[0], '').replace(/^(rif|r\.i\.f\.?)\s*:?/i, '').trim();
      if (resto.length >= 4) razon_social = resto;
      else if (lineas[i + 1] && !/domicilio|fecha/i.test(lineas[i + 1])) razon_social = lineas[i + 1];
    }
    if (!direccion && /domicilio\s+fiscal/i.test(l)) {
      const resto = l.replace(/domicilio\s+fiscal\s*:?/i, '').trim();
      const sig = lineas[i + 1] && !/fecha|divisi[oó]n|condici[oó]n/i.test(lineas[i + 1]) ? ` ${lineas[i + 1]}` : '';
      direccion = `${resto}${sig}`.trim();
    }
  }

  return { rif, razon_social, direccion };
}