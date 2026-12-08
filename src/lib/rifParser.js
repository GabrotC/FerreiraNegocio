import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function formatearRif(letra, cuerpo, digito) {
  const num = String(cuerpo || '').replace(/\D/g, '');
  if (digito !== undefined && digito !== '') {
    return `${letra.toUpperCase()}-${num}-${digito}`;
  }
  if (num.length >= 9) {
    return `${letra.toUpperCase()}-${num.slice(0, 8)}-${num.slice(8, 9)}`;
  }
  return `${letra.toUpperCase()}-${num}`;
}

function analizarTextoRif(textoCrudo) {
  const limpio = String(textoCrudo || '')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ');

  const lineas = limpio
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Detectar RIF venezolano (J/V/E/G/P)
  let rif = '';
  const matchRif =
    limpio.match(/\b([JVEGP])\s*[-.]?\s*(\d{8})\s*[-.]?\s*(\d)\b/i) ||
    limpio.match(/\b([JVEGP])\s*[-.]?\s*(\d{7,9})\b/i);

  if (matchRif) {
    rif = formatearRif(matchRif[1], matchRif[2], matchRif[3]);
  }

  // 2. Detectar correo electrónico
  const matchCorreo = limpio.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const correo = matchCorreo ? matchCorreo[0].toLowerCase() : '';

  // 3. Detectar teléfono venezolano
  const matchTel = limpio.match(
    /(?:\+?58[\s.-]?)?(0?(?:412|414|424|416|426|2\d{2}))[\s.-]?(\d{3})[\s.-]?(\d{4})/
  );
  const telefono = matchTel
    ? `${matchTel[1].startsWith('0') ? matchTel[1] : `0${matchTel[1]}`}-${matchTel[2]}${matchTel[3]}`
    : '';

  // 4. Detectar Razón Social (formato comprobante digital SENIAT o etiquetas comunes)
  let razon_social = '';
  const textoUnaLinea = limpio.replace(/\n+/g, ' ');

  const matchEtiquetaNombre =
    textoUnaLinea.match(
      /(?:RAZ[ÓO]N\s+SOCIAL|NOMBRE\s+O\s+RAZ[ÓO]N\s+SOCIAL|APELLIDOS\s+Y\s+NOMBRES)\s*:?\s*([A-ZÁÉÍÓÚÑ0-9.,&\s-]{4,120}?)(?=\s*(?:DOMICILIO|DIRECCI[ÓO]N|FECHA|RIF|GERENCIA|$))/i
    );

  if (matchEtiquetaNombre) {
    razon_social = matchEtiquetaNombre[1].trim();
  } else if (matchRif) {
    // En el comprobante del SENIAT la razón social suele aparecer justo después del RIF
    const idxRif = lineas.findIndex((l) => l.includes(matchRif[0]));
    if (idxRif !== -1) {
      const restoMismaLinea = lineas[idxRif].replace(matchRif[0], '').replace(/^[-:\s]+/, '').trim();
      if (restoMismaLinea.length >= 4 && !/COMPROBANTE|SENIAT|REGISTRO/i.test(restoMismaLinea)) {
        razon_social = restoMismaLinea;
      } else {
        for (let i = idxRif + 1; i < Math.min(idxRif + 4, lineas.length); i++) {
          const cand = lineas[i];
          if (
            cand.length >= 4 &&
            !/DOMICILIO|FECHA|SENIAT|COMPROBANTE|REGISTRO|GERENCIA|FIRMA/i.test(cand)
          ) {
            razon_social = cand;
            break;
          }
        }
      }
    }
  }

  // 5. Detectar Domicilio Fiscal / Dirección
  let direccion = '';
  const matchDir = textoUnaLinea.match(
    /(?:DOMICILIO\s+FISCAL|DIRECCI[ÓO]N(?:\s+FISCAL)?)\s*:?\s*(.{10,240}?)(?=\s*(?:FECHA\s+DE|GERENCIA|FIRMA|CONDICI[ÓO]N|TEL[ÉE]FONO|CORREO|N[ÚU]MERO\s+DE|$))/i
  );
  if (matchDir) {
    direccion = matchDir[1].replace(/\s+/g, ' ').trim();
  }

  // 6. Detectar Zona / Ciudad / Estado dentro de la dirección
  let zona = '';
  const matchZona = (direccion || textoUnaLinea).match(
    /(?:ZONA\s+POSTAL\s+\d+\s*,?\s*)?(CARACAS|MIRANDA|LOS\s+TEQUES|CARRIZAL|SAN\s+ANTONIO|VALENCIA|MARACAY|BARQUISIMETO|MARACAIBO|PUERTO\s+LA\s+CRUZ|BARCELONA|MATUR[ÍI]N|M[ÉE]RIDA|SAN\s+CRIST[ÓO]BAL|PUERTO\s+ORDAZ|CIUDAD\s+BOL[ÍI]VAR|LA\s+GUAIRA|GUARENAS|GUATIRE|CHARALLAVE|C[ÚU]A)/i
  );
  if (matchZona) {
    zona = matchZona[1]
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  return {
    rif,
    razon_social: razon_social.replace(/\s+/g, ' ').trim(),
    direccion,
    telefono,
    correo,
    zona,
    textoCrudo: limpio.slice(0, 1200),
  };
}

async function ejecutarOCR(fuente, onProgreso) {
  const worker = await createWorker('spa', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgreso) {
        onProgreso(`Escaneando texto (${Math.round((m.progress || 0) * 100)}%)...`);
      }
    },
  });
  try {
    const {
      data: { text },
    } = await worker.recognize(fuente);
    return text || '';
  } finally {
    await worker.terminate();
  }
}

export async function extraerDatosRIF(file, onProgreso) {
  let texto = '';

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    if (onProgreso) onProgreso('Leyendo documento PDF...');
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

    const maxPaginas = Math.min(pdf.numPages, 2);
    for (let i = 1; i <= maxPaginas; i++) {
      const pagina = await pdf.getPage(i);
      const contenido = await pagina.getTextContent();
      const textoPag = contenido.items.map((it) => it.str).join(' ');
      texto += `${textoPag}\n`;
    }

    // Si el PDF es escaneado (imagen sin texto seleccionable), aplicar OCR a la página 1
    if (texto.trim().length < 25) {
      if (onProgreso) onProgreso('PDF escaneado detectado, aplicando OCR...');
      const pagina1 = await pdf.getPage(1);
      const viewport = pagina1.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      await pagina1.render({ canvasContext: ctx, viewport }).promise;
      texto = await ejecutarOCR(canvas, onProgreso);
    }
  } else if (file.type.startsWith('image/')) {
    if (onProgreso) onProgreso('Preparando lectura OCR de la imagen...');
    texto = await ejecutarOCR(file, onProgreso);
  } else {
    throw new Error('Formato no soportado. Usa un archivo PDF o una imagen (JPG/PNG).');
  }

  return analizarTextoRif(texto);
}