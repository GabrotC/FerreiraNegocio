import { useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import {
  Building2, Plus, Search, Upload, FileSpreadsheet, FileText, Pencil, Trash2,
  Check, X, AlertCircle, CheckCircle2, Phone, Mail, MapPin, User, ShieldAlert,
  Wallet, ExternalLink, Loader2, Sparkles, ChevronLeft, ChevronRight, StopCircle,
  Ban, Hash,
} from 'lucide-react';
import {
  analizarArchivoClientes,
  extraerDatosDeDocumentoRif,
  formatearRif,
  formatearCodigosMasivo,
  normalizarCodigoCliente,
  contarTelefonos,
  unirTelefonos,
} from '../lib/clientesImporter';

const POR_PAGINA_DIR = 50;
const POR_PAGINA_IMP = 40;

export default function Clientes({
  esAdmin,
  clientes = [],
  ventas = [],
  onCrearCliente,
  onActualizarCliente,
  onEliminarCliente,
  onImportarClientesMasivo,
  onIrACobranzas,
}) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroZona, setFiltroZona] = useState('todas');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [paginaDir, setPaginaDir] = useState(1);

  const [mostrarForm, setMostrarForm] = useState(false);
  const [formCli, setFormCli] = useState({
    codigo_interno: '',
    razon_social: '',
    rif: '',
    representante: '',
    telefono: '',
    correo: '',
    zona: '',
    direccion: '',
    limite_credito: '0',
    dias_credito_default: '15',
  });
  const [archivoRif, setArchivoRif] = useState(null);
  const [leyendoRif, setLeyendoRif] = useState(false);

  const [editando, setEditando] = useState(null);
  const [editArchivoRif, setEditArchivoRif] = useState(null);

  const [modalMasivo, setModalMasivo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [progresoAnalisis, setProgresoAnalisis] = useState({
    activo: false,
    texto: '',
    actual: 0,
    total: 1,
  });
  const [resMasivo, setResMasivo] = useState(null);
  const [itemsMasivo, setItemsMasivo] = useState([]);
  const [busquedaMasivo, setBusquedaMasivo] = useState('');
  const [paginaMasivo, setPaginaMasivo] = useState(1);
  const [prefijoCodigoMasivo, setPrefijoCodigoMasivo] = useState('CL');
  const [zonaMasiva, setZonaMasiva] = useState('');
  const [creditoMasivo, setCreditoMasivo] = useState('');
  const [diasMasivo, setDiasMasivo] = useState('');
  const [importandoMasivo, setImportandoMasivo] = useState(false);
  const [progresoSubida, setProgresoSubida] = useState({
    actual: 0,
    total: 0,
    fallidos: 0,
    texto: '',
  });
  const [errorMasivo, setErrorMasivo] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const inputMasivoRef = useRef(null);
  const cancelAnalisisRef = useRef(false);

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 6000);
  };

  const saldosPorCliente = useMemo(() => {
    const mapa = {};
    const ahora = Date.now();
    (ventas || []).forEach((v) => {
      if (v.estado !== 'aprobado' || !v.cliente_id) return;
      const tot = Number(v.total || 0);
      const pag = v.estado_pago === 'pagado' ? tot : Number(v.monto_pagado || 0);
      const saldo = Math.max(0, Number((tot - pag).toFixed(2)));
      if (!mapa[v.cliente_id]) mapa[v.cliente_id] = { saldo: 0, vencidas: 0 };
      mapa[v.cliente_id].saldo += saldo;
      if (saldo > 0.01 && v.fecha_vencimiento && new Date(v.fecha_vencimiento).getTime() < ahora) {
        mapa[v.cliente_id].vencidas += 1;
      }
    });
    return mapa;
  }, [ventas]);

  const clientesEnriquecidos = useMemo(() => {
    return (clientes || []).map((c) => {
      const info = saldosPorCliente[c.id] || { saldo: 0, vencidas: 0 };
      const limite = Number(c.limite_credito || 0);
      const disponible = Math.max(0, limite - info.saldo);
      const enMoraOSinCredito =
        info.vencidas > 0 || (limite > 0 && info.saldo >= limite) || (limite === 0 && info.saldo > 0);
      return {
        ...c,
        saldoActual: info.saldo,
        cuotasVencidas: info.vencidas,
        limite,
        disponible,
        enMoraOSinCredito,
      };
    });
  }, [clientes, saldosPorCliente]);

  const zonasDisponibles = useMemo(() => {
    return [...new Set(clientes.map((c) => (c.zona || '').trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );
  }, [clientes]);

  const kpis = useMemo(() => {
    const saldoCartera = clientesEnriquecidos.reduce((a, c) => a + c.saldoActual, 0);
    const sinCreditoMora = clientesEnriquecidos.filter((c) => c.enMoraOSinCredito).length;
    return {
      activos: clientesEnriquecidos.length,
      zonas: zonasDisponibles.length,
      saldoCartera,
      sinCreditoMora,
    };
  }, [clientesEnriquecidos, zonasDisponibles]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clientesEnriquecidos.filter((c) => {
      if (filtroZona !== 'todas' && (c.zona || '').trim() !== filtroZona) return false;
      if (filtroEstado === 'con_saldo' && c.saldoActual <= 0.01) return false;
      if (filtroEstado === 'mora' && !c.enMoraOSinCredito) return false;
      if (filtroEstado === 'al_dia' && c.enMoraOSinCredito) return false;

      if (!q) return true;
      return (
        (c.codigo_interno || '').toLowerCase().includes(q) ||
        (c.razon_social || '').toLowerCase().includes(q) ||
        (c.rif || '').toLowerCase().includes(q) ||
        (c.representante || '').toLowerCase().includes(q) ||
        (c.zona || '').toLowerCase().includes(q) ||
        (c.telefono || '').toLowerCase().includes(q) ||
        (c.correo || '').toLowerCase().includes(q)
      );
    });
  }, [clientesEnriquecidos, filtroZona, filtroEstado, busqueda]);

  const totalPagsDir = Math.max(1, Math.ceil(clientesFiltrados.length / POR_PAGINA_DIR));
  const pagDirSegura = Math.min(paginaDir, totalPagsDir);
  const clientesPagina = useMemo(() => {
    const ini = (pagDirSegura - 1) * POR_PAGINA_DIR;
    return clientesFiltrados.slice(ini, ini + POR_PAGINA_DIR);
  }, [clientesFiltrados, pagDirSegura]);

  const itemsMasivoFiltrados = useMemo(() => {
    const q = busquedaMasivo.trim().toLowerCase();
    if (!q) return itemsMasivo;
    return itemsMasivo.filter(
      (it) =>
        (it.codigo_interno || '').toLowerCase().includes(q) ||
        (it.razon_social || '').toLowerCase().includes(q) ||
        (it.rif || '').toLowerCase().includes(q) ||
        (it.telefono || '').toLowerCase().includes(q) ||
        (it.zona || '').toLowerCase().includes(q)
    );
  }, [itemsMasivo, busquedaMasivo]);

  const totalPagsMasivo = Math.max(1, Math.ceil(itemsMasivoFiltrados.length / POR_PAGINA_IMP));
  const pagMasivoSegura = Math.min(paginaMasivo, totalPagsMasivo);
  const itemsMasivoPagina = useMemo(() => {
    const ini = (pagMasivoSegura - 1) * POR_PAGINA_IMP;
    return itemsMasivoFiltrados.slice(ini, ini + POR_PAGINA_IMP);
  }, [itemsMasivoFiltrados, pagMasivoSegura]);

  const cantConDosTelefonos = useMemo(
    () => itemsMasivo.filter((it) => contarTelefonos(it.telefono) >= 2).length,
    [itemsMasivo]
  );

  const cantCodigosNumericos = useMemo(
    () => itemsMasivo.filter((it) => /^\d+$/.test(String(it.codigo_interno || '').trim())).length,
    [itemsMasivo]
  );

  const siguienteCodigo = useMemo(() => {
    const nums = clientes
      .map((c) => {
        const m = String(c.codigo_interno || '').match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : NaN;
      })
      .filter((n) => !isNaN(n));
    const next = (nums.length > 0 ? Math.max(...nums) : clientes.length) + 1;
    return `CL-${String(next).padStart(4, '0')}`;
  }, [clientes]);

  const handleSubirRifIndividual = async (file, esEdicion = false) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      mostrarAviso('error', 'El archivo del RIF supera 8 MB.');
      return;
    }

    if (esEdicion) setEditArchivoRif(file);
    else setArchivoRif(file);

    setLeyendoRif(true);
    try {
      const datos = await extraerDatosDeDocumentoRif(file);
      if (esEdicion) {
        setEditando((prev) =>
          prev
            ? {
                ...prev,
                rif: prev.rif || datos.rif || '',
                razon_social: prev.razon_social || datos.razon_social || '',
                direccion: prev.direccion || datos.direccion || '',
              }
            : prev
        );
      } else {
        setFormCli((prev) => ({
          ...prev,
          rif: datos.rif || prev.rif,
          razon_social: prev.razon_social || datos.razon_social || '',
          direccion: prev.direccion || datos.direccion || '',
        }));
      }
      if (datos.rif || datos.razon_social) {
        mostrarAviso('ok', 'Datos del RIF leídos automáticamente. Verifica antes de guardar.');
      }
    } catch {
      // Conservar archivo adjunto si falla OCR
    } finally {
      setLeyendoRif(false);
    }
  };

  const handleCrearCliente = async (e) => {
    e.preventDefault();
    if (!formCli.razon_social.trim() || guardando) return;
    setGuardando(true);

    const res = await onCrearCliente({
      codigo_interno: normalizarCodigoCliente(formCli.codigo_interno || siguienteCodigo),
      razon_social: formCli.razon_social.trim(),
      rif: formCli.rif ? formatearRif(formCli.rif) : '',
      representante: formCli.representante.trim(),
      telefono: unirTelefonos('', formCli.telefono) || formCli.telefono.trim(),
      correo: formCli.correo.trim().toLowerCase(),
      zona: formCli.zona.trim(),
      direccion: formCli.direccion.trim(),
      limite_credito: Math.max(0, parseFloat(formCli.limite_credito) || 0),
      dias_credito_default: Math.max(0, parseInt(formCli.dias_credito_default || '15', 10) || 0),
      archivoRif,
    });

    if (res?.ok) {
      mostrarAviso('ok', `Cliente "${formCli.razon_social.trim()}" registrado correctamente.`);
      setFormCli({
        codigo_interno: '',
        razon_social: '',
        rif: '',
        representante: '',
        telefono: '',
        correo: '',
        zona: '',
        direccion: '',
        limite_credito: '0',
        dias_credito_default: '15',
      });
      setArchivoRif(null);
      setMostrarForm(false);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo guardar el cliente');
    }
    setGuardando(false);
  };

  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    if (!editando || guardando) return;
    setGuardando(true);
    const res = await onActualizarCliente(
      editando.id,
      {
        codigo_interno: normalizarCodigoCliente(editando.codigo_interno),
        razon_social: (editando.razon_social || '').trim(),
        rif: editando.rif ? formatearRif(editando.rif) : '',
        representante: (editando.representante || '').trim(),
        telefono: unirTelefonos('', editando.telefono) || (editando.telefono || '').trim(),
        correo: (editando.correo || '').trim().toLowerCase(),
        zona: (editando.zona || '').trim(),
        direccion: (editando.direccion || '').trim(),
        limite_credito: Math.max(0, parseFloat(editando.limite_credito) || 0),
        dias_credito_default: Math.max(0, parseInt(editando.dias_credito_default || '15', 10) || 0),
        documento_rif_url: editando.documento_rif_url || '',
        documento_rif_nombre: editando.documento_rif_nombre || '',
      },
      editArchivoRif
    );
    if (res?.ok) {
      mostrarAviso('ok', 'Cliente actualizado.');
      setEditando(null);
      setEditArchivoRif(null);
    } else {
      mostrarAviso('error', res?.error || 'Error al actualizar cliente');
    }
    setGuardando(false);
  };

  const descargarPlantillaExcel = () => {
    const ejemplo = [
      {
        codigo_interno: 'AZ-0005',
        razon_social: 'REPUESTOS EL PROGRESO C.A.',
        rif: 'J-30123456-7',
        representante: 'Carlos Mendoza',
        telefono: '0212-324-03-70 / 0424-134-40-17',
        correo: 'compras@progreso.com',
        zona: 'Caracas',
        direccion: 'Av. Páez, Local 12',
        limite_credito: 500,
        dias_credito_default: 15,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(ejemplo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes');
    XLSX.writeFile(wb, 'plantilla_clientes.xlsx');
  };

  const reiniciarMasivo = () => {
    cancelAnalisisRef.current = true;
    setResMasivo(null);
    setItemsMasivo([]);
    setBusquedaMasivo('');
    setPaginaMasivo(1);
    setErrorMasivo('');
    setZonaMasiva('');
    setCreditoMasivo('');
    setDiasMasivo('');
    setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
    setProgresoSubida({ actual: 0, total: 0, fallidos: 0, texto: '' });
    if (inputMasivoRef.current) inputMasivoRef.current.value = '';
  };

  const procesarArchivoMasivo = async (file) => {
    if (!file) return;
    cancelAnalisisRef.current = false;
    setErrorMasivo('');
    setResMasivo(null);
    setItemsMasivo([]);
    setPaginaMasivo(1);
    setProgresoAnalisis({
      activo: true,
      texto: `Analizando "${file.name}"...`,
      actual: 0,
      total: 100,
    });

    try {
      const codigosExistentes = clientes.map((c) => c.codigo_interno);
      const res = await analizarArchivoClientes(
        file,
        codigosExistentes,
        (prog) => setProgresoAnalisis({ activo: true, ...prog }),
        cancelAnalisisRef
      );
      setResMasivo(res);
      setItemsMasivo(res.clientes || []);
      if ((res.clientes || []).length === 0) {
        setErrorMasivo(
          'No se detectaron filas de clientes en este archivo. Verifica que el archivo tenga texto legible o columnas de clientes.'
        );
      }
    } catch (err) {
      setErrorMasivo(`No se pudo leer el archivo: ${err.message}`);
    } finally {
      setProgresoAnalisis({ activo: false, texto: '', actual: 0, total: 1 });
    }
  };

  const actualizarItemMasivo = (tempId, campo, valor) => {
    setItemsMasivo((prev) =>
      prev.map((it) => (it._tempId === tempId ? { ...it, [campo]: valor } : it))
    );
  };

  const eliminarItemMasivo = (tempId) => {
    setItemsMasivo((prev) => prev.filter((it) => it._tempId !== tempId));
  };

  const toggleVisiblesMasivo = (marcar) => {
    const ids = new Set(itemsMasivoFiltrados.map((i) => i._tempId));
    setItemsMasivo((prev) =>
      prev.map((it) => (ids.has(it._tempId) ? { ...it, seleccionado: marcar } : it))
    );
  };

  const aplicarFormatoCodigos = (soloNumericos) => {
    const pref = prefijoCodigoMasivo.trim().toUpperCase() || 'CL';
    setItemsMasivo((prev) => formatearCodigosMasivo(prev, { prefijo: pref, soloNumericos }));
  };

  const aplicarZonaMasiva = () => {
    if (!zonaMasiva.trim()) return;
    setItemsMasivo((prev) =>
      prev.map((it) => (it.seleccionado ? { ...it, zona: zonaMasiva.trim() } : it))
    );
  };

  const aplicarCreditoMasivo = () => {
    const val = parseFloat(creditoMasivo);
    if (isNaN(val) || val < 0) return;
    setItemsMasivo((prev) =>
      prev.map((it) => (it.seleccionado ? { ...it, limite_credito: val } : it))
    );
  };

  const aplicarDiasMasivo = () => {
    const val = parseInt(diasMasivo, 10);
    if (isNaN(val) || val < 0) return;
    setItemsMasivo((prev) =>
      prev.map((it) => (it.seleccionado ? { ...it, dias_credito_default: val } : it))
    );
  };

  const seleccionadosMasivo = itemsMasivo.filter(
    (it) => it.seleccionado && String(it.razon_social || '').trim()
  );

  const confirmarImportacionMasiva = async () => {
    if (seleccionadosMasivo.length === 0 || importandoMasivo) return;
    setImportandoMasivo(true);
    setErrorMasivo('');

    const vistos = new Set();
    const loteLimpio = seleccionadosMasivo.map((it, idx) => {
      let cod =
        normalizarCodigoCliente(it.codigo_interno) || `CL-${String(idx + 1).padStart(4, '0')}`;
      if (vistos.has(cod)) {
        let s = 2;
        while (vistos.has(`${cod}-${s}`)) s += 1;
        cod = `${cod}-${s}`;
      }
      vistos.add(cod);

      return {
        codigo_interno: cod,
        razon_social: String(it.razon_social || '').trim(),
        rif: it.rif ? formatearRif(it.rif) : '',
        representante: String(it.representante || '').trim(),
        telefono: unirTelefonos('', it.telefono) || String(it.telefono || '').trim(),
        correo: String(it.correo || '').trim().toLowerCase(),
        zona: String(it.zona || '').trim(),
        direccion: String(it.direccion || '').trim(),
        limite_credito: Math.max(0, Number(it.limite_credito || 0)),
        dias_credito_default: Math.max(0, parseInt(it.dias_credito_default ?? 15, 10) || 0),
        activo: true,
      };
    });

    setProgresoSubida({
      actual: 0,
      total: loteLimpio.length,
      fallidos: 0,
      texto: `Iniciando subida de ${loteLimpio.length} cliente(s)...`,
    });

    const res = await onImportarClientesMasivo(loteLimpio, (prog) => {
      setProgresoSubida(prog);
    });

    setImportandoMasivo(false);

    if (!res?.ok) {
      setErrorMasivo(res?.error || 'Error guardando los clientes en la base de datos.');
      return;
    }

    const cantOk = res.importados ?? loteLimpio.length;
    const cantFail = res.fallidos ?? 0;

    reiniciarMasivo();
    setModalMasivo(false);
    setPaginaDir(1);
    mostrarAviso(
      'ok',
      cantFail > 0
        ? `Se importaron ${cantOk} cliente(s) correctamente (${cantFail} omitido(s) por error: ${res.ultimoError || 'revisar formato'}).`
        : `Se importaron los ${cantOk} cliente(s) correctamente.`
    );
  };

  const pctAnalisis =
    progresoAnalisis.total > 0
      ? Math.min(100, Math.round((progresoAnalisis.actual / progresoAnalisis.total) * 100))
      : 0;

  const pctSubida =
    progresoSubida.total > 0
      ? Math.min(100, Math.round((progresoSubida.actual / progresoSubida.total) * 100))
      : 0;

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  const modalEditarRender =
    esAdmin && editando
      ? createPortal(
          <div
            onClick={() => !guardando && setEditando(null)}
            className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleGuardarEdicion}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h4 className="font-bold text-lg text-slate-800 dark:text-white">Editar Cliente</h4>
                <button
                  type="button"
                  onClick={() => setEditando(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Código Interno
                  </label>
                  <input
                    type="text"
                    required
                    value={editando.codigo_interno || ''}
                    onChange={(e) => setEditando({ ...editando, codigo_interno: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    RIF / Cédula
                  </label>
                  <input
                    type="text"
                    value={editando.rif || ''}
                    onChange={(e) => setEditando({ ...editando, rif: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Razón Social *
                  </label>
                  <input
                    type="text"
                    required
                    value={editando.razon_social || ''}
                    onChange={(e) => setEditando({ ...editando, razon_social: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Representante
                  </label>
                  <input
                    type="text"
                    value={editando.representante || ''}
                    onChange={(e) => setEditando({ ...editando, representante: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Teléfono(s) (separa con /)
                  </label>
                  <input
                    type="text"
                    value={editando.telefono || ''}
                    onChange={(e) => setEditando({ ...editando, telefono: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Correo
                  </label>
                  <input
                    type="email"
                    value={editando.correo || ''}
                    onChange={(e) => setEditando({ ...editando, correo: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Zona
                  </label>
                  <input
                    type="text"
                    value={editando.zona || ''}
                    onChange={(e) => setEditando({ ...editando, zona: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Dirección
                  </label>
                  <input
                    type="text"
                    value={editando.direccion || ''}
                    onChange={(e) => setEditando({ ...editando, direccion: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Límite de Crédito ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editando.limite_credito ?? 0}
                    onChange={(e) => setEditando({ ...editando, limite_credito: e.target.value })}
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Días de Crédito
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="180"
                    value={editando.dias_credito_default ?? 15}
                    onChange={(e) =>
                      setEditando({ ...editando, dias_credito_default: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs">
                <span className="truncate text-slate-600 dark:text-slate-300">
                  {editArchivoRif
                    ? `Nuevo archivo: ${editArchivoRif.name}`
                    : editando.documento_rif_nombre || 'Sin documento RIF adjunto'}
                </span>
                <label className="px-3 py-1.5 bg-indigo-600 text-white font-bold rounded-lg cursor-pointer shrink-0">
                  Subir / Cambiar RIF
                  <input
                    type="file"
                    onChange={(e) => handleSubirRifIndividual(e.target.files?.[0], true)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => setEditando(null)}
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
          </div>,
          document.body
        )
      : null;

  const modalMasivoRender =
    esAdmin && modalMasivo
      ? createPortal(
          <div
            onClick={() => !importandoMasivo && !progresoAnalisis.activo && setModalMasivo(false)}
            className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
            >
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-amber-500/10 via-indigo-500/10 to-transparent shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                      Carga Masiva de Clientes (Cualquier Archivo)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Acepta PDF (tabular o escaneado), Excel, CSV, Imágenes (OCR), TXT y JSON ·
                      Soporta 5.000+ clientes, múltiples teléfonos y códigos XX-0000
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={importandoMasivo}
                  onClick={() => {
                    cancelAnalisisRef.current = true;
                    setModalMasivo(false);
                  }}
                  className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {errorMasivo && (
                  <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMasivo}</span>
                  </div>
                )}

                {!resMasivo && !progresoAnalisis.activo && (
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
                      if (file) procesarArchivoMasivo(file);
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
                      Arrastra tu listado de clientes en PDF, Excel, CSV, foto o texto aquí
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto mt-1.5 leading-relaxed">
                      Detecta automáticamente código interno, razón social, RIF, ambos números de
                      teléfono, zonas y direcciones completas.
                    </p>

                    <label className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl shadow-sm cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      Seleccionar Archivo de Clientes
                      <input
                        ref={inputMasivoRef}
                        type="file"
                        onChange={(e) => procesarArchivoMasivo(e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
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
                    <button
                      type="button"
                      onClick={() => {
                        cancelAnalisisRef.current = true;
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      <StopCircle className="w-4 h-4" /> Detener y usar lo detectado
                    </button>
                  </div>
                )}

                {resMasivo && !progresoAnalisis.activo && (
                  <div className="space-y-3">
                    {importandoMasivo && (
                      <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-800 space-y-2">
                        <div className="flex justify-between text-xs font-bold text-indigo-800 dark:text-indigo-200">
                          <span>{progresoSubida.texto || 'Guardando clientes...'}</span>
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

                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-white">
                          {resMasivo.nombreArchivo}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 font-semibold">
                          {resMasivo.detalleFormato}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
                          {itemsMasivo.length} cliente(s)
                        </span>
                        {cantConDosTelefonos > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                            {cantConDosTelefonos} con 2+ teléfonos
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={importandoMasivo}
                        onClick={reiniciarMasivo}
                        className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-lg cursor-pointer"
                      >
                        Cambiar archivo
                      </button>
                    </div>

                    {itemsMasivo.length > 0 && (
                      <>
                        <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-900 dark:text-amber-200">
                            <Hash className="w-3.5 h-3.5" /> Formato de Código (XX-0000):
                          </span>
                          <input
                            type="text"
                            maxLength={4}
                            value={prefijoCodigoMasivo}
                            onChange={(e) =>
                              setPrefijoCodigoMasivo(
                                e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                              )
                            }
                            placeholder="CL"
                            className="w-16 px-2 py-1 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg font-mono font-bold text-center"
                          />
                          <button
                            type="button"
                            disabled={importandoMasivo}
                            onClick={() => aplicarFormatoCodigos(true)}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold rounded-lg cursor-pointer"
                          >
                            Formatear numéricos ({cantCodigosNumericos}) → {prefijoCodigoMasivo || 'CL'}-0001
                          </button>
                          <button
                            type="button"
                            disabled={importandoMasivo}
                            onClick={() => aplicarFormatoCodigos(false)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg cursor-pointer"
                          >
                            Renumerar todos ({prefijoCodigoMasivo || 'CL'}-0001…)
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <div className="relative flex-1 min-w-[180px] max-w-xs">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                            <input
                              type="text"
                              placeholder="Filtrar clientes detectados..."
                              value={busquedaMasivo}
                              onChange={(e) => {
                                setBusquedaMasivo(e.target.value);
                                setPaginaMasivo(1);
                              }}
                              className="w-full pl-8 pr-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleVisiblesMasivo(true)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
                          >
                            Marcar visibles
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleVisiblesMasivo(false)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
                          >
                            Desmarcar visibles
                          </button>

                          <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                            <input
                              type="text"
                              placeholder="Zona masiva..."
                              value={zonaMasiva}
                              onChange={(e) => setZonaMasiva(e.target.value)}
                              className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs w-28"
                            />
                            <button
                              type="button"
                              onClick={aplicarZonaMasiva}
                              className="px-2.5 py-1.5 bg-indigo-600 text-white rounded-lg font-semibold cursor-pointer"
                            >
                              Aplicar
                            </button>

                            <input
                              type="number"
                              min="0"
                              step="10"
                              placeholder="Crédito $..."
                              value={creditoMasivo}
                              onChange={(e) => setCreditoMasivo(e.target.value)}
                              className="px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs w-24"
                            />
                            <button
                              type="button"
                              onClick={aplicarCreditoMasivo}
                              className="px-2.5 py-1.5 bg-amber-500 text-slate-950 rounded-lg font-bold cursor-pointer"
                            >
                              Aplicar
                            </button>

                            <input
                              type="number"
                              min="0"
                              placeholder="Días..."
                              value={diasMasivo}
                              onChange={(e) => setDiasMasivo(e.target.value)}
                              className="px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs w-16"
                            />
                            <button
                              type="button"
                              onClick={aplicarDiasMasivo}
                              className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer"
                            >
                              Aplicar
                            </button>
                          </div>
                        </div>

                        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                          <div className="overflow-x-auto max-h-[38vh]">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase sticky top-0 z-10">
                                <tr>
                                  <th className="px-2.5 py-2 w-8">OK</th>
                                  <th className="px-2.5 py-2 min-w-[105px]">Código</th>
                                  <th className="px-2.5 py-2 min-w-[190px]">Razón Social *</th>
                                  <th className="px-2.5 py-2 min-w-[110px]">RIF</th>
                                  <th className="px-2.5 py-2 min-w-[215px]">Teléfono(s)</th>
                                  <th className="px-2.5 py-2 min-w-[105px]">Zona</th>
                                  <th className="px-2.5 py-2 min-w-[155px]">Dirección</th>
                                  <th className="px-2.5 py-2 w-24">Límite $</th>
                                  <th className="px-2.5 py-2 w-16">Días</th>
                                  <th className="px-2 py-2 w-8"></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                                {itemsMasivoPagina.map((it) => {
                                  const numTels = contarTelefonos(it.telefono);
                                  return (
                                    <tr
                                      key={it._tempId}
                                      className={
                                        it.seleccionado
                                          ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                          : 'opacity-45'
                                      }
                                    >
                                      <td className="px-2.5 py-2">
                                        <input
                                          type="checkbox"
                                          checked={it.seleccionado}
                                          onChange={(e) =>
                                            actualizarItemMasivo(
                                              it._tempId,
                                              'seleccionado',
                                              e.target.checked
                                            )
                                          }
                                          className="accent-indigo-600 cursor-pointer"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="text"
                                          value={it.codigo_interno}
                                          onChange={(e) =>
                                            actualizarItemMasivo(
                                              it._tempId,
                                              'codigo_interno',
                                              e.target.value.toUpperCase()
                                            )
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px] font-bold"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="text"
                                          value={it.razon_social}
                                          onChange={(e) =>
                                            actualizarItemMasivo(
                                              it._tempId,
                                              'razon_social',
                                              e.target.value
                                            )
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="text"
                                          value={it.rif}
                                          onChange={(e) =>
                                            actualizarItemMasivo(it._tempId, 'rif', e.target.value)
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <div className="flex items-center gap-1">
                                          <input
                                            type="text"
                                            value={it.telefono}
                                            onChange={(e) =>
                                              actualizarItemMasivo(
                                                it._tempId,
                                                'telefono',
                                                e.target.value
                                              )
                                            }
                                            className="flex-1 min-w-0 px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]"
                                          />
                                          {numTels >= 2 && (
                                            <span
                                              title={`${numTels} teléfonos detectados`}
                                              className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] shrink-0"
                                            >
                                              {numTels}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="text"
                                          value={it.zona}
                                          onChange={(e) =>
                                            actualizarItemMasivo(it._tempId, 'zona', e.target.value)
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="text"
                                          value={it.direccion}
                                          onChange={(e) =>
                                            actualizarItemMasivo(
                                              it._tempId,
                                              'direccion',
                                              e.target.value
                                            )
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="number"
                                          min="0"
                                          step="0.01"
                                          value={it.limite_credito}
                                          onChange={(e) =>
                                            actualizarItemMasivo(
                                              it._tempId,
                                              'limite_credito',
                                              parseFloat(e.target.value) || 0
                                            )
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2">
                                        <input
                                          type="number"
                                          min="0"
                                          value={it.dias_credito_default}
                                          onChange={(e) =>
                                            actualizarItemMasivo(
                                              it._tempId,
                                              'dias_credito_default',
                                              parseInt(e.target.value, 10) || 0
                                            )
                                          }
                                          className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-semibold"
                                        />
                                      </td>
                                      <td className="px-1.5 py-2 text-right">
                                        <button
                                          type="button"
                                          onClick={() => eliminarItemMasivo(it._tempId)}
                                          className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer"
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

                          {totalPagsMasivo > 1 && (
                            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                              <span className="text-slate-500">
                                Mostrando {(pagMasivoSegura - 1) * POR_PAGINA_IMP + 1} -{' '}
                                {Math.min(
                                  pagMasivoSegura * POR_PAGINA_IMP,
                                  itemsMasivoFiltrados.length
                                )}{' '}
                                de {itemsMasivoFiltrados.length}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={pagMasivoSegura <= 1}
                                  onClick={() => setPaginaMasivo((p) => Math.max(1, p - 1))}
                                  className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                                <span className="font-bold px-2">
                                  {pagMasivoSegura} / {totalPagsMasivo}
                                </span>
                                <button
                                  type="button"
                                  disabled={pagMasivoSegura >= totalPagsMasivo}
                                  onClick={() =>
                                    setPaginaMasivo((p) => Math.min(totalPagsMasivo, p + 1))
                                  }
                                  className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
                <span className="text-xs text-slate-500">
                  Listos para importar:{' '}
                  <strong className="text-slate-800 dark:text-white">
                    {seleccionadosMasivo.length}
                  </strong>{' '}
                  cliente(s)
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={importandoMasivo}
                    onClick={() => {
                      cancelAnalisisRef.current = true;
                      setModalMasivo(false);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      seleccionadosMasivo.length === 0 ||
                      importandoMasivo ||
                      progresoAnalisis.activo
                    }
                    onClick={confirmarImportacionMasiva}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 rounded-xl shadow-sm cursor-pointer"
                  >
                    {importandoMasivo ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Subiendo ({pctSubida}%)...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" /> Importar {seleccionadosMasivo.length} Cliente(s)
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Directorio de Clientes y Crédito
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Código interno, RIF con lectura automática desde PDF/foto, carga masiva universal y
            control de crédito
          </p>
        </div>

        {esAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMostrarForm(!mostrarForm)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              {mostrarForm ? 'Ocultar Formulario' : '+ Nuevo Cliente'}
            </button>

            <button
              type="button"
              onClick={descargarPlantillaExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" /> Plantilla Excel
            </button>

            <button
              type="button"
              onClick={() => {
                reiniciarMasivo();
                setModalMasivo(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 text-xs font-extrabold rounded-xl shadow-xs cursor-pointer transition"
            >
              <Upload className="w-4 h-4" /> Carga Masiva (PDF / Excel / Foto)
            </button>
          </div>
        )}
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Clientes Activos</p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-0.5">
              {kpis.activos}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Zonas Cubiertas</p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-0.5">
              {kpis.zonas}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <MapPin className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Saldo en Cartera</p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
              ${kpis.saldoCartera.toFixed(2)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Sin Crédito / Mora</p>
            <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
              {kpis.sinCreditoMora}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {esAdmin && mostrarForm && (
        <form
          onSubmit={handleCrearCliente}
          className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              Registrar Nuevo Cliente
            </h3>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold cursor-pointer hover:bg-amber-100">
              {leyendoRif ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Leyendo RIF...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  {archivoRif ? `RIF: ${archivoRif.name}` : 'Adjuntar / Leer RIF (PDF o Foto)'}
                </>
              )}
              <input
                type="file"
                onChange={(e) => handleSubirRifIndividual(e.target.files?.[0], false)}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Código Interno
              </label>
              <input
                type="text"
                placeholder={`Auto (${siguienteCodigo})`}
                value={formCli.codigo_interno}
                onChange={(e) => setFormCli({ ...formCli, codigo_interno: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Razón Social / Nombre *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Inversiones El Éxito Grande C.A."
                value={formCli.razon_social}
                onChange={(e) => setFormCli({ ...formCli, razon_social: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                RIF / Cédula
              </label>
              <input
                type="text"
                placeholder="J-30700229-8"
                value={formCli.rif}
                onChange={(e) => setFormCli({ ...formCli, rif: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Representante / Contacto
              </label>
              <input
                type="text"
                placeholder="Nombre del encargado"
                value={formCli.representante}
                onChange={(e) => setFormCli({ ...formCli, representante: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Teléfono(s) (separa con /)
              </label>
              <input
                type="text"
                placeholder="0212-324-03-70 / 0424-134-40-17"
                value={formCli.telefono}
                onChange={(e) => setFormCli({ ...formCli, telefono: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Correo
              </label>
              <input
                type="email"
                placeholder="cliente@correo.com"
                value={formCli.correo}
                onChange={(e) => setFormCli({ ...formCli, correo: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Zona / Ciudad
              </label>
              <input
                type="text"
                placeholder="Ej: Caracas, El Paraíso"
                value={formCli.zona}
                onChange={(e) => setFormCli({ ...formCli, zona: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Dirección Fiscal / Entrega
              </label>
              <input
                type="text"
                placeholder="Dirección completa..."
                value={formCli.direccion}
                onChange={(e) => setFormCli({ ...formCli, direccion: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Límite de Crédito ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formCli.limite_credito}
                onChange={(e) => setFormCli({ ...formCli, limite_credito: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Días de Crédito
              </label>
              <input
                type="number"
                min="0"
                max="180"
                value={formCli.dias_credito_default}
                onChange={(e) => setFormCli({ ...formCli, dias_credito_default: e.target.value })}
                className={inputBase}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrarForm(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {guardando ? 'Guardando...' : 'Guardar Cliente'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por código interno, razón social, RIF, representante, zona o teléfono..."
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPaginaDir(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={filtroZona}
            onChange={(e) => {
              setFiltroZona(e.target.value);
              setPaginaDir(1);
            }}
            className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 sm:w-48"
          >
            <option value="todas">Todas las zonas</option>
            {zonasDisponibles.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'todos', label: `Todos (${clientesEnriquecidos.length})` },
            { id: 'con_saldo', label: 'Con Saldo' },
            { id: 'mora', label: 'Sin Crédito / Mora' },
            { id: 'al_dia', label: 'Al Día' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFiltroEstado(tab.id);
                setPaginaDir(1);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                filtroEstado === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-4 py-3">Código / Razón Social</th>
                <th className="px-4 py-3">Contacto y Zona</th>
                <th className="px-4 py-3">Documento RIF</th>
                <th className="px-4 py-3">Crédito y Saldo</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {clientesPagina.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-5 py-10 text-center text-slate-400">
                    No se encontraron clientes registrados con estos filtros.
                  </td>
                </tr>
              ) : (
                clientesPagina.map((c) => {
                  const telefonosCli = String(c.telefono || '')
                    .split(/\s*\/\s*/)
                    .map((t) => t.trim())
                    .filter(Boolean);

                  return (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="font-mono text-[11px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                            {c.codigo_interno}
                          </span>
                          {c.rif && (
                            <span className="font-mono text-[11px] bg-slate-800 text-white px-1.5 py-0.5 rounded">
                              {c.rif}
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-slate-800 dark:text-white">{c.razon_social}</p>
                        {c.direccion && (
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{c.direccion}</p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                        {c.representante && (
                          <p className="flex items-center gap-1 font-semibold">
                            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {c.representante}
                          </p>
                        )}
                        {telefonosCli.map((tel, idx) => (
                          <p key={idx} className="flex items-center gap-1 font-mono text-[11px]">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {tel}
                          </p>
                        ))}
                        {c.correo && (
                          <p className="flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {c.correo}
                          </p>
                        )}
                        {c.zona && (
                          <p className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                            <MapPin className="w-3.5 h-3.5 shrink-0" /> {c.zona}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        {c.documento_rif_url ? (
                          <a
                            href={c.documento_rif_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold hover:bg-indigo-100"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Ver RIF
                          </a>
                        ) : (
                          <span className="text-slate-400">Sin adjunto</span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-xs space-y-1">
                        <p>
                          Límite: <strong>${c.limite.toFixed(2)}</strong> ({c.dias_credito_default || 0}d)
                        </p>
                        <p>
                          Saldo:{' '}
                          <strong
                            className={
                              c.saldoActual > 0.01
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            ${c.saldoActual.toFixed(2)}
                          </strong>
                        </p>
                        {c.enMoraOSinCredito && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 font-bold text-[10px]">
                            <Ban className="w-3 h-3" />
                            {c.cuotasVencidas > 0 ? `${c.cuotasVencidas} vencida(s)` : 'Sin crédito'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {c.saldoActual > 0.01 && onIrACobranzas && (
                            <button
                              type="button"
                              onClick={onIrACobranzas}
                              className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg cursor-pointer"
                              title="Ir a Cobranzas"
                            >
                              <Wallet className="w-4 h-4" />
                            </button>
                          )}
                          {esAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditando({ ...c });
                                  setEditArchivoRif(null);
                                }}
                                className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                                title="Editar cliente"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`¿Desactivar a "${c.razon_social}" del directorio?`)) {
                                    onEliminarCliente(c.id);
                                  }
                                }}
                                className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                                title="Eliminar cliente"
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

        {totalPagsDir > 1 && (
          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">
              Mostrando {(pagDirSegura - 1) * POR_PAGINA_DIR + 1} -{' '}
              {Math.min(pagDirSegura * POR_PAGINA_DIR, clientesFiltrados.length)} de{' '}
              <strong>{clientesFiltrados.length}</strong> cliente(s)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagDirSegura <= 1}
                onClick={() => setPaginaDir(1)}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer font-semibold"
              >
                Inicio
              </button>
              <button
                type="button"
                disabled={pagDirSegura <= 1}
                onClick={() => setPaginaDir((p) => Math.max(1, p - 1))}
                className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-bold px-2">
                Pág. {pagDirSegura} / {totalPagsDir}
              </span>
              <button
                type="button"
                disabled={pagDirSegura >= totalPagsDir}
                onClick={() => setPaginaDir((p) => Math.min(totalPagsDir, p + 1))}
                className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={pagDirSegura >= totalPagsDir}
                onClick={() => setPaginaDir(totalPagsDir)}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer font-semibold"
              >
                Fin
              </button>
            </div>
          </div>
        )}
      </div>

      {modalEditarRender}
      {modalMasivoRender}
    </div>
  );
}