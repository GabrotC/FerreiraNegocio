import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  Zap,
  BarChart3,
  LogOut,
  Wifi,
  AlertCircle,
  RefreshCw,
  Sun,
  Moon,
  Settings,
  Building2,
  Wallet,
  ClipboardList,
  Map,
  Truck,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import ResumenVendedor from './components/ResumenVendedor';
import PuntoVenta from './components/PuntoVenta';
import PedidosPresupuestos from './components/PedidosPresupuestos';
import Inventario from './components/Inventario';
import Usuarios from './components/Usuarios';
import Configuracion from './components/Configuracion';
import Clientes from './components/Clientes';
import CuentasPorCobrar from './components/CuentasPorCobrar';
import Rutas from './components/Rutas';
import Proveedores from './components/Proveedores';

const SELECT_VENTAS = `
  id, vendedor_id, cliente_id, tipo_documento, estado, numero_documento,
  condicion_pago, dias_credito, fecha_vencimiento, metodo_pago,
  subtotal, descuento_metodo_pct, descuento_adicional_pct, descuento_total,
  total, monto_pagado, estado_pago, tasa_bcv_aplicada, tasa_binance_aplicada,
  observaciones, fecha, fecha_aprobacion,
  perfiles:perfiles!ventas_vendedor_id_fkey ( nombre, usuario, email, codigo_interno ),
  clientes ( id, codigo_interno, razon_social, rif, telefono, correo, zona, direccion, representante, limite_credito, dias_credito_default ),
  detalle_ventas (
    id, cantidad, precio_unitario, subtotal,
    productos ( nombre, codigo_interno, referencia, marca, unidad_medida )
  )
`;

