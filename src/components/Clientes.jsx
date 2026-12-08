import { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  UserPlus, Search, Upload, FileText, Sparkles, CheckCircle2, AlertCircle,
  Pencil, Trash2, Check, X, FileSpreadsheet, ExternalLink, ShieldAlert,
  Phone, Mail, MapPin, Building2, CreditCard, Eye, Users, DollarSign,
} from 'lucide-react';
import { extraerDatosRIF } from '../lib/rifParser';

const normalizarClave = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export default function Clientes({
  esAdmin,
  clientes,
  ventas,
  onCrearCliente,
  onActualizarCliente,
  onEliminarCliente,
  onImportarClientesMasivo,
  onIrACobranzas,
}) {
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroZona, setFiltroZona] = useState('todas');
  const [filtroCredito, setFiltroCredito] = useState('todos');

  const [form, setForm] = useState({
    codigo_interno: '',
    razon_social: '',
    rif: '',
    telefono: '',
    correo: '',
    zona: '',
    direccion: '',
    representante: '',
    limite_credito: '0',
    dias_credito_default: '15',
  });
  const [archivoRif, setArchivoRif] = useState(null);
  const [leyendoRif, setLeyendoRif] = useState('');
  const [textoDetectado, setTextoDetectado] = useState('');
  const inputRifRef = useRef(null);
  const inputExcelRef = useRef(null);

  const [editando, setEditando] = useState(null);
  const [editArchivoRif, setEditArchivoRif] = useState(null);
  const [fichaCliente, setFichaCliente] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 5500);
  };

  const resumenCreditoPorCliente = useMemo(() => {
    const mapa = {};
    const hoy = Date.now();

    (ventas || []).forEach((v) => {
      if (v.estado !== 'aprobado' || !v.cliente_id) return;
      const total = Number(v.total || 0);
      const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
      const pendiente = Math.max(0, total - pagado);

      if (!mapa[v.cliente_id]) {
        mapa[v.cliente_id] = { deuda: 0, facturasPendientes: 0, vencidas: 0, maxDiasMora: 0 };
      }

      if (pendiente > 0.01) {
        mapa[v.cliente_id].deuda += pendiente;
        mapa[v.cliente_id].facturasPendientes += 1;

        if (v.fecha_vencimiento) {
          const diasMora = Math.floor((hoy - new Date(v.fecha_vencimiento).getTime()) / 86400000);
          if (diasMora > 0) {
            mapa[v.cliente_id].vencidas += 1;
            mapa[v.cliente_id].maxDiasMora = Math.max(mapa[v.cliente_id].maxDiasMora, diasMora);
          }
        }
      }
    });
    return mapa;
  }, [ventas]);

  const evaluarEstadoCredito = (cliente) => {
    const info = resumenCreditoPorCliente[cliente.id] || {
      deuda: 0,
      facturasPendientes: 0,
      vencidas: 0,
      maxDiasMora: 0,
    };
    const limite = Number(cliente.limite_credito || 0);
    const disponible = limite > 0 ? Math.max(0, limite - info.deuda) : 0;

    let estado = 'ok';
    let etiqueta = `Disp: $${disponible.toFixed(2)}`;
    if (info.vencidas > 0) {
      estado = 'bloqueado';
      etiqueta = `SIN CRÉDITO (${info.maxDiasMora}d mora)`;
    } else if (limite <= 0) {
      estado = 'contado';
      etiqueta = 'Solo Contado';
    } else if (info.deuda >= limite) {
      estado = 'bloqueado';
      etiqueta = 'SIN CRÉDITO (Tope)';
    }

    return { ...info, limite, disponible, estado, etiqueta };
  };

  const kpis = useMemo(() => {
    let conDeuda = 0;
    let sinCredito = 0;
    let deudaTotal = 0;
    clientes.forEach((c) => {
      const cr = evaluarEstadoCredito(c);
      if (cr.deuda > 0.01) {
        conDeuda += 1;
        deudaTotal += cr.deuda;
      }
      if (cr.estado === 'bloqueado') sinCredito += 1;
    });
    return { conDeuda, sinCredito, deudaTotal };
  }, [clientes, resumenCreditoPorCliente]);

  const zonasDisponibles = useMemo(
    () =>
      [...new Set(clientes.map((c) => (c.zona || '').trim()).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [clientes]
  );

  const q = busqueda.trim().toLowerCase();
  const clientesFiltrados = useMemo(() => {
    return clientes.filter((c) => {
      const coincideTexto =
        !q ||
        (c.codigo_interno || '').toLowerCase().includes(q) ||
        (c.razon_social || '').toLowerCase().includes(q) ||
        (c.rif || '').toLowerCase().includes(q) ||
        (c.representante || '').toLowerCase().includes(q) ||
        (c.zona || '').toLowerCase().includes(q) ||
        (c.telefono || '').toLowerCase().includes(q) ||
        (c.correo || '').toLowerCase().includes(q);

      if (!coincideTexto) return false;
      if (filtroZona !== 'todas' && (c.zona || '').trim() !== filtroZona) return false;

      if (filtroCredito !== 'todos') {
        const cr = evaluarEstadoCredito(c);
        if (filtroCredito === 'sin_credito' && cr.estado !== 'bloqueado') return false;
        if (filtroCredito === 'con_deuda' && cr.deuda <= 0.01) return false;
        if (filtroCredito === 'al_dia' && cr.deuda > 0.01) return false;
      }
      return true;
    });
  }, [clientes, q, filtroZona, filtroCredito, resumenCreditoPorCliente]);

  const handleSeleccionarRif = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      mostrarAviso('error', 'El archivo supera 10 MB.');
      return;
    }

    setArchivoRif(file);
    setTextoDetectado('');
    setLeyendoRif('Analizando documento del RIF...');

    try {
      const datos = await extraerDatosRIF(file, (estado) => setLeyendoRif(estado));
      const encontrados = [];

      setForm((prev) => ({
        ...prev,
        rif: datos.rif || prev.rif,
        razon_social: datos.razon_social || prev.razon_social,
        direccion: datos.direccion || prev.direccion,
        telefono: datos.telefono || prev.telefono,
        correo: datos.correo || prev.correo,
        zona: datos.zona || prev.zona,
      }));

      if (datos.rif) encontrados.push('RIF');
      if (datos.razon_social) encontrados.push('Razón Social');
      if (datos.direccion) encontrados.push('Dirección');
      if (datos.zona) encontrados.push('Zona');
      if (datos.telefono) encontrados.push('Teléfono');
      if (datos.correo) encontrados.push('Correo');

      setTextoDetectado(datos.textoCrudo || '');

      if (encontrados.length > 0) {
        mostrarAviso(
          'ok',
          `Documento anexado y transcrito automáticamente (${encontrados.join(', ')}). Revisa los campos y guarda.`
        );
      } else {
        mostrarAviso(
          'ok',
          'Documento RIF anexado. No se detectó texto claro para autocompletar; puedes llenar los datos manualmente.'
        );
      }
    } catch (err) {
      mostrarAviso(
        'error',
        `Archivo anexado, pero no se pudo leer automáticamente: ${err.message}`
      );
    } finally {
      setLeyendoRif('');
    }
  };

  const generarSiguienteCodigo = () => {
    const nums = clientes
      .map((c) => parseInt(String(c.codigo_interno || '').replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n));
    const siguiente = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
    return `CLI-${String(siguiente).padStart(4, '0')}`;
  };

  const handleCrear = async (e) => {
    e.preventDefault();
    if (!form.razon_social.trim() || guardando) return;
    setGuardando(true);

    const codigo = (form.codigo_interno.trim() || generarSiguienteCodigo()).toUpperCase();
    const res = await onCrearCliente({
      codigo_interno: codigo,
      razon_social: form.razon_social.trim(),
      rif: form.rif.trim().toUpperCase(),
      telefono: form.telefono.trim(),
      correo: form.correo.trim().toLowerCase(),
      zona: form.zona.trim(),
      direccion: form.direccion.trim(),
      representante: form.representante.trim(),
      limite_credito: Math.max(0, parseFloat(form.limite_credito || '0') || 0),
      dias_credito_default: Math.max(0, parseInt(form.dias_credito_default || '15', 10) || 15),
      archivoRif,
    });

    if (res?.ok) {
      mostrarAviso('ok', `Cliente "${form.razon_social.trim()}" (${codigo}) registrado.`);
      setForm({
        codigo_interno: '',
        razon_social: '',
        rif: '',
        telefono: '',
        correo: '',
        zona: '',
        direccion: '',
        representante: '',
        limite_credito: '0',
        dias_credito_default: '15',
      });
      setArchivoRif(null);
      setTextoDetectado('');
      if (inputRifRef.current) inputRifRef.current.value = '';
    } else {
      mostrarAviso('error', res?.error || 'No se pudo registrar el cliente');
    }
    setGuardando(false);
  };

  const handleGuardarEdicion = async () => {
    if (!editando || guardando) return;
    setGuardando(true);
    const res = await onActualizarCliente(
      editando.id,
      {
        codigo_interno: (editando.codigo_interno || '').trim().toUpperCase(),
        razon_social: editando.razon_social.trim(),
        rif: (editando.rif || '').trim().toUpperCase(),
        telefono: (editando.telefono || '').trim(),
        correo: (editando.correo || '').trim().toLowerCase(),
        zona: (editando.zona || '').trim(),
        direccion: (editando.direccion || '').trim(),
        representante: (editando.representante || '').trim(),
        limite_credito: Math.max(0, parseFloat(editando.limite_credito || '0') || 0),
        dias_credito_default: Math.max(0, parseInt(editando.dias_credito_default || '15', 10) || 15),
        documento_rif_url: editando.documento_rif_url || '',
        documento_rif_nombre: editando.documento_rif_nombre || '',
      },
      editArchivoRif
    );

    if (res?.ok) {
      mostrarAviso('ok', 'Datos del cliente actualizados.');
      setEditando(null);
      setEditArchivoRif(null);
    } else {
      mostrarAviso('error', res?.error || 'Error al actualizar cliente');
    }
    setGuardando(false);
  };

  const descargarPlantillaClientes = () => {
    const ejemplo = [
      {
        codigo_interno: 'CLI-0001',
        razon_social: 'Repuestos El Motor C.A.',
        rif: 'J-40123456-7',
        telefono: '0414-5551234',
        correo: 'compras@elmotor.com',
        zona: 'Caracas',
        direccion: 'Av. Principal de Boleíta, Local 4',
        representante: 'José Martínez',
        limite_credito: 1500,
        dias_credito_default: 15,
      },
      {
        codigo_interno: 'CLI-0002',
        razon_social: 'Moto Partes Miranda S.R.L.',
        rif: 'J-50987654-1',
        telefono: '0424-7778899',
        correo: 'ventas@motopartes.com',
        zona: 'Los Teques',
        direccion: 'Calle Bermúdez, Galpón 2',
        representante: 'Luis González',
        limite_credito: 800,
        dias_credito_default: 7,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(ejemplo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes');
    XLSX.writeFile(wb, 'plantilla_carga_clientes_chispa_speed_7.xlsx');
  };

  const handleCargaMasiva = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGuardando(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const hoja = wb.Sheets[wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(hoja, { defval: '' });

      let contador = clientes.length + 1;
      const lote = [];

      for (const fila of filas) {
        const norm = {};
        Object.entries(fila).forEach(([k, v]) => {
          norm[normalizarClave(k)] = v;
        });

        const razon = String(
          norm.razon_social || norm.cliente || norm.nombre || norm.empresa || ''
        ).trim();
        if (!razon) continue;

        const cod = String(norm.codigo_interno || norm.codigo || '').trim().toUpperCase();
        lote.push({
          codigo_interno: cod || `CLI-${String(contador++).padStart(4, '0')}`,
          razon_social: razon,
          rif: String(norm.rif || '').trim().toUpperCase(),
          telefono: String(norm.telefono || norm.celular || '').trim(),
          correo: String(norm.correo || norm.email || '').trim().toLowerCase(),
          zona: String(norm.zona || norm.ciudad || '').trim(),
          direccion: String(norm.direccion || norm.domicilio || '').trim(),
          representante: String(norm.representante || norm.contacto || '').trim(),
          limite_credito: Math.max(0, parseFloat(norm.limite_credito || norm.credito || 0) || 0),
          dias_credito_default: Math.max(
            0,
            parseInt(norm.dias_credito_default || norm.dias_credito || 15, 10) || 15
          ),
        });
      }

      if (lote.length === 0) {
        mostrarAviso('error', 'No se encontraron filas válidas (se requiere la columna "razon_social").');
      } else {
        const res = await onImportarClientesMasivo(lote);
        if (res?.ok) {
          mostrarAviso('ok', `Se importaron/actualizaron ${lote.length} clientes correctamente.`);
        } else {
          mostrarAviso('error', res?.error || 'Error en la carga masiva de clientes');
        }
      }
    } catch (err) {
      mostrarAviso('error', `Error leyendo el archivo: ${err.message}`);
    } finally {
      setGuardando(false);
      if (inputExcelRef.current) inputExcelRef.current.value = '';
    }
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white tracking-tight">
            Directorio de Clientes y Crédito
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Código interno, RIF con lectura automática desde PDF/foto, zonas y control de crédito
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarFormulario(!mostrarFormulario)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer transition"
          >
            <UserPlus className="w-4 h-4" />
            {mostrarFormulario ? 'Ocultar Formulario' : '+ Nuevo Cliente'}
          </button>

          <button
            type="button"
            onClick={descargarPlantillaClientes}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Plantilla Excel
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer">
            <Upload className="w-4 h-4" /> Carga Masiva Clientes
            <input
              ref={inputExcelRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleCargaMasiva}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* KPIs rápidos de clientes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Clientes Activos</p>
            <p className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
              {clientes.length}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Zonas Cubiertas</p>
            <p className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
              {zonasDisponibles.length}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <MapPin className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Saldo en Cartera</p>
            <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
              ${kpis.deudaTotal.toFixed(2)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Sin Crédito / Mora</p>
            <p className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
              {kpis.sinCredito}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-5 h-5" />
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

      {mostrarFormulario && (
        <form
          onSubmit={handleCrear}
          className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-slate-800 dark:text-white font-bold">
              <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h3>Registrar Nuevo Cliente</h3>
            </div>

            <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold cursor-pointer transition">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>
                {leyendoRif
                  ? leyendoRif
                  : archivoRif
                    ? `RIF anexado: ${archivoRif.name}`
                    : 'Anexar PDF / Foto del RIF (Autocompletar)'}
              </span>
              <input
                ref={inputRifRef}
                type="file"
                accept=".pdf,image/*"
                onChange={handleSeleccionarRif}
                disabled={Boolean(leyendoRif)}
                className="hidden"
              />
            </label>
          </div>

          {textoDetectado && (
            <details className="text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5">
              <summary className="cursor-pointer font-semibold text-indigo-600 dark:text-indigo-400">
                Ver texto transcrito del documento RIF
              </summary>
              <pre className="mt-2 whitespace-pre-wrap text-[11px] text-slate-600 dark:text-slate-300 font-mono max-h-32 overflow-y-auto">
                {textoDetectado}
              </pre>
            </details>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Código Interno
              </label>
              <input
                type="text"
                placeholder={`Auto (${generarSiguienteCodigo()})`}
                value={form.codigo_interno}
                onChange={(e) => setForm({ ...form, codigo_interno: e.target.value })}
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
                placeholder="Ej: Inversiones Auto Repuestos C.A."
                value={form.razon_social}
                onChange={(e) => setForm({ ...form, razon_social: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                RIF
              </label>
              <input
                type="text"
                placeholder="J-12345678-9"
                value={form.rif}
                onChange={(e) => setForm({ ...form, rif: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Teléfono
              </label>
              <input
                type="text"
                placeholder="0414-0000000"
                value={form.telefono}
                onChange={(e) => setForm({ ...form, telefono: e.target.value })}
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
                value={form.correo}
                onChange={(e) => setForm({ ...form, correo: e.target.value })}
                className={inputBase}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Zona / Sector
              </label>
              <input
                type="text"
                list="lista-zonas-clientes"
                placeholder="Ej: Caracas, Los Teques"
                value={form.zona}
                onChange={(e) => setForm({ ...form, zona: e.target.value })}
                className={inputBase}
              />
              <datalist id="lista-zonas-clientes">
                {zonasDisponibles.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Representante / Contacto
              </label>
              <input
                type="text"
                placeholder="Ej: Pedro Gómez"
                value={form.representante}
                onChange={(e) => setForm({ ...form, representante: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Dirección / Domicilio Fiscal
              </label>
              <input
                type="text"
                placeholder="Dirección exacta de entrega o fiscal"
                value={form.direccion}
                onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                className={inputBase}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Crédito ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.limite_credito}
                  onChange={(e) => setForm({ ...form, limite_credito: e.target.value })}
                  className={inputBase}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Plazo (días)
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.dias_credito_default}
                  onChange={(e) => setForm({ ...form, dias_credito_default: e.target.value })}
                  className={inputBase}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={guardando || Boolean(leyendoRif)}
              className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col lg:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por código interno, razón social, RIF, representante, zona o teléfono..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={filtroZona}
            onChange={(e) => setFiltroZona(e.target.value)}
            className="px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 sm:w-48"
          >
            <option value="todas">Todas las zonas</option>
            {zonasDisponibles.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'todos', label: `Todos (${clientes.length})` },
            { id: 'con_deuda', label: 'Con Saldo' },
            { id: 'sin_credito', label: 'Sin Crédito / Mora' },
            { id: 'al_dia', label: 'Al Día' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFiltroCredito(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                filtroCredito === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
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
              {clientesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-5 py-8 text-center text-slate-400">
                    No se encontraron clientes registrados con estos filtros.
                  </td>
                </tr>
              ) : (
                clientesFiltrados.map((c) => {
                  const enEdicion = editando?.id === c.id;
                  const cr = evaluarEstadoCredito(c);

                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top"
                    >
                      <td className="px-4 py-3 max-w-xs">
                        {enEdicion ? (
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={editando.codigo_interno}
                                onChange={(e) =>
                                  setEditando({ ...editando, codigo_interno: e.target.value })
                                }
                                className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded text-xs font-mono"
                                placeholder="Código"
                              />
                              <input
                                type="text"
                                value={editando.rif || ''}
                                onChange={(e) => setEditando({ ...editando, rif: e.target.value })}
                                className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded text-xs font-mono"
                                placeholder="RIF"
                              />
                            </div>
                            <input
                              type="text"
                              value={editando.razon_social}
                              onChange={(e) =>
                                setEditando({ ...editando, razon_social: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-sm font-medium"
                              placeholder="Razón Social"
                            />
                            <input
                              type="text"
                              value={editando.direccion || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, direccion: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Dirección"
                            />
                          </div>
                        ) : (
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                                {c.codigo_interno}
                              </span>
                              {c.rif && (
                                <span className="font-mono text-[11px] font-semibold bg-slate-800 dark:bg-slate-700 text-white px-1.5 py-0.5 rounded">
                                  {c.rif}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setFichaCliente(c)}
                              className="font-bold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 mt-1 text-left cursor-pointer"
                            >
                              {c.razon_social}
                            </button>
                            {c.direccion && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                {c.direccion}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs">
                        {enEdicion ? (
                          <div className="space-y-1.5 w-48">
                            <input
                              type="text"
                              value={editando.representante || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, representante: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Representante"
                            />
                            <input
                              type="text"
                              value={editando.telefono || ''}
                              onChange={(e) =>
                                setEditando({ ...editando, telefono: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Teléfono"
                            />
                            <input
                              type="email"
                              value={editando.correo || ''}
                              onChange={(e) => setEditando({ ...editando, correo: e.target.value })}
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Correo"
                            />
                            <input
                              type="text"
                              value={editando.zona || ''}
                              onChange={(e) => setEditando({ ...editando, zona: e.target.value })}
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Zona"
                            />
                          </div>
                        ) : (
                          <div className="space-y-1 text-slate-600 dark:text-slate-300">
                            {c.representante && (
                              <p className="font-semibold text-slate-800 dark:text-slate-100">
                                Rep: {c.representante}
                              </p>
                            )}
                            {c.zona && (
                              <p className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-md font-medium">
                                <MapPin className="w-3 h-3" /> {c.zona}
                              </p>
                            )}
                            {c.telefono && (
                              <p className="flex items-center gap-1">
                                <Phone className="w-3 h-3 text-slate-400" /> {c.telefono}
                              </p>
                            )}
                            {c.correo && (
                              <p className="flex items-center gap-1 truncate max-w-[200px]">
                                <Mail className="w-3 h-3 text-slate-400 shrink-0" /> {c.correo}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {enEdicion ? (
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {editArchivoRif ? editArchivoRif.name.slice(0, 14) : 'Subir RIF'}
                            <input
                              type="file"
                              accept=".pdf,image/*"
                              onChange={(e) => setEditArchivoRif(e.target.files?.[0] || null)}
                              className="hidden"
                            />
                          </label>
                        ) : c.documento_rif_url ? (
                          <a
                            href={c.documento_rif_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Ver RIF
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Sin archivo</span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {enEdicion ? (
                          <div className="space-y-1.5 w-28">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={editando.limite_credito}
                              onChange={(e) =>
                                setEditando({ ...editando, limite_credito: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Límite $"
                            />
                            <input
                              type="number"
                              min="0"
                              value={editando.dias_credito_default}
                              onChange={(e) =>
                                setEditando({ ...editando, dias_credito_default: e.target.value })
                              }
                              className="px-2 py-1 bg-white dark:bg-slate-800 border border-indigo-400 rounded w-full text-xs"
                              placeholder="Días plazo"
                            />
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="text-xs text-slate-600 dark:text-slate-300">
                              Límite: <strong>${cr.limite.toFixed(2)}</strong> ({c.dias_credito_default || 0}d)
                            </div>
                            {cr.deuda > 0.01 && (
                              <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                                Debe: ${cr.deuda.toFixed(2)}
                              </div>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-full ${
                                cr.estado === 'bloqueado'
                                  ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                                  : cr.estado === 'contado'
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                    : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {cr.estado === 'bloqueado' && <ShieldAlert className="w-3 h-3" />}
                              {cr.etiqueta}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {enEdicion ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={handleGuardarEdicion}
                              disabled={guardando}
                              className="p-1.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-lg cursor-pointer"
                              title="Guardar"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditando(null);
                                setEditArchivoRif(null);
                              }}
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setFichaCliente(c)}
                              className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg cursor-pointer"
                              title="Ver Ficha"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditando({ ...c });
                                setEditArchivoRif(null);
                              }}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {esAdmin && (
                              <button
                                onClick={() => {
                                  if (confirm(`¿Desactivar al cliente "${c.razon_social}"?`)) {
                                    onEliminarCliente(c.id);
                                  }
                                }}
                                className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                                title="Eliminar cliente"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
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

      {fichaCliente && (() => {
        const cr = evaluarEstadoCredito(fichaCliente);
        return (
          <div
            onClick={() => setFichaCliente(null)}
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded">
                      {fichaCliente.codigo_interno}
                    </span>
                    {fichaCliente.rif && (
                      <span className="font-mono text-xs font-semibold bg-slate-800 text-white px-2 py-0.5 rounded">
                        {fichaCliente.rif}
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                    {fichaCliente.razon_social}
                  </h3>
                </div>
                <button
                  onClick={() => setFichaCliente(null)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-sm">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <p className="text-[11px] text-slate-500">Límite Crédito</p>
                    <p className="font-bold text-slate-800 dark:text-white">
                      ${cr.limite.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40">
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">Deuda Actual</p>
                    <p className="font-bold text-rose-700 dark:text-rose-300">
                      ${cr.deuda.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Disponible</p>
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      ${cr.disponible.toFixed(2)}
                    </p>
                  </div>
                </div>

                {cr.estado === 'bloqueado' && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-semibold">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Este cliente actualmente NO TIENE CRÉDITO disponible ({cr.etiqueta}).
                  </div>
                )}

                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl">
                  <p className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-slate-400" />
                    <strong>Representante:</strong> {fichaCliente.representante || 'No registrado'}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-slate-400" />
                    <strong>Zona:</strong> {fichaCliente.zona || 'Sin zona'}
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <strong>Teléfono:</strong> {fichaCliente.telefono || 'No registrado'}
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-400" />
                    <strong>Correo:</strong> {fichaCliente.correo || 'No registrado'}
                  </p>
                  <p className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-slate-400" />
                    <strong>Plazo estándar:</strong> {fichaCliente.dias_credito_default || 0} días
                  </p>
                  {fichaCliente.direccion && (
                    <p className="pt-1 border-t border-slate-200 dark:border-slate-700">
                      <strong>Dirección:</strong> {fichaCliente.direccion}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
                  {fichaCliente.documento_rif_url ? (
                    <a
                      href={fichaCliente.documento_rif_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700"
                    >
                      <FileText className="w-4 h-4" /> Abrir Documento RIF
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400">Sin archivo RIF adjunto</span>
                  )}

                  {onIrACobranzas && (
                    <button
                      type="button"
                      onClick={() => {
                        setFichaCliente(null);
                        onIrACobranzas();
                      }}
                      className="px-3.5 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 cursor-pointer"
                    >
                      Ir a Cuentas por Cobrar
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}