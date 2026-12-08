import { useState, useEffect } from 'react';
import {
  Building2, DollarSign, CreditCard, Save, Plus, Trash2, CheckCircle2, AlertCircle, Percent,
} from 'lucide-react';

export default function Configuracion({
  config,
  metodosPago,
  onGuardarConfig,
  onActualizarMetodo,
  onCrearMetodo,
  onEliminarMetodo,
}) {
  const [form, setForm] = useState({
    nombre_empresa: 'La Chispa Speed 7',
    rif_empresa: '',
    telefono_empresa: '',
    direccion_empresa: '',
    tasa_bcv: '1',
    tasa_binance: '1',
    descuento_binance_pct: '0',
  });
  const [descuentosLocal, setDescuentosLocal] = useState({});
  const [nuevoMetodo, setNuevoMetodo] = useState({ nombre: '', descuento_pct: '0' });
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });

  useEffect(() => {
    if (config) {
      setForm({
        nombre_empresa: config.nombre_empresa || 'La Chispa Speed 7',
        rif_empresa: config.rif_empresa || '',
        telefono_empresa: config.telefono_empresa || '',
        direccion_empresa: config.direccion_empresa || '',
        tasa_bcv: String(config.tasa_bcv ?? 1),
        tasa_binance: String(config.tasa_binance ?? 1),
        descuento_binance_pct: String(config.descuento_binance_pct ?? 0),
      });
    }
  }, [config]);

  useEffect(() => {
    const mapa = {};
    metodosPago.forEach((m) => {
      mapa[m.id] = String(m.descuento_pct ?? 0);
    });
    setDescuentosLocal(mapa);
  }, [metodosPago]);

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso({ tipo: '', texto: '' }), 4500);
  };

  const bcv = parseFloat(form.tasa_bcv) || 0;
  const binance = parseFloat(form.tasa_binance) || 0;
  const sugeridoBinance =
    bcv > 0 && binance > 0 && binance > bcv
      ? (((binance - bcv) / binance) * 100).toFixed(2)
      : '0.00';

  const handleGuardarEmpresa = async (e) => {
    e.preventDefault();
    setGuardando(true);
    const res = await onGuardarConfig({
      nombre_empresa: form.nombre_empresa.trim() || 'La Chispa Speed 7',
      rif_empresa: form.rif_empresa.trim().toUpperCase(),
      telefono_empresa: form.telefono_empresa.trim(),
      direccion_empresa: form.direccion_empresa.trim(),
      tasa_bcv: parseFloat(form.tasa_bcv) || 1,
      tasa_binance: parseFloat(form.tasa_binance) || 1,
      descuento_binance_pct: Math.max(0, Math.min(100, parseFloat(form.descuento_binance_pct) || 0)),
    });
    if (res?.ok) {
      mostrarAviso('ok', 'Configuración y tasas actualizadas en todo el sistema.');
    } else {
      mostrarAviso('error', res?.error || 'Error guardando configuración');
    }
    setGuardando(false);
  };

  const handleGuardarMetodo = async (metodo) => {
    const pct = Math.max(0, Math.min(100, parseFloat(descuentosLocal[metodo.id]) || 0));
    const res = await onActualizarMetodo(metodo.id, { descuento_pct: pct });
    if (res?.ok) {
      mostrarAviso('ok', `Descuento de "${metodo.nombre}" actualizado a ${pct}%.`);
    } else {
      mostrarAviso('error', res?.error || 'No se pudo actualizar el método');
    }
  };

  const handleToggleMetodo = async (metodo) => {
    await onActualizarMetodo(metodo.id, { activo: !metodo.activo });
  };

  const handleAgregarMetodo = async (e) => {
    e.preventDefault();
    if (!nuevoMetodo.nombre.trim()) return;
    setGuardando(true);
    const res = await onCrearMetodo({
      nombre: nuevoMetodo.nombre.trim(),
      descuento_pct: Math.max(0, Math.min(100, parseFloat(nuevoMetodo.descuento_pct) || 0)),
    });
    if (res?.ok) {
      mostrarAviso('ok', `Método "${nuevoMetodo.nombre.trim()}" agregado.`);
      setNuevoMetodo({ nombre: '', descuento_pct: '0' });
    } else {
      mostrarAviso('error', res?.error || 'Error al agregar método');
    }
    setGuardando(false);
  };

  const inputBase =
    'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
          Tasas, Empresa y Métodos de Pago
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Define la tasa BCV, tasa Binance, datos para Notas de Entrega/Presupuestos y los
          descuentos por cada método de pago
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

      {/* Tasas y Datos de la Empresa */}
      <form
        onSubmit={handleGuardarEmpresa}
        className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
            <DollarSign className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3>Tasas del Día (BCV y Binance)</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tasa BCV (Bs por $)
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={form.tasa_bcv}
                onChange={(e) => setForm({ ...form, tasa_bcv: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tasa Binance (Bs por $)
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={form.tasa_binance}
                onChange={(e) => setForm({ ...form, tasa_binance: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Descuento referencia Binance (%)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={form.descuento_binance_pct}
                  onChange={(e) => setForm({ ...form, descuento_binance_pct: e.target.value })}
                  className={inputBase}
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, descuento_binance_pct: sugeridoBinance })}
                  title="Calcular diferencia entre BCV y Binance"
                  className="px-2.5 py-2 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold rounded-lg hover:bg-amber-200 dark:hover:bg-amber-900/60 whitespace-nowrap cursor-pointer"
                >
                  Auto ({sugeridoBinance}%)
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Se usa para mostrar el precio con descuento Binance en fichas y catálogo.
              </p>
            </div>
          </div>
        </div>

        <hr className="border-slate-200 dark:border-slate-800" />

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
            <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3>Datos de la Empresa (Membrete de Presupuestos y Notas de Entrega)</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nombre de la Empresa
              </label>
              <input
                type="text"
                required
                value={form.nombre_empresa}
                onChange={(e) => setForm({ ...form, nombre_empresa: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                RIF
              </label>
              <input
                type="text"
                placeholder="Ej: J-12345678-9"
                value={form.rif_empresa}
                onChange={(e) => setForm({ ...form, rif_empresa: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Teléfono
              </label>
              <input
                type="text"
                placeholder="Ej: 0414-0000000"
                value={form.telefono_empresa}
                onChange={(e) => setForm({ ...form, telefono_empresa: e.target.value })}
                className={inputBase}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Dirección
              </label>
              <input
                type="text"
                placeholder="Dirección fiscal o comercial"
                value={form.direccion_empresa}
                onChange={(e) => setForm({ ...form, direccion_empresa: e.target.value })}
                className={inputBase}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 disabled:bg-indigo-400 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {guardando ? 'Guardando...' : 'Guardar Tasas y Empresa'}
          </button>
        </div>
      </form>

      {/* Descuentos por Método de Pago */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              Descuento Automático por Método de Pago
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Al elegir el método en un pedido, se aplica automáticamente su %
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 uppercase text-xs">
              <tr>
                <th className="px-6 py-3">Método de Pago</th>
                <th className="px-6 py-3">Descuento (%)</th>
                <th className="px-6 py-3">Estado</th>
                <th className="px-6 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {metodosPago.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-6 py-3 font-semibold text-slate-800 dark:text-slate-100">
                    {m.nombre}
                  </td>
                  <td className="px-6 py-3">
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={descuentosLocal[m.id] ?? '0'}
                        onChange={(e) =>
                          setDescuentosLocal({ ...descuentosLocal, [m.id]: e.target.value })
                        }
                        className="w-24 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-sm"
                      />
                      <Percent className="w-4 h-4 text-slate-400" />
                    </div>
                  </td>
                  <td className="px-6 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleMetodo(m)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                        m.activo
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m.activo ? 'Activo' : 'Oculto'}
                    </button>
                  </td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleGuardarMetodo(m)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> Guardar %
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`¿Eliminar método "${m.nombre}"?`)) {
                            onEliminarMetodo(m.id);
                          }
                        }}
                        className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                        title="Eliminar método"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Añadir método personalizado */}
        <form
          onSubmit={handleAgregarMetodo}
          className="p-4 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Nuevo método de pago
            </label>
            <input
              type="text"
              placeholder="Ej: Zinli, PayPal, Banesco Panamá..."
              value={nuevoMetodo.nombre}
              onChange={(e) => setNuevoMetodo({ ...nuevoMetodo, nombre: e.target.value })}
              className={inputBase}
            />
          </div>
          <div className="w-full sm:w-36">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Descuento (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="100"
              value={nuevoMetodo.descuento_pct}
              onChange={(e) => setNuevoMetodo({ ...nuevoMetodo, descuento_pct: e.target.value })}
              className={inputBase}
            />
          </div>
          <button
            type="submit"
            disabled={guardando}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-800 dark:bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-slate-700 dark:hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Añadir Método
          </button>
        </form>
      </div>
    </div>
  );
}