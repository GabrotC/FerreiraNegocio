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
    'telefono', 'telefonos', 'telefonos/movil', 'telefono/movil', 'telf', 'telf.', 'tel',
    'tel.', 'celular', 'movil', 'whatsapp', 'tlf',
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

const ZONAS_CONOCIDAS = [
  { regex: /\b(los teques)\b/i, nombre: 'Los Teques' },
  { regex: /\b(carrizal)\b/i, nombre: 'Carrizal' },
  { regex: /\b(san antonio de los altos)\b/i, nombre: 'San Antonio de los Altos' },
  { regex: /\b(guarenas)\b/i, nombre: 'Guarenas' },
  { regex: /\b(guatire)\b/i, nombre: 'Guatire' },
  { regex: /\b(cua|charallave|ocumare|santa teresa|santa lucia|valles del tuy)\b/i, nombre: 'Valles del Tuy' },
  { regex: /\b(la guaira|vargas|catia la mar|maiquetia)\b/i, nombre: 'La Guaira' },
  { regex: /\b(caracas|distrito capital|libertador|chacao|baruta|el hatillo|petare|catia|montalban|paraiso|la vega|coche|el valle|la urbina|la castellana|bello monte|altamira|sabana grande|23 de enero|las adjuntas|el silen[cs]io|los magallanes)\b/i, nombre: 'Caracas' },
  { regex: /\b(valencia|naguanagua|san diego|guacara|puerto cabello|carabobo)\b/i, nombre: 'Carabobo' },
  { regex: /\b(maracay|turmero|cagua|la victoria|aragua)\b/i, nombre: 'Aragua' },
  { regex: /\b(barquisimeto|cabudare|lara)\b/i, nombre: 'Lara' },
  { regex: /\b(maracaibo|san francisco|cabimas|zulia)\b/i, nombre: 'Zulia' },
  { regex: /\b(barcelona|puerto la cruz|lecheria|anaco|el tigre|anzoategui)\b/i, nombre: 'Anzoátegui' },
  { regex: /\b(puerto ordaz|san felix|ciudad bolivar|bolivar)\b/i, nombre: 'Bolívar' },
  { regex: /\b(maturin|monagas)\b/i, nombre: 'Monagas' },
  { regex: /\b(cumana|carupano|sucre)\b/i, nombre: 'Sucre' },
  { regex: /\b(porlamar|margarita|nueva esparta)\b/i, nombre: 'Nueva Esparta' },
  { regex: /\b(san cristobal|tachira)\b/i, nombre: 'Táchira' },
  { regex: /\b(merida|el vigia)\b/i, nombre: 'Mérida' },
  { regex: /\b(trujillo|valera|bocono)\b/i, nombre: 'Trujillo' },
  { regex: /\b(coro|punto fijo|falcon)\b/i, nombre: 'Falcón' },
  { regex: /\b(barinas)\b/i, nombre: 'Barinas' },
  { regex: /\b(acarigua|araure|guanare|portuguesa)\b/i, nombre: 'Portuguesa' },
  { regex: /\b(san felipe|yaracuy)\b/i, nombre: 'Yaracuy' },
  { regex: /\b(san juan de los morros|calabozo|valle de la pascua|guarico)\b/i, nombre: 'Guárico' },
  { regex: /\b(san fernando|apure)\b/i, nombre: 'Apure' },
  { regex: /\b(miranda)\b/i, nombre: 'Miranda' },
];

const REGEX_TEL_GLOBAL =
  /(?:\+?58[\s.-]?)?(?:0?(?:4(?:12|14|16|24|26)|2\d{2}))[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}|(?:\+?58[\s.-]?)?(?:0?(?:4(?:12|14|16|24|26)|2\d{2}))[\s.-]?\d{7}/g;

