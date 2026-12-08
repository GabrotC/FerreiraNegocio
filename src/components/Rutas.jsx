import { useState, useMemo } from 'react';
import {
  Map, Plus, Trash2, CheckCircle2, AlertCircle, MapPin, Calendar,
  User, CheckSquare, Square, Printer, Navigation, Search,
} from 'lucide-react';

const ESTADOS_RUTA = [
  { id: 'programada', label: 'Programada', color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300' },
  { id: 'en_ruta', label: 'En Ruta', color: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300' },
  { id: 'completada', label: 'Completada', color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' },
  { id: 'cancelada', label: 'Cancelada', color: 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300' },
];

export default function Rutas({
  rutas,
  usuarios,
  clientes,
  ventas,
  config,
  onCrearRuta,
  onActualizarEstadoRuta,
  onEliminarRuta,
  onAgregarParada,
  onToggleParadaVisitada,
  onEliminarParada,
}) {
  const hoyISO = new Date().toISOString().slice(0, 10);
  const [formRuta, setFormRuta] = useState({
    nombre: '',
    zona: '',
    vendedor_id: '',
    fecha_programada: hoyISO,
    notas: '',
  });

  const [filtroEstado, setFiltroEstado] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  const [paradaForm, setParadaForm] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const zonasDisponibles = useMemo(() => {
    return [...new Set((clientes || []).map((c) => (c.zona || '').trim()).filter(Boolean))].sort();
  }, [clientes]);

  const ventasAprobadas = useMemo(
    () => (ventas || []).filter((v) => v.estado === 'aprobado'),
    [ventas]
  );

  const rutasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (rutas || []).filter((r) => {
      if (filtroEstado !== 'todas' && r.estado !== filtroEstado) return false;
      if (!q) return true;
      return (
        (r.nombre || '').toLowerCase().includes(q) ||
        (r.zona || '').toLowerCase().includes(q) ||
        (r.perfiles?.nombre || '').toLowerCase().includes(q) ||
        (r.notas || '').toLowerCase().includes(q)
      );
    });
  }, [rutas, filtroEstado, busqueda]);

  const handleCrearRuta = async (e) => {
    e.preventDefault();
    if (!formRuta.nombre.trim() || guardando) return;
    setGuardando(true);
    const res = await onCrearRuta({
      nombre: formRuta.nombre.trim(),
      zona: formRuta.zona.trim(),
      vendedor_id: formRuta.vendedor_id || null,
      fecha_programada: formRuta.fecha_programada || hoyISO,
      notas: formRuta.notas.trim(),
    });
    if (res?.ok) {
      mostrarAviso('ok', `Ruta "${formRuta.nombre.trim()}" creada.`);
      setFormRuta({
        nombre: '',
        zona: '',
        vendedor_id: '',
        fecha_programada: hoyISO,
        notas: '',
      });
    } else {
      mostrarAviso('error', res?.error || 'No se pudo crear la ruta');
    }
    setGuardando(false);
  };

  const getFormParada = (rutaId) =>
    paradaForm[rutaId] || { cliente_id: '', venta_id: '', observacion: '' };

  const setFormParadaCampo = (rutaId, campo, valor) => {
    setParadaForm((prev) => ({
      ...prev,
      [rutaId]: { ...getFormParada(rutaId), [campo]: valor },
    }));
  };

  const handleAgregarParada = async (e, ruta) => {
    e.preventDefault();
    const datos = getFormParada(ruta.id);
    if (!datos.cliente_id || guardando) return;
    setGuardando(true);
    const ordenSiguiente = (ruta.ruta_paradas?.length || 0) + 1;
    const res = await onAgregarParada({
      ruta_id: ruta.id,
      cliente_id: Number(datos.cliente_id),
      venta_id: datos.venta_id ? Number(datos.venta_id) : null,
      orden: ordenSiguiente,
      observacion: datos.observacion.trim(),
    });
    if (res?.ok) {
      setParadaForm((prev) => ({
        ...prev,
        [ruta.id]: { cliente_id: '', venta_id: '', observacion: '' },
      }));
      mostrarAviso('ok', 'Parada agregada a la ruta.');
    } else {
      mostrarAviso('error', res?.error || 'No se pudo agregar la parada');
    }
    setGuardando(false);
  };

  const imprimirHojaRuta = (ruta) => {
    const ventana = window.open('', '_blank', 'width=920,height=780');
    if (!ventana) {
      mostrarAviso('error', 'Permite ventanas emergentes para imprimir la hoja de ruta.');
      return;
    }

    const empresa = config?.nombre_empresa || 'La Chispa Speed 7';
    const paradasOrdenadas = [...(ruta.ruta_paradas || [])].sort((a, b) => a.orden - b.orden);
    const filas = paradasOrdenadas
      .map(
        (p, idx) => `
        <tr>
          <td style="text-align:center;font-weight:bold">${idx + 1}</td>
          <td>
            <strong>${p.clientes?.codigo_interno ? `[${p.clientes.codigo_interno}] ` : ''}${p.clientes?.razon_social || 'Cliente'}</strong><br />
            <span style="font-size:11px;color:#475569">${p.clientes?.direccion || 'Sin dirección'}</span>
          </td>
          <td>
            ${p.clientes?.representante || '—'}<br />
            <span style="font-size:11px;color:#475569">${p.clientes?.telefono || ''}</span>
          </td>
          <td style="font-family:monospace;font-size:11px">
            ${p.ventas ? `${p.ventas.numero_documento || `#${p.ventas.id}`} ($${Number(p.ventas.total).toFixed(2)})` : 'Visita / Cobranza'}
          </td>
          <td style="font-size:11px">${p.observacion || '—'}</td>
          <td style="text-align:center;font-size:14px">${p.visitado ? '☑' : '☐'}</td>
        </tr>
      `
      )
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Hoja de Ruta — ${ruta.nombre}</title>
        <style>
          * { box-sizing: border-box; font-family: Arial, sans-serif; }
          body { margin: 0; padding: 24px; color: #0f172a; font-size: 12px; }
          .top { display: flex; justify-content: space-between; border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { margin: 0; font-size: 20px; }
          p { margin: 3px 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th { background: #0f172a; color: #fff; padding: 8px; text-align: left; font-size: 11px; text-transform: uppercase; }
          td { border: 1px solid #cbd5e1; padding: 8px; vertical-align: top; }
          .no-print { text-align: right; margin-bottom: 14px; }
          @media print { .no-print { display: none; } body { padding: 8px; } }
        </style>
      </head>
      <body>
        <div class="no-print">
          <button onclick="window.print()" style="padding:8px 16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer">
            Imprimir / Guardar PDF
          </button>
        </div>
        <div class="top">
          <div>
            <h1>${empresa} — Hoja de Ruta</h1>
            <p><strong>Ruta:</strong> ${ruta.nombre} ${ruta.zona ? `· Zona: ${ruta.zona}` : ''}</p>
            ${ruta.notas ? `<p><strong>Notas:</strong> ${ruta.notas}</p>` : ''}
          </div>
          <div style="text-align:right">
            <p><strong>Fecha:</strong> ${ruta.fecha_programada}</p>
            <p><strong>Responsable:</strong> ${ruta.perfiles?.nombre || 'Sin asignar'}</p>
            <p><strong>Estado:</strong> ${ruta.estado.toUpperCase()}</p>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:36px;text-align:center">#</th>
              <th>Cliente y Dirección</th>
              <th>Contacto / Teléfono</th>
              <th>Entrega / Doc</th>
              <th>Observación</th>
              <th style="width:65px;text-align:center">Listo</th>
            </tr>
          </thead>
          <tbody>
            ${filas || '<tr><td colspan="6" style="text-align:center">Sin paradas asignadas</td></tr>'}
          </tbody>
        </table>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
          Control de Rutas y Despachos
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Módulo exclusivo del administrador para planificar rutas por zona, asignar paradas a
          vendedores e imprimir hojas de entrega
        </p>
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

      {/* Formulario Crear Nueva Ruta */}
      <form
        onSubmit={handleCrearRuta}
        className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
          <Navigation className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h3>Programar Nueva Ruta</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nombre de la Ruta *
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Ruta Altos Mirandinos - Lunes"
              value={formRuta.nombre}
              onChange={(e) => setFormRuta({ ...formRuta, nombre: e.target.value })}
              className={inputBase}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Zona
            </label>
            <input
              type="text"
              list="zonas-ruta-list"
              placeholder="Ej: Los Teques / Caracas"
              value={formRuta.zona}
              onChange={(e) => setFormRuta({ ...formRuta, zona: e.target.value })}
              className={inputBase}
            />
            <datalist id="zonas-ruta-list">
              {zonasDisponibles.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Vendedor / Responsable
            </label>
            <select
              value={formRuta.vendedor_id}
              onChange={(e) => setFormRuta({ ...formRuta, vendedor_id: e.target.value })}
              className={inputBase}
            >
              <option value="">-- Sin asignar --</option>
              {(usuarios || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} {u.codigo_interno ? `(${u.codigo_interno})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Fecha programada
            </label>
            <input
              type="date"
              value={formRuta.fecha_programada}
              onChange={(e) => setFormRuta({ ...formRuta, fecha_programada: e.target.value })}
              className={inputBase}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Notas de ruta (vehículo asignado, horario de salida, instrucciones...)"
            value={formRuta.notas}
            onChange={(e) => setFormRuta({ ...formRuta, notas: e.target.value })}
            className={`flex-1 ${inputBase}`}
          />
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> Crear Ruta
          </button>
        </div>
      </form>

      {/* Filtros */}
      <div className="flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar ruta por nombre, zona o vendedor..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFiltroEstado('todas')}
            className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              filtroEstado === 'todas'
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Todas ({(rutas || []).length})
          </button>
          {ESTADOS_RUTA.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => setFiltroEstado(e.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                filtroEstado === e.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {e.label} ({(rutas || []).filter((r) => r.estado === e.id).length})
            </button>
          ))}
        </div>
      </div>

      {/* Tarjetas de Rutas */}
      {rutasFiltradas.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
          No hay rutas registradas en esta vista.
        </div>
      ) : (
        <div className="space-y-4">
          {rutasFiltradas.map((ruta) => {
            const paradas = [...(ruta.ruta_paradas || [])].sort((a, b) => a.orden - b.orden);
            const visitadas = paradas.filter((p) => p.visitado).length;
            const progreso = paradas.length > 0 ? Math.round((visitadas / paradas.length) * 100) : 0;
            const pForm = getFormParada(ruta.id);
            const estadoObj = ESTADOS_RUTA.find((e) => e.id === ruta.estado) || ESTADOS_RUTA[0];

            // Ventas del cliente seleccionado en esta parada
            const ventasDelCliente = pForm.cliente_id
              ? ventasAprobadas.filter((v) => String(v.cliente_id) === String(pForm.cliente_id))
              : [];

            return (
              <div
                key={ruta.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
              >
                {/* Cabecera de la Ruta */}
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                        {ruta.nombre}
                      </h3>
                      <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${estadoObj.color}`}>
                        {estadoObj.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" /> {ruta.fecha_programada}
                      </span>
                      {ruta.zona && (
                        <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                          <MapPin className="w-3.5 h-3.5" /> {ruta.zona}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />{' '}
                        {ruta.perfiles?.nombre || 'Sin vendedor asignado'}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Progreso: {visitadas}/{paradas.length} ({progreso}%)
                      </span>
                    </div>

                    {ruta.notas && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                        {ruta.notas}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={ruta.estado}
                      onChange={(e) => onActualizarEstadoRuta(ruta.id, e.target.value)}
                      className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {ESTADOS_RUTA.map((e) => (
                        <option key={e.id} value={e.id}>
                          Estado: {e.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => imprimirHojaRuta(ruta)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Hoja de Ruta
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`¿Eliminar la ruta "${ruta.nombre}" y sus paradas?`)) {
                          onEliminarRuta(ruta.id);
                        }
                      }}
                      className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                      title="Eliminar ruta"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Barra de progreso */}
                {paradas.length > 0 && (
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5">
                    <div
                      className="bg-emerald-500 h-1.5 transition-all"
                      style={{ width: `${progreso}%` }}
                    />
                  </div>
                )}

                {/* Lista de Paradas */}
                <div className="p-5 space-y-3">
                  {paradas.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      Aún no hay clientes agregados a esta ruta. Usa el formulario de abajo para
                      armar el recorrido.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paradas.map((p, idx) => (
                        <div
                          key={p.id}
                          className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => onToggleParadaVisitada(p.id, !p.visitado)}
                              className="mt-0.5 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                              title={p.visitado ? 'Marcar como pendiente' : 'Marcar como visitado'}
                            >
                              {p.visitado ? (
                                <CheckSquare className="w-5 h-5 text-emerald-500" />
                              ) : (
                                <Square className="w-5 h-5 text-slate-400" />
                              )}
                            </button>

                            <div className={p.visitado ? 'opacity-60 line-through' : ''}>
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                <span className="font-mono text-xs text-slate-400 mr-1.5">
                                  #{idx + 1}
                                </span>
                                {p.clientes?.codigo_interno ? `[${p.clientes.codigo_interno}] ` : ''}
                                {p.clientes?.razon_social || 'Cliente'}
                                {p.clientes?.zona && (
                                  <span className="ml-2 text-xs font-normal text-indigo-600 dark:text-indigo-400">
                                    ({p.clientes.zona})
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {p.clientes?.direccion || 'Sin dirección registrada'}
                                {p.clientes?.telefono ? ` · Tel: ${p.clientes.telefono}` : ''}
                              </p>
                              <div className="flex flex-wrap gap-2 mt-1">
                                {p.ventas && (
                                  <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                    Entrega: {p.ventas.numero_documento || `#${p.ventas.id}`} ($
                                    {Number(p.ventas.total).toFixed(2)})
                                  </span>
                                )}
                                {p.observacion && (
                                  <span className="text-[11px] text-slate-500 italic">
                                    Nota: {p.observacion}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onEliminarParada(p.id)}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg self-end sm:self-center cursor-pointer"
                            title="Quitar parada"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Agregar Parada a esta Ruta */}
                  <form
                    onSubmit={(e) => handleAgregarParada(e, ruta)}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
                  >
                    <select
                      required
                      value={pForm.cliente_id}
                      onChange={(e) => {
                        setFormParadaCampo(ruta.id, 'cliente_id', e.target.value);
                        setFormParadaCampo(ruta.id, 'venta_id', '');
                      }}
                      className="lg:col-span-2 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-xs"
                    >
                      <option value="">+ Seleccionar cliente para parada...</option>
                      {(clientes || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.codigo_interno}] {c.razon_social} {c.zona ? `(${c.zona})` : ''}
                        </option>
                      ))}
                    </select>

                    <select
                      value={pForm.venta_id}
                      onChange={(e) => setFormParadaCampo(ruta.id, 'venta_id', e.target.value)}
                      disabled={!pForm.cliente_id}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-xs disabled:opacity-50"
                    >
                      <option value="">Nota de Entrega (opcional)</option>
                      {ventasDelCliente.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.numero_documento || `#${v.id}`} — ${Number(v.total).toFixed(2)}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      placeholder="Obs. (ej: Cobrar factura)"
                      value={pForm.observacion}
                      onChange={(e) => setFormParadaCampo(ruta.id, 'observacion', e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-xs"
                    />

                    <button
                      type="submit"
                      disabled={guardando || !pForm.cliente_id}
                      className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      + Añadir Parada
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}