export default function App() {
  const [tema, setTema] = useState(() => localStorage.getItem('fn_tema') || 'light');
  const [sesion, setSesion] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [errorPerfil, setErrorPerfil] = useState('');
  const [cargandoAuth, setCargandoAuth] = useState(true);
  const [vista, setVista] = useState('');

  const [config, setConfig] = useState({
    nombre_empresa: 'La Chispa Speed 7',
    tasa_bcv: 1,
    tasa_binance: 1,
    descuento_binance_pct: 0,
  });
  const [metodosPago, setMetodosPago] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [productos, setProductos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [pagosClientes, setPagosClientes] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [rutas, setRutas] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [comprasProveedores, setComprasProveedores] = useState([]);
  const [pagosProveedores, setPagosProveedores] = useState([]);

  useEffect(() => {
    const html = document.documentElement;
    if (tema === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
    localStorage.setItem('fn_tema', tema);
  }, [tema]);

  const toggleTema = () => setTema((actual) => (actual === 'dark' ? 'light' : 'dark'));

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSesion(session);
      setCargandoAuth(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSesion(session);
      if (!session) {
        setPerfil(null);
        setErrorPerfil('');
        setVista('');
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const cargarPerfil = useCallback(async () => {
    if (!sesion?.user) return;
    setErrorPerfil('');

    const { data, error } = await supabase
      .from('perfiles')
      .select('*')
      .eq('id', sesion.user.id)
      .maybeSingle();

    if (error) {
      setErrorPerfil(`Error leyendo el perfil: ${error.message}`);
      return;
    }
    if (!data) {
      setErrorPerfil('Tu cuenta no tiene perfil registrado en la base de datos.');
      return;
    }
    if (data.activo === false) {
      await supabase.auth.signOut();
      return;
    }

    setPerfil(data);
    setVista((actual) => {
      if (!actual) return data.rol === 'admin' ? 'dashboard' : 'mis-ventas';
      if (data.rol === 'admin') return actual === 'mis-ventas' ? 'dashboard' : actual;
      return ['dashboard', 'usuarios', 'configuracion', 'rutas', 'proveedores'].includes(actual)
        ? 'mis-ventas'
        : actual;
    });
  }, [sesion]);

  useEffect(() => {
    cargarPerfil();
  }, [cargarPerfil]);

  const cargarDatos = useCallback(async () => {
    if (!perfil) return;

    const [
      { data: cfg },
      { data: mtd },
      { data: mrc },
      { data: prods },
      { data: clis },
      { data: vts },
      { data: pags },
    ] = await Promise.all([
      supabase.from('configuracion_empresa').select('*').eq('id', 1).maybeSingle(),
      supabase.from('metodos_pago').select('*').order('orden', { ascending: true }),
      supabase.from('marcas').select('*').order('nombre', { ascending: true }),
      supabase.from('productos').select('*').eq('activo', true).order('nombre', { ascending: true }),
      supabase.from('clientes').select('*').eq('activo', true).order('razon_social', { ascending: true }),
      supabase.from('ventas').select(SELECT_VENTAS).order('fecha', { ascending: false }),
      supabase
        .from('pagos_clientes')
        .select(`
          id, venta_id, cliente_id, vendedor_id, monto, metodo_pago, referencia_pago, notas, fecha,
          ventas ( numero_documento ),
          clientes ( codigo_interno, razon_social )
        `)
        .order('fecha', { ascending: false })
        .limit(100),
    ]);

    if (cfg) setConfig(cfg);
    if (mtd) setMetodosPago(mtd);
    if (mrc) setMarcas(mrc);
    if (prods) setProductos(prods);
    if (clis) setClientes(clis);
    if (vts) setVentas(vts);
    if (pags) setPagosClientes(pags);

    if (perfil.rol === 'admin') {
      const [
        { data: movs },
        { data: users },
        { data: rts },
        { data: provs },
        { data: cmps },
        { data: pagsProv },
      ] = await Promise.all([
        supabase
          .from('movimientos_inventario')
          .select('id, tipo, cantidad, motivo, fecha, productos ( nombre ), perfiles ( nombre )')
          .order('fecha', { ascending: false })
          .limit(40),
        supabase
          .from('perfiles')
          .select('*')
          .order('rol', { ascending: true })
          .order('nombre', { ascending: true }),
        supabase
          .from('rutas')
          .select(`
            id, nombre, zona, vendedor_id, fecha_programada, estado, notas, created_at,
            perfiles ( nombre, codigo_interno ),
            ruta_paradas (
              id, orden, visitado, observacion, cliente_id, venta_id,
              clientes ( id, codigo_interno, razon_social, zona, direccion, telefono, representante ),
              ventas ( id, numero_documento, total, estado_pago )
            )
          `)
          .order('fecha_programada', { ascending: false }),
        supabase
          .from('proveedores')
          .select('*')
          .eq('activo', true)
          .order('nombre', { ascending: true }),
        supabase
          .from('compras_proveedores')
          .select(`
            id, proveedor_id, numero_factura, descripcion, monto_total, monto_pagado,
            estado_pago, fecha_compra, fecha_vencimiento, created_at,
            proveedores ( id, codigo_interno, nombre )
          `)
          .order('fecha_compra', { ascending: false }),
        supabase
          .from('pagos_proveedores')
          .select(`
            id, compra_id, proveedor_id, monto, metodo_pago, referencia, fecha_pago, notas,
            proveedores ( nombre ),
            compras_proveedores ( numero_factura, descripcion )
          `)
          .order('fecha_pago', { ascending: false })
          .limit(100),
      ]);

      if (movs) setMovimientos(movs);
      if (users) setUsuarios(users);
      if (rts) setRutas(rts);
      if (provs) setProveedores(provs);
      if (cmps) setComprasProveedores(cmps);
      if (pagsProv) setPagosProveedores(pagsProv);
    }
  }, [perfil]);

  useEffect(() => {
    if (!perfil) return;
    cargarDatos();

    const canal = supabase
      .channel('chispa-speed-realtime-full')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'marcas' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clientes' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pagos_clientes' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion_empresa' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'metodos_pago' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'detalle_ventas' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'movimientos_inventario' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rutas' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ruta_paradas' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'proveedores' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'compras_proveedores' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pagos_proveedores' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'perfiles' }, () => {
        cargarPerfil();
        cargarDatos();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [perfil, cargarDatos, cargarPerfil]);

  // Insignias de notificación en tiempo real
  const pedidosEnColaCount = useMemo(
    () => ventas.filter((v) => v.estado === 'en_cola').length,
    [ventas]
  );

  const cuentasVencidasCount = useMemo(() => {
    const ahora = Date.now();
    return ventas.filter((v) => {
      if (v.estado !== 'aprobado' || !v.fecha_vencimiento) return false;
      const total = Number(v.total || 0);
      const pagado = v.estado_pago === 'pagado' ? total : Number(v.monto_pagado || 0);
      if (total - pagado <= 0.01) return false;
      return new Date(v.fecha_vencimiento).getTime() < ahora;
    }).length;
  }, [ventas]);

  // Subida de archivos
  const subirFotoProducto = async (archivo) => {
    if (!archivo) return { ok: true, url: '' };
    const ext = archivo.name.split('.').pop()?.toLowerCase() || 'jpg';
    const nombreArchivo = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await supabase.storage
      .from('productos')
      .upload(nombreArchivo, archivo, { cacheControl: '3600', upsert: false });

    if (error) return { ok: false, error: `Error subiendo foto: ${error.message}` };
    const { data } = supabase.storage.from('productos').getPublicUrl(nombreArchivo);
    return { ok: true, url: data.publicUrl };
  };

  const subirDocumentoRif = async (archivo) => {
    if (!archivo) return { ok: true, url: '', nombre: '' };
    const ext = archivo.name.split('.').pop()?.toLowerCase() || 'pdf';
    const nombreArchivo = `rif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await supabase.storage
      .from('documentos')
      .upload(nombreArchivo, archivo, { cacheControl: '3600', upsert: false });

    if (error) return { ok: false, error: `Error subiendo documento RIF: ${error.message}` };
    const { data } = supabase.storage.from('documentos').getPublicUrl(nombreArchivo);
    return { ok: true, url: data.publicUrl, nombre: archivo.name };
  };

  const asegurarMarcaGuardada = async (nombreMarca) => {
    const limpia = (nombreMarca || '').trim();
    if (!limpia) return;
    await supabase.from('marcas').upsert([{ nombre: limpia }], { onConflict: 'nombre' });
  };

  // Acciones de Pedidos y Presupuestos
  const crearPedidoOPresupuesto = async ({
    carrito,
    clienteId,
    tipoDocumento,
    condicionPago,
    diasCredito,
    metodoPago,
    descuentoAdicionalPct,
    estaPagado,
    observaciones,
    aprobarInmediato,
  }) => {
    const items = carrito.map((i) => ({
      producto_id: i.producto.id,
      cantidad: i.cantidad,
    }));

    const { data: ventaId, error } = await supabase.rpc('crear_pedido_o_presupuesto', {
      p_items: items,
      p_cliente_id: clienteId,
      p_tipo_documento: tipoDocumento,
      p_condicion_pago: condicionPago,
      p_dias_credito: diasCredito,
      p_metodo_pago: metodoPago,
      p_descuento_adicional_pct: descuentoAdicionalPct,
      p_esta_pagado: estaPagado,
      p_observaciones: observaciones,
      p_aprobar_inmediato: aprobarInmediato,
    });

    if (error) return { ok: false, error: error.message };

    const { data: ventaCompleta } = await supabase
      .from('ventas')
      .select(SELECT_VENTAS)
      .eq('id', ventaId)
      .maybeSingle();

    await cargarDatos();
    return { ok: true, ventaId, venta: ventaCompleta };
  };

  const enviarPresupuestoACola = async (ventaId) => {
    const { error } = await supabase.rpc('enviar_presupuesto_a_cola', { p_venta_id: ventaId });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const aprobarPedido = async (ventaId) => {
    const { error } = await supabase.rpc('aprobar_pedido', { p_venta_id: ventaId });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const rechazarPedido = async (ventaId, motivo) => {
    const { error } = await supabase.rpc('rechazar_pedido', {
      p_venta_id: ventaId,
      p_motivo: motivo,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const eliminarVenta = async (ventaId, devolverStock = true) => {
    const { error } = await supabase.rpc('eliminar_venta', {
      p_venta_id: ventaId,
      p_devolver_stock: devolverStock,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  // Acciones de Clientes y Cobranzas
  const crearCliente = async ({ archivoRif, ...datos }) => {
    let docUrl = '';
    let docNombre = '';
    if (archivoRif) {
      const subida = await subirDocumentoRif(archivoRif);
      if (!subida.ok) return subida;
      docUrl = subida.url;
      docNombre = subida.nombre;
    }

    const { error } = await supabase.from('clientes').insert([
      { ...datos, documento_rif_url: docUrl, documento_rif_nombre: docNombre },
    ]);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const actualizarCliente = async (id, campos, archivoRif) => {
    let docUrl = campos.documento_rif_url || '';
    let docNombre = campos.documento_rif_nombre || '';
    if (archivoRif) {
      const subida = await subirDocumentoRif(archivoRif);
      if (!subida.ok) return subida;
      docUrl = subida.url;
      docNombre = subida.nombre;
    }

    const { error } = await supabase
      .from('clientes')
      .update({
        ...campos,
        documento_rif_url: docUrl,
        documento_rif_nombre: docNombre,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const eliminarCliente = async (id) => {
    await supabase.from('clientes').update({ activo: false }).eq('id', id);
    await cargarDatos();
  };

  const importarClientesMasivo = async (lote) => {
    const { error } = await supabase
      .from('clientes')
      .upsert(lote, { onConflict: 'codigo_interno' });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const registrarAbonoCliente = async ({ ventaId, monto, metodoPago, referencia, notas }) => {
    const { error } = await supabase.rpc('registrar_abono_cliente', {
      p_venta_id: ventaId,
      p_monto: monto,
      p_metodo_pago: metodoPago,
      p_referencia: referencia,
      p_notas: notas,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  // Acciones de Control de Rutas (solo Admin)
  const crearRuta = async (datos) => {
    const { error } = await supabase.from('rutas').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const actualizarEstadoRuta = async (rutaId, estado) => {
    await supabase.from('rutas').update({ estado }).eq('id', rutaId);
    await cargarDatos();
  };

  const eliminarRuta = async (rutaId) => {
    await supabase.from('rutas').delete().eq('id', rutaId);
    await cargarDatos();
  };

  const agregarParadaRuta = async (datos) => {
    const { error } = await supabase.from('ruta_paradas').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const toggleParadaVisitada = async (paradaId, visitado) => {
    await supabase.from('ruta_paradas').update({ visitado }).eq('id', paradaId);
    await cargarDatos();
  };

  const eliminarParadaRuta = async (paradaId) => {
    await supabase.from('ruta_paradas').delete().eq('id', paradaId);
    await cargarDatos();
  };

  // Acciones de Proveedores y Cuentas por Pagar (solo Admin)
  const crearProveedor = async (datos) => {
    const { error } = await supabase.from('proveedores').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const eliminarProveedor = async (id) => {
    await supabase.from('proveedores').update({ activo: false }).eq('id', id);
    await cargarDatos();
  };

  const crearCompraProveedor = async ({
    proveedor_id,
    numero_factura,
    descripcion,
    monto_total,
    fecha_compra,
    fecha_vencimiento,
    pago_inicial,
    metodo_pago,
    referencia,
  }) => {
    const { data, error } = await supabase
      .from('compras_proveedores')
      .insert([
        {
          proveedor_id,
          numero_factura,
          descripcion,
          monto_total,
          monto_pagado: 0,
          estado_pago: 'pendiente',
          fecha_compra,
          fecha_vencimiento,
        },
      ])
      .select()
      .single();

    if (error) return { ok: false, error: error.message };

    if (data && pago_inicial > 0) {
      const { error: errPago } = await supabase.rpc('registrar_pago_proveedor', {
        p_compra_id: data.id,
        p_monto: pago_inicial,
        p_metodo_pago: metodo_pago || 'Transferencia',
        p_referencia: referencia || '',
        p_fecha_pago: fecha_compra,
        p_notas: pago_inicial >= monto_total ? 'Pago completo al registrar compra' : 'Abono inicial',
      });
      if (errPago) return { ok: false, error: errPago.message };
    }

    await cargarDatos();
    return { ok: true };
  };

  const eliminarCompraProveedor = async (compraId) => {
    await supabase.from('compras_proveedores').delete().eq('id', compraId);
    await cargarDatos();
  };

  const registrarPagoProveedor = async ({
    compraId,
    monto,
    metodoPago,
    referencia,
    fechaPago,
    notas,
  }) => {
    const { error } = await supabase.rpc('registrar_pago_proveedor', {
      p_compra_id: compraId,
      p_monto: monto,
      p_metodo_pago: metodoPago,
      p_referencia: referencia,
      p_fecha_pago: fechaPago,
      p_notas: notas,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  // Acciones de Configuración, Métodos de Pago y Marcas
  const guardarConfig = async (campos) => {
    const { error } = await supabase
      .from('configuracion_empresa')
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq('id', 1);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const actualizarMetodo = async (id, campos) => {
    const { error } = await supabase.from('metodos_pago').update(campos).eq('id', id);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const crearMetodo = async ({ nombre, descuento_pct }) => {
    const { error } = await supabase
      .from('metodos_pago')
      .insert([{ nombre, descuento_pct, orden: metodosPago.length + 1 }]);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const eliminarMetodo = async (id) => {
    await supabase.from('metodos_pago').delete().eq('id', id);
    await cargarDatos();
  };

  const crearMarca = async (nombre) => {
    const { error } = await supabase.from('marcas').insert([{ nombre }]);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const eliminarMarca = async (id) => {
    await supabase.from('marcas').delete().eq('id', id);
    await cargarDatos();
  };

  // Acciones de Inventario
  const crearProducto = async ({
    codigo_interno,
    referencia,
    nombre,
    marca,
    categoria,
    unidad_medida,
    ubicacion,
    vehiculos_compatibles,
    descripcion,
    precio,
    stockInicial,
    stock_minimo,
    archivoFoto,
  }) => {
    let fotoUrl = '';
    if (archivoFoto) {
      const subida = await subirFotoProducto(archivoFoto);
      if (!subida.ok) return subida;
      fotoUrl = subida.url;
    }
    await asegurarMarcaGuardada(marca);

    const { data, error } = await supabase
      .from('productos')
      .insert([
        {
          codigo_interno,
          referencia,
          nombre,
          marca,
          categoria,
          unidad_medida,
          ubicacion,
          vehiculos_compatibles,
          descripcion,
          foto_url: fotoUrl,
          precio,
          stock: 0,
          stock_minimo,
        },
      ])
      .select()
      .single();

    if (error) return { ok: false, error: error.message };

    if (data && stockInicial > 0) {
      const { error: errStock } = await supabase.rpc('registrar_entrada_stock', {
        p_producto_id: data.id,
        p_cantidad: stockInicial,
        p_motivo: 'Stock inicial de producto nuevo',
      });
      if (errStock) return { ok: false, error: errStock.message };
    }
    await cargarDatos();
    return { ok: true };
  };

  const importarProductosMasivo = async (lote) => {
    const marcasUnicas = [...new Set(lote.map((i) => i.marca).filter(Boolean))];
    if (marcasUnicas.length > 0) {
      await supabase
        .from('marcas')
        .upsert(
          marcasUnicas.map((nombre) => ({ nombre })),
          { onConflict: 'nombre' }
        );
    }
    const { error } = await supabase.from('productos').insert(lote);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const actualizarProducto = async (id, campos, archivoFoto) => {
    let fotoUrl = campos.foto_url || '';
    if (archivoFoto) {
      const subida = await subirFotoProducto(archivoFoto);
      if (!subida.ok) return subida;
      fotoUrl = subida.url;
    }
    await asegurarMarcaGuardada(campos.marca);

    const { error } = await supabase
      .from('productos')
      .update({ ...campos, foto_url: fotoUrl, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const desactivarProducto = async (id) => {
    await supabase.from('productos').update({ activo: false }).eq('id', id);
    await cargarDatos();
  };

  const registrarEntrada = async (productoId, cantidad, motivo) => {
    const { error } = await supabase.rpc('registrar_entrada_stock', {
      p_producto_id: productoId,
      p_cantidad: cantidad,
      p_motivo: motivo,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const eliminarMovimiento = async (movimientoId) => {
    const { error } = await supabase.rpc('eliminar_movimiento', {
      p_movimiento_id: movimientoId,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  // Acciones de Usuarios
  const crearUsuario = async ({ codigo_interno, usuario, nombre, password, rol }) => {
    const { error } = await supabase.rpc('crear_usuario_sistema', {
      p_usuario: usuario,
      p_nombre: nombre,
      p_password: password,
      p_rol: rol,
      p_codigo_interno: codigo_interno || '',
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const actualizarCodigoVendedor = async (userId, codigo) => {
    const { error } = await supabase
      .from('perfiles')
      .update({ codigo_interno: codigo })
      .eq('id', userId);
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const cambiarClaveUsuario = async (userId, nuevaClave) => {
    const { error } = await supabase.rpc('cambiar_clave_usuario', {
      p_user_id: userId,
      p_nueva_clave: nuevaClave,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const toggleUsuarioActivo = async (userId, activo) => {
    const { error } = await supabase.rpc('toggle_usuario_activo', {
      p_user_id: userId,
      p_activo: activo,
    });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true };
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    setVista('');
  };

  if (cargandoAuth) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center text-slate-700 dark:text-slate-200 text-sm">
        Cargando La Chispa Speed 7...
      </div>
    );
  }

  if (!sesion) return <Login tema={tema} onToggleTema={toggleTema} />;

  if (!perfil) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-center">
          {errorPerfil ? (
            <>
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
              <p className="text-sm text-red-700 dark:text-red-400">{errorPerfil}</p>
            </>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">Cargando perfil...</p>
          )}
          <div className="flex justify-center gap-2">
            <button
              onClick={cargarPerfil}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reintentar
            </button>
            <button
              onClick={cerrarSesion}
              className="px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  const esAdmin = perfil.rol === 'admin';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row transition-colors">
      {/* Menú Lateral */}
      <aside className="w-full md:w-64 bg-slate-900 border-r border-slate-800 text-slate-100 flex flex-col shrink-0">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800">
          <div className="p-2 bg-amber-500 rounded-lg">
            <Zap className="w-5 h-5 text-slate-950 fill-slate-950" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base leading-tight truncate">
              {config?.nombre_empresa || 'La Chispa Speed 7'}
            </h1>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <Wifi className="w-3 h-3" /> En vivo
            </span>
          </div>
        </div>

        <div className="p-4 border-b border-slate-800 bg-slate-950/40">
          <p className="text-sm font-semibold text-white truncate">{perfil.nombre}</p>
          <p className="text-xs text-slate-400 font-mono truncate">
            @{perfil.usuario} {perfil.codigo_interno ? `· ${perfil.codigo_interno}` : ''}
          </p>
          <span className="inline-block mt-1.5 text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 uppercase font-semibold">
            {perfil.rol}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {esAdmin ? (
            <button
              onClick={() => setVista('dashboard')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                vista === 'dashboard'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" /> Panel y Gráficas
            </button>
          ) : (
            <button
              onClick={() => setVista('mis-ventas')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                vista === 'mis-ventas'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4" /> Vendido y Cobrado
            </button>
          )}

          <button
            onClick={() => setVista('pos')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              vista === 'pos' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ShoppingCart className="w-4 h-4" /> Pedido / Presupuesto
          </button>

          <button
            onClick={() => setVista('pedidos')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              vista === 'pedidos'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <span className="flex items-center gap-3">
              <ClipboardList className="w-4 h-4" /> Cola y Documentos
            </span>
            {pedidosEnColaCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-500 text-slate-950 rounded-full">
                {pedidosEnColaCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setVista('inventario')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              vista === 'inventario'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Package className="w-4 h-4" />
            {esAdmin ? 'Inventario y Catálogo' : 'Catálogo e Inventario'}
          </button>

          <button
            onClick={() => setVista('clientes')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              vista === 'clientes'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-4 h-4" /> Clientes ({clientes.length})
          </button>

          <button
            onClick={() => setVista('cobranzas')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              vista === 'cobranzas'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <span className="flex items-center gap-3">
              <Wallet className="w-4 h-4" /> Cuentas por Cobrar
            </span>
            {cuentasVencidasCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-500 text-white rounded-full">
                {cuentasVencidasCount}
              </span>
            )}
          </button>

          {esAdmin && (
            <>
              <div className="pt-2 pb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Administración
              </div>

              <button
                onClick={() => setVista('rutas')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  vista === 'rutas'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                 Control de Rutas
              </button>

              <button
                onClick={() => setVista('proveedores')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  vista === 'proveedores'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Truck className="w-4 h-4" /> Proveedores y Pagos
              </button>

              <button
                onClick={() => setVista('usuarios')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  vista === 'usuarios'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Users className="w-4 h-4" /> Vendedores y Claves
              </button>

              <button
                onClick={() => setVista('configuracion')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  vista === 'configuracion'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Settings className="w-4 h-4" /> Tasas y Pagos
              </button>
            </>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <button
            onClick={toggleTema}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
          >
            {tema === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" /> Modo Claro
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-indigo-400" /> Modo Oscuro
              </>
            )}
          </button>

          <button
            onClick={cerrarSesion}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-rose-300 hover:text-white hover:bg-rose-600/20 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido Principal + Barra Superior de Tasas y Botones Rápidos */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-900">
              BCV: Bs {Number(config?.tasa_bcv || 1).toFixed(2)}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-900">
              Binance: Bs {Number(config?.tasa_binance || 1).toFixed(2)}
              {Number(config?.descuento_binance_pct || 0) > 0 &&
                ` (-${Number(config.descuento_binance_pct)}%)`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setVista('pos')}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              + Pedido / Presup.
            </button>
            <button
              onClick={() => setVista('pedidos')}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
            >
              Cola ({pedidosEnColaCount})
            </button>
            <button
              onClick={() => setVista('clientes')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              + Cliente
            </button>
            <button
              onClick={() => setVista('cobranzas')}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              Cobranzas
            </button>
            <button
              onClick={() => setVista('inventario')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Catálogo
            </button>
            {esAdmin && (
              <>
                <button
                  onClick={() => setVista('rutas')}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Rutas
                </button>
                <button
                  onClick={() => setVista('proveedores')}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Proveedores
                </button>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 md:p-8 overflow-y-auto">
          {vista === 'dashboard' && esAdmin && (
            <Dashboard
              ventas={ventas}
              productos={productos}
              usuarios={usuarios}
              config={config}
              onEliminarVenta={eliminarVenta}
              onIrACola={() => setVista('pedidos')}
              tema={tema}
            />
          )}

          {vista === 'mis-ventas' && !esAdmin && (
            <ResumenVendedor
              ventas={ventas}
              perfil={perfil}
              config={config}
              tema={tema}
            />
          )}

          {vista === 'pos' && (
            <PuntoVenta
              esAdmin={esAdmin}
              productos={productos}
              clientes={clientes}
              ventas={ventas}
              metodosPago={metodosPago}
              config={config}
              usuarioActual={perfil}
              onCrearPedidoOPresupuesto={crearPedidoOPresupuesto}
              onIrAPedidos={() => setVista('pedidos')}
            />
          )}

          {vista === 'pedidos' && (
            <PedidosPresupuestos
              esAdmin={esAdmin}
              ventas={ventas}
              config={config}
              onAprobarPedido={aprobarPedido}
              onRechazarPedido={rechazarPedido}
              onEnviarPresupuestoACola={enviarPresupuestoACola}
              onEliminarVenta={eliminarVenta}
              onNuevoDocumento={() => setVista('pos')}
            />
          )}

          {vista === 'inventario' && (
            <Inventario
              esAdmin={esAdmin}
              productos={productos}
              movimientos={movimientos}
              marcas={marcas}
              config={config}
              onCrearProducto={crearProducto}
              onImportarProductosMasivo={importarProductosMasivo}
              onActualizarProducto={actualizarProducto}
              onDesactivarProducto={desactivarProducto}
              onRegistrarEntrada={registrarEntrada}
              onEliminarMovimiento={eliminarMovimiento}
              onCrearMarca={crearMarca}
              onEliminarMarca={eliminarMarca}
            />
          )}

          {vista === 'clientes' && (
            <Clientes
              esAdmin={esAdmin}
              clientes={clientes}
              ventas={ventas}
              onCrearCliente={crearCliente}
              onActualizarCliente={actualizarCliente}
              onEliminarCliente={eliminarCliente}
              onImportarClientesMasivo={importarClientesMasivo}
              onIrACobranzas={() => setVista('cobranzas')}
            />
          )}

          {vista === 'cobranzas' && (
            <CuentasPorCobrar
              esAdmin={esAdmin}
              ventas={ventas}
              pagosClientes={pagosClientes}
              clientes={clientes}
              metodosPago={metodosPago}
              onRegistrarAbono={registrarAbonoCliente}
            />
          )}

          {vista === 'rutas' && esAdmin && (
            <Rutas
              rutas={rutas}
              usuarios={usuarios}
              clientes={clientes}
              ventas={ventas}
              config={config}
              onCrearRuta={crearRuta}
              onActualizarEstadoRuta={actualizarEstadoRuta}
              onEliminarRuta={eliminarRuta}
              onAgregarParada={agregarParadaRuta}
              onToggleParadaVisitada={toggleParadaVisitada}
              onEliminarParada={eliminarParadaRuta}
            />
          )}

          {vista === 'proveedores' && esAdmin && (
            <Proveedores
              proveedores={proveedores}
              comprasProveedores={comprasProveedores}
              pagosProveedores={pagosProveedores}
              metodosPago={metodosPago}
              tema={tema}
              onCrearProveedor={crearProveedor}
              onEliminarProveedor={eliminarProveedor}
              onCrearCompraProveedor={crearCompraProveedor}
              onEliminarCompraProveedor={eliminarCompraProveedor}
              onRegistrarPagoProveedor={registrarPagoProveedor}
            />
          )}

          {vista === 'usuarios' && esAdmin && (
            <Usuarios
              usuarios={usuarios}
              perfilActual={perfil}
              onCrearUsuario={crearUsuario}
              onCambiarClave={cambiarClaveUsuario}
              onToggleActivo={toggleUsuarioActivo}
              onActualizarCodigoVendedor={actualizarCodigoVendedor}
            />
          )}

          {vista === 'configuracion' && esAdmin && (
            <Configuracion
              config={config}
              metodosPago={metodosPago}
              onGuardarConfig={guardarConfig}
              onActualizarMetodo={actualizarMetodo}
              onCrearMetodo={crearMetodo}
              onEliminarMetodo={eliminarMetodo}
            />
          )}
        </main>
      </div>
    </div>
  );
}