function normalizar(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/_.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function esTextoLeyenda(texto) {
  const t = normalizar(texto);
  if (!t) return false;
  if (/^leyenda\b/.test(t)) return true;
  if (/\bleyenda\b/.test(t) && /\b(tipo de cliente|contribuyente|consumidor final|exportacion)\b/.test(t)) {
    return true;
  }
  if (/\binterno no gravable\b/.test(t)) return true;
  if (/\bconsumidor final\b/.test(t) && /\bcontribuyente\b/.test(t)) return true;
  if (/\bcont\s+contribuyente\b/.test(t) || /\bconf\s+consumidor\b/.test(t) || /\bcoes\s+contribuyente\b/.test(t)) {
    return true;
  }
  return false;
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

function detectarZonaDeDireccion(direccion) {
  const txt = normalizar(direccion);
  if (!txt) return '';
  for (const z of ZONAS_CONOCIDAS) {
    if (z.regex.test(txt)) return z.nombre;
  }
  return '';
}

export function normalizarCodigoCliente(valor) {
  const limpio = String(valor || '')
    .toUpperCase()
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, '')
    .trim();
  if (!limpio) return '';

  const mPref = limpio.match(/^([A-Z]{1,4})-?(\d{1,6})$/);
  if (mPref) {
    const letras = mPref[1];
    const num = mPref[2].padStart(4, '0');
    return `${letras}-${num}`;
  }
  return limpio;
}

export function formatearCodigosMasivo(lista, { prefijo = 'CL', soloNumericos = true } = {}) {
  const prefLimpio =
    String(prefijo || 'CL')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'CL';

  const usados = new Set();
  let correlativo = 1;

  if (soloNumericos) {
    lista.forEach((it) => {
      const cod = normalizarCodigoCliente(it.codigo_interno);
      if (!it.seleccionado || !/^\d+$/.test(cod)) {
        if (cod) usados.add(cod);
      }
    });
  }

  return lista.map((it) => {
    if (!it.seleccionado) return it;
    const codActual = normalizarCodigoCliente(it.codigo_interno);

    if (soloNumericos) {
      if (!/^\d+$/.test(codActual)) return { ...it, codigo_interno: codActual };
      const num = parseInt(codActual, 10);
      let nuevo = `${prefLimpio}-${String(isNaN(num) ? correlativo++ : num).padStart(4, '0')}`;
      let extra = 2;
      while (usados.has(nuevo)) {
        nuevo = `${prefLimpio}-${String(num).padStart(4, '0')}-${extra++}`;
      }
      usados.add(nuevo);
      return { ...it, codigo_interno: nuevo };
    }

    let nuevo = `${prefLimpio}-${String(correlativo).padStart(4, '0')}`;
    while (usados.has(nuevo)) {
      correlativo += 1;
      nuevo = `${prefLimpio}-${String(correlativo).padStart(4, '0')}`;
    }
    correlativo += 1;
    usados.add(nuevo);
    return { ...it, codigo_interno: nuevo };
  });
}

function formatearUnTelefono(raw) {
  const limpio = String(raw || '').trim();
  if (!limpio) return '';
  let digitos = limpio.replace(/\D/g, '');
  if (digitos.startsWith('58') && digitos.length === 12) {
    digitos = `0${digitos.slice(2)}`;
  } else if (digitos.length === 10 && /^[24]/.test(digitos)) {
    digitos = `0${digitos}`;
  }

  if (digitos.length === 11 && digitos.startsWith('0')) {
    return `${digitos.slice(0, 4)}-${digitos.slice(4, 7)}-${digitos.slice(7, 9)}-${digitos.slice(9, 11)}`;
  }
  return limpio.replace(/\s+/g, '-');
}

export function extraerTelefonosDeTexto(texto) {
  const crudo = String(texto || '').trim();
  if (!crudo) return [];

  const encontrados = [];
  const vistos = new Set();

  const agregar = (cand) => {
    const formateado = formatearUnTelefono(cand);
    const digitos = formateado.replace(/\D/g, '');
    if (digitos.length < 7) return;
    const clave = digitos.slice(-10);
    if (vistos.has(clave)) return;
    vistos.add(clave);
    encontrados.push(formateado);
  };

  const matches = crudo.match(REGEX_TEL_GLOBAL) || [];
  matches.forEach(agregar);

  if (encontrados.length === 0) {
    crudo
      .split(/[/,;\n|]+/)
      .map((p) => p.replace(/\b(cont\.?|conf\.?|coes\.?|expo\.?|inng\.?)\b/gi, '').trim())
      .forEach((parte) => {
        if (parte.replace(/\D/g, '').length >= 7) {
          agregar(parte);
        }
      });
  }

  return encontrados;
}

export function unirTelefonos(telActual, telNuevo) {
  const lista = [
    ...extraerTelefonosDeTexto(telActual),
    ...extraerTelefonosDeTexto(telNuevo),
  ];
  const unicos = [];
  const vistos = new Set();
  for (const t of lista) {
    const clave = t.replace(/\D/g, '').slice(-10);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    unicos.push(t);
  }
  return unicos.join(' / ');
}

export function contarTelefonos(telStr) {
  return extraerTelefonosDeTexto(telStr).length;
}

export function formatearRif(valor) {
  const crudo = String(valor || '').trim().toUpperCase();
  if (!crudo) return '';
  const limpio = crudo.replace(/[^JVEGPC0-9]/g, '');

  const mLetra = limpio.match(/^([JVEGPC])(\d{6,9})$/);
  if (mLetra) {
    const letra = mLetra[1];
    const digitos = mLetra[2];
    if (digitos.length === 9) {
      return `${letra}-${digitos.slice(0, 8)}-${digitos.slice(8)}`;
    }
    return `${letra}-${digitos}`;
  }

  const mCedula = limpio.match(/^(\d{6,8})$/);
  if (mCedula) {
    return `V-${mCedula[1]}`;
  }

  if (/^\d{1,5}$/.test(limpio)) return '';

  return crudo;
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
  if (esTextoLeyenda(t)) return true;
  if (/^(pagina|pag|page)\s*\d+/.test(t)) return true;
  if (/^\d+\s*(\/|de)\s*\d+$/.test(t)) return true;
  if (/^(listado|reporte|directorio|catalogo)\s+de\s+clientes/.test(t)) return true;
  if (/^(desde\s+cliente|hasta\s+cliente|tipo\s+de\s+cliente|ordenado\s+por)/.test(t)) {
    return true;
  }
  if (/^(fecha|hora|usuario|impreso|emitido|total clientes|total registros)\b/.test(t)) {
    return true;
  }
  const palabrasHeader = ['codigo', 'descripcion', 'razon social', 'cliente', 'rif', 'telefono', 'direccion', 'zona', 'clase'];
  const coincidencias = palabrasHeader.filter((p) => t.includes(p)).length;
  if (coincidencias >= 3 && !/[JVEGPC]-?\s*[\d.]{6,12}/i.test(linea)) return true;
  return false;
}

function extraerDatosDeTextoLinea(lineaCruda) {
  let texto = String(lineaCruda || '').replace(/\s+/g, ' ').trim();

  const mEmail = texto.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const correo = mEmail ? mEmail[0].toLowerCase() : '';
  if (mEmail) texto = texto.replace(mEmail[0], ' ');

  const mRif = texto.match(/\b([JVEGPC])\s*[-.]?\s*(\d{1,3}(?:\.\d{3}){1,2}|\d{6,9})(?:\s*[-.]?\s*(\d))?\b/i);
  let rif = '';
  if (mRif) {
    const digitos = `${mRif[2].replace(/\./g, '')}${mRif[3] || ''}`;
    rif = formatearRif(`${mRif[1]}${digitos}`);
    texto = texto.replace(mRif[0], ' ');
  }

  const telsEncontrados = extraerTelefonosDeTexto(texto);
  const telefono = telsEncontrados.join(' / ');
  if (telsEncontrados.length > 0) {
    texto = texto.replace(REGEX_TEL_GLOBAL, ' ').replace(/\s*\/\s*/g, ' ');
  }

  let codigo_interno = '';
  const mCodInicio = texto.match(/^([A-Z]{0,4}[-.]?\d{1,7}[A-Z0-9-]*)\s+(.+)$/i);
  if (mCodInicio && !/^0?4(12|14|16|24|26)/.test(mCodInicio[1])) {
    const candidato = normalizarCodigoCliente(mCodInicio[1]);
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
      if (!actual.zona && actual.direccion) {
        actual.zona = detectarZonaDeDireccion(actual.direccion);
      }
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
      actual.codigo_interno = normalizarCodigoCliente(mCod[1]);
      continue;
    }
    const mRif = linea.match(/^(?:rif|r\.i\.f\.?|c[eé]dula)\s*[:#-]\s*(.+)$/i);
    if (mRif) {
      actual.rif = formatearRif(mRif[1]);
      continue;
    }
    const mTel = linea.match(/^(?:tel[eé]fonos?|telf?\.?|cel\.?|m[oó]vil|whatsapp)\s*[:#-]\s*(.+)$/i);
    if (mTel) {
      actual.telefono = unirTelefonos(actual.telefono, mTel[1]);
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

  const cantEtiquetasCliente = lineas.filter((l) =>
    /^(?:cliente|raz[oó]n\s+social|nombre|empresa)\s*[:#-]\s*.+/i.test(l)
  ).length;
  if (cantEtiquetasCliente >= 2) {
    const porBloques = parsearBloquesConEtiquetas(lineas);
    if (porBloques.length > 0) return porBloques;
  }

  const clientes = [];

  for (const linea of lineas) {
    if (esLineaRuido(linea)) continue;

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
              normalizarCodigoCliente(p) !== extraido.codigo_interno &&
              formatearRif(p) !== extraido.rif &&
              !extraido.telefono.includes(p) &&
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
      if (!extraido.rif && !extraido.codigo_interno && extraido.resto.length < 3 && ultimo) {
        if (extraido.telefono) ultimo.telefono = unirTelefonos(ultimo.telefono, extraido.telefono);
        if (extraido.correo && !ultimo.correo) ultimo.correo = extraido.correo;
        continue;
      }

      let razon = extraido.resto || extraido.rif || extraido.codigo_interno;
      let zona = '';
      const partesGuion = razon.split(/\s+[-–|]\s+/);
      if (
        partesGuion.length >= 2 &&
        partesGuion[0].length >= 4 &&
        partesGuion[partesGuion.length - 1].length <= 32
      ) {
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
      if (extraido.telefono) {
        ultimo.telefono = unirTelefonos(ultimo.telefono, extraido.telefono);
      }
      if (extraido.correo && !ultimo.correo) ultimo.correo = extraido.correo;
      if (extraido.resto.length >= 4) {
        if (!ultimo.direccion) {
          ultimo.direccion = extraido.resto;
        } else if (ultimo.direccion.length < 140) {
          ultimo.direccion = `${ultimo.direccion}, ${extraido.resto}`;
        }
      }
    } else if (extraido.resto.length >= 4) {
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

  return clientes.map((c) => ({
    ...c,
    zona: c.zona || detectarZonaDeDireccion(c.direccion),
  }));
}

function asegurarCodigosUnicos(listaCruda, codigosExistentes = []) {
  const existentes = new Set(
    (codigosExistentes || []).map((c) => normalizarCodigoCliente(c)).filter(Boolean)
  );
  const usadosEnLote = new Set();

  let correlativo = 1;
  existentes.forEach((c) => {
    const m = c.match(/^CL-(\d+)$/);
    if (m) correlativo = Math.max(correlativo, parseInt(m[1], 10) + 1);
  });

  const generarNuevoCodigo = () => {
    let candidato = `CL-${String(correlativo).padStart(4, '0')}`;
    while (existentes.has(candidato) || usadosEnLote.has(candidato)) {
      correlativo += 1;
      candidato = `CL-${String(correlativo).padStart(4, '0')}`;
    }
    correlativo += 1;
    return candidato;
  };

  return (listaCruda || [])
    .filter((c) => {
      const razon = String(c.razon_social || '').trim();
      const cod = String(c.codigo_interno || '').trim();
      const combinado = `${cod} ${razon} ${c.direccion || ''}`;
      if (!razon) return false;
      if (esTextoLeyenda(combinado) || /^leyenda/i.test(cod)) return false;
      return true;
    })
    .map((c, idx) => {
      let cod = normalizarCodigoCliente(c.codigo_interno);
      if (!cod) {
        cod = generarNuevoCodigo();
      } else if (usadosEnLote.has(cod)) {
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
        telefono: unirTelefonos('', c.telefono),
        correo: String(c.correo || '').trim().toLowerCase(),
        zona: String(c.zona || '').trim() || detectarZonaDeDireccion(c.direccion),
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

  const encabezados = (matriz[headerIdx] || []).map(
    (c, i) => String(c || '').trim() || `Col ${i + 1}`
  );
  const mapeo = autoMapearColumnas(encabezados);

  const colsTelefonoExtra = encabezados
    .map((h, idx) => ({ idx, p: puntuarHeader(h, 'telefono') }))
    .filter((x) => x.p >= 50 && x.idx !== mapeo.telefono)
    .map((x) => x.idx);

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
    const cod = normalizarCodigoCliente(get('codigo_interno'));
    if (!razon && !rif && !cod) continue;

    let telUnido = unirTelefonos('', get('telefono'));
    for (const idxExtra of colsTelefonoExtra) {
      telUnido = unirTelefonos(telUnido, fila[idxExtra]);
    }

    const dir = String(get('direccion') || '').trim();
    const zona = String(get('zona') || '').trim() || detectarZonaDeDireccion(dir);

    clientes.push({
      codigo_interno: cod,
      razon_social: razon || rif || cod,
      rif: formatearRif(rif),
      representante: String(get('representante') || '').trim(),
      telefono: telUnido,
      correo: String(get('correo') || '').trim().toLowerCase(),
      zona,
      direccion: dir,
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
// PDF: EXTRACCIÓN POR COORDENADAS DE COLUMNAS (REPORTES TABULARES + MULTILÍNEA)
// ============================================================================
function extraerFilasConCoordenadasPdf(textContent, toleranciaY = 3.2) {
  const items = (textContent.items || [])
    .filter((it) => String(it.str || '').trim() !== '')
    .map((it) => ({
      str: String(it.str).trim(),
      x: it.transform[4],
      y: it.transform[5],
      w: it.width || 0,
    }));

  items.sort((a, b) => b.y - a.y || a.x - b.x);

  const filas = [];
  for (const it of items) {
    const ultima = filas[filas.length - 1];
    if (ultima && Math.abs(ultima.y - it.y) <= toleranciaY) {
      ultima.items.push(it);
    } else {
      filas.push({ y: it.y, items: [it] });
    }
  }

  filas.forEach((f) => {
    f.items.sort((a, b) => a.x - b.x);
    f.texto = f.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  });

  return filas;
}

function agruparTokensEncabezado(items) {
  const grupos = [];
  for (const it of items) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && it.x - ultimo.xFin <= 12) {
      ultimo.str = `${ultimo.str} ${it.str}`.replace(/\s+/g, ' ').trim();
      ultimo.xFin = Math.max(ultimo.xFin, it.x + Math.max(it.w, it.str.length * 4.5));
    } else {
      grupos.push({
        str: it.str,
        x: it.x,
        xFin: it.x + Math.max(it.w, it.str.length * 4.5),
      });
    }
  }
  return grupos;
}

function identificarColumnaHeaderPdf(textoToken, yaTieneRazonSocial) {
  const norm = normalizar(textoToken);
  if (!norm) return null;

  if (/^(c[oó]digo|cod\.?|cod\s+cliente|id)$/.test(norm)) return 'codigo_interno';
  if (/^(descripci[oó]n|raz[oó]n\s+social|nombre|nombre\s+o\s+raz[oó]n|empresa)$/.test(norm)) {
    return 'razon_social';
  }
  if (/^(clase|clasif|grupo|categor[ií]a)$/.test(norm)) return 'clase';
  if (/^(rif|r\.i\.f\.?|c[eé]dula|ci|nit|documento)$/.test(norm)) return 'rif';
  if (/^(direcci[oó]n|domicilio|domicilio\s+fiscal|dir\.?)$/.test(norm)) return 'direccion';
  if (/(tel[eé]fono|m[oó]vil|telf|cel|whatsapp)/.test(norm)) return 'telefono';
  if (/^(zona|ciudad|estado|sector|ruta)$/.test(norm)) return 'zona';
  if (/^(correo|email|e-mail|mail)$/.test(norm)) return 'correo';
  if (/^(representante|contacto|encargado)$/.test(norm)) return 'representante';
  if (/^(l[ií]mite|cr[eé]dito|cupo)$/.test(norm)) return 'limite_credito';
  if (/^(d[ií]as|plazo)$/.test(norm)) return 'dias_credito_default';
  if (/^(tipo\s*cliente|tipo|estatus|condici[oó]n)$/.test(norm)) return 'tipo_cliente';
  if (norm === 'cliente') return yaTieneRazonSocial ? 'tipo_cliente' : 'razon_social';

  return null;
}

function detectarFilaEncabezadoPdf(filas) {
  for (let idx = 0; idx < Math.min(20, filas.length); idx++) {
    const fila = filas[idx];
    const tokens = agruparTokensEncabezado(fila.items);
    const columnas = [];
    const clavesUsadas = new Set();

    for (const tok of tokens) {
      const clave = identificarColumnaHeaderPdf(tok.str, clavesUsadas.has('razon_social'));
      if (clave && !clavesUsadas.has(clave)) {
        clavesUsadas.add(clave);
        columnas.push({ key: clave, x: tok.x, label: tok.str });
      }
    }

    if (
      columnas.length >= 3 &&
      (clavesUsadas.has('razon_social') || (clavesUsadas.has('codigo_interno') && clavesUsadas.has('rif')))
    ) {
      columnas.sort((a, b) => a.x - b.x);
      return { headerY: fila.y, headerIdx: idx, columnas };
    }
  }
  return null;
}

function asignarItemAColumna(itemX, columnas) {
  let elegida = columnas[0];
  for (let i = 0; i < columnas.length; i++) {
    if (itemX >= columnas[i].x - 7) {
      elegida = columnas[i];
    } else {
      break;
    }
  }
  return elegida.key;
}

function esFilaPieOPaginaPdf(texto) {
  const t = normalizar(texto);
  if (!t) return true;
  if (esTextoLeyenda(t)) return true;
  if (/^(pagina|pag|page)\s*\d+/.test(t)) return true;
  if (/^\d+\s*(\/|de)\s*\d+$/.test(t)) return true;
  if (/^(total\s+(de\s+)?clientes|total\s+registros|fin\s+del\s+reporte)/.test(t)) return true;
  if (/^(desde\s+cliente|hasta\s+cliente|tipo\s+de\s+cliente|ordenado\s+por|reporte\s+de\s+clientes)/.test(t)) {
    return true;
  }
  return false;
}

async function analizarClientesPdf(file, onProgreso, cancelRef) {
  if (onProgreso) onProgreso({ texto: 'Abriendo archivo PDF...', actual: 0, total: 1 });
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const totalPaginas = pdf.numPages;

  const clientesTabulares = [];
  const todasLasLineasFallback = [];
  let columnasActivas = null;
  let usoModoTabular = false;
  let caracteresExtraidos = 0;

  try {
    for (let p = 1; p <= totalPaginas; p++) {
      if (cancelRef?.current) break;
      if (onProgreso) {
        onProgreso({
          texto: `Leyendo página ${p} de ${totalPaginas}${usoModoTabular ? ` (${clientesTabulares.length} clientes)` : ''}...`,
          actual: p,
          total: totalPaginas,
        });
      }

      const pagina = await pdf.getPage(p);
      try {
        const textContent = await pagina.getTextContent();
        const filas = extraerFilasConCoordenadasPdf(textContent, 3.2);

        filas.forEach((f) => {
          caracteresExtraidos += f.texto.length;
          todasLasLineasFallback.push(f.texto);
        });

        const headerPag = detectarFilaEncabezadoPdf(filas);
        if (headerPag) {
          columnasActivas = headerPag.columnas;
          usoModoTabular = true;
        }

        if (columnasActivas) {
          const inicioIdx = headerPag ? headerPag.headerIdx + 1 : 0;

          for (let i = inicioIdx; i < filas.length; i++) {
            const fila = filas[i];
            if (headerPag && fila.y >= headerPag.headerY - 2) continue;
            if (esFilaPieOPaginaPdf(fila.texto)) continue;

            const celdas = {};
            for (const it of fila.items) {
              const colKey = asignarItemAColumna(it.x, columnasActivas);
              celdas[colKey] = celdas[colKey] ? `${celdas[colKey]} ${it.str}` : it.str;
            }

            const cod = normalizarCodigoCliente(celdas.codigo_interno);
            const razon = String(celdas.razon_social || '').trim();
            const rifRaw = String(celdas.rif || '').trim();
            const dir = String(celdas.direccion || '').trim();
            const telRaw = String(celdas.telefono || '').trim();
            const telExtraDeTipo = extraerTelefonosDeTexto(celdas.tipo_cliente).join(' / ');
            const telFila = unirTelefonos(telRaw, telExtraDeTipo);
            const zona = String(celdas.zona || '').trim();
            const correo = String(celdas.correo || '').trim().toLowerCase();
            const rep = String(celdas.representante || '').trim();
            const tipoCli = String(celdas.tipo_cliente || '').trim();

            if (!cod && !razon && !rifRaw && !dir && !telFila && !zona && !correo) continue;
            if (esTextoLeyenda(`${cod} ${razon} ${dir}`)) continue;

            const ultimo = clientesTabulares[clientesTabulares.length - 1];
            const iniciaNuevo =
              Boolean(cod) ||
              !ultimo ||
              (Boolean(razon) && (Boolean(rifRaw) || Boolean(tipoCli)));

            if (iniciaNuevo) {
              const rifLimpio =
                rifRaw && rifRaw.toUpperCase() === cod && /^\d{1,5}$/.test(rifRaw)
                  ? ''
                  : formatearRif(rifRaw);

              clientesTabulares.push({
                codigo_interno: cod,
                razon_social: razon || rifLimpio || cod,
                rif: rifLimpio,
                representante: rep,
                telefono: telFila,
                correo,
                zona,
                direccion: dir,
                limite_credito: celdas.limite_credito
                  ? Math.max(0, limpiarNumero(celdas.limite_credito))
                  : 0,
                dias_credito_default: celdas.dias_credito_default
                  ? Math.max(0, Math.round(limpiarNumero(celdas.dias_credito_default)))
                  : 15,
              });
            } else {
              if (razon) {
                ultimo.razon_social = `${ultimo.razon_social} ${razon}`.replace(/\s+/g, ' ').trim();
              }
              if (dir) {
                ultimo.direccion = ultimo.direccion
                  ? `${ultimo.direccion} ${dir}`.replace(/\s+/g, ' ').trim()
                  : dir;
              }
              if (telFila) {
                ultimo.telefono = unirTelefonos(ultimo.telefono, telFila);
              }
              if (rifRaw && !ultimo.rif) {
                ultimo.rif = formatearRif(rifRaw);
              }
              if (zona && !ultimo.zona) {
                ultimo.zona = zona;
              }
              if (correo && !ultimo.correo) {
                ultimo.correo = correo;
              }
              if (rep && !ultimo.representante) {
                ultimo.representante = rep;
              }
            }
          }
        }
      } finally {
        if (typeof pagina.cleanup === 'function') pagina.cleanup();
      }
    }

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
            .forEach((l) => todasLasLineasFallback.push(l));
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

  if (usoModoTabular && clientesTabulares.length > 0) {
    return {
      clientes: clientesTabulares.map((c) => ({
        ...c,
        zona: c.zona || detectarZonaDeDireccion(c.direccion),
      })),
      totalPaginas,
      modoTabular: true,
      textoMuestra: '',
    };
  }

  return {
    clientes: parsearLineasTextoClientes(todasLasLineasFallback),
    totalPaginas,
    modoTabular: false,
    textoMuestra: todasLasLineasFallback.slice(0, 20).join('\n'),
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
    detalleFormato = res.modoTabular
      ? `PDF Tabular (${res.totalPaginas} pág.)`
      : `PDF (${res.totalPaginas} pág.)`;
    clientesCrudos = res.clientes;
    textoMuestra = res.textoMuestra;
  } else if (
    tipo.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|bmp|gif|tif|tiff)$/.test(nombre)
  ) {
    detalleFormato = 'Imagen (OCR automático)';
    if (onProgreso) {
      onProgreso({ texto: 'Leyendo texto de la imagen con OCR...', actual: 20, total: 100 });
    }
    const texto = await ejecutarOcrImagen(file, (pct) => {
      if (onProgreso) {
        onProgreso({ texto: `Leyendo imagen con OCR (${pct}%)...`, actual: pct, total: 100 });
      }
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
      telefono: unirTelefonos(item.telefono || '', item.telefono2 || item.movil || ''),
      correo: item.correo || item.email || '',
      zona: item.zona || item.ciudad || '',
      direccion: item.direccion || '',
      limite_credito: limpiarNumero(item.limite_credito || item.credito || 0),
      dias_credito_default: parseInt(item.dias_credito_default || item.dias || 15, 10) || 15,
    }));
  } else {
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
      texto = extraerFilasConCoordenadasPdf(tc, 4)
        .map((f) => f.texto)
        .join('\n');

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

  const mRif = texto.match(/\b([JVEGPC])\s*[-.]?\s*(\d{1,3}(?:\.\d{3}){1,2}|\d{6,9})(?:\s*[-.]?\s*(\d))?\b/i);
  const rif = mRif ? formatearRif(`${mRif[1]}${mRif[2].replace(/\./g, '')}${mRif[3] || ''}`) : '';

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
      const sig =
        lineas[i + 1] && !/fecha|divisi[oó]n|condici[oó]n/i.test(lineas[i + 1])
          ? ` ${lineas[i + 1]}`
          : '';
      direccion = `${resto}${sig}`.trim();
    }
  }

  return { rif, razon_social, direccion };
}