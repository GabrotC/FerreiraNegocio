import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  Map as MapIcon,
  Truck,
  Search,
  Menu,
  X,
  Percent,
  Landmark,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import Login from './components/Login';
import BuscadorGlobal from './components/BuscadorGlobal';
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
import Comisiones from './components/Comisiones';
import Bancos from './components/Bancos';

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

const PERMISOS_ADMIN = {
  dashboard: true,
  mis_ventas: false,
  pos: true,
  pedidos: true,
  inventario: true,
  clientes: true,
  cobranzas: true,
  comisiones: true,
  bancos: true,
  rutas: true,
  proveedores: true,
  usuarios: true,
  configuracion: true,
};

const PERMISOS_VENDEDOR_DEFAULT = {
  dashboard: false,
  mis_ventas: true,
  pos: true,
  pedidos: true,
  inventario: true,
  clientes: false,
  cobranzas: false,
  comisiones: false,
  bancos: false,
  rutas: false,
  proveedores: false,
  usuarios: false,
  configuracion: false,
};

const PERMISOS_COBRANZA_DEFAULT = {
  dashboard: false,
  mis_ventas: false,
  pos: false,
  pedidos: true,
  inventario: false,
  clientes: true,
  cobranzas: true,
  comisiones: true,
  bancos: false,
  rutas: false,
  proveedores: false,
  usuarios: false,
  configuracion: false,
};

const ORDEN_VISTAS_INICIO = [
  { vista: 'dashboard', permiso: 'dashboard' },
  { vista: 'mis-ventas', permiso: 'mis_ventas' },
  { vista: 'cobranzas', permiso: 'cobranzas' },
  { vista: 'comisiones', permiso: 'comisiones' },
  { vista: 'pos', permiso: 'pos' },
  { vista: 'bancos', permiso: 'bancos' },
  { vista: 'pedidos', permiso: 'pedidos' },
  { vista: 'inventario', permiso: 'inventario' },
  { vista: 'clientes', permiso: 'clientes' },
  { vista: 'rutas', permiso: 'rutas' },
  { vista: 'proveedores', permiso: 'proveedores' },
  { vista: 'usuarios', permiso: 'usuarios' },
  { vista: 'configuracion', permiso: 'configuracion' },
];

const permisoDeVista = (vistaId) => (vistaId === 'mis-ventas' ? 'mis_ventas' : vistaId);

function resolverPermisosDeRol(rolSlug, rolesLista = []) {
  if (rolSlug === 'admin') return PERMISOS_ADMIN;
  const encontrado = (rolesLista || []).find((r) => r.slug === rolSlug);
  if (encontrado && encontrado.permisos) return encontrado.permisos;
  if (rolSlug === 'cobranza') return PERMISOS_COBRANZA_DEFAULT;
  return PERMISOS_VENDEDOR_DEFAULT;
}

function vistaInicialPermitida(permisos, esAdmin) {
  if (esAdmin) return 'dashboard';
  const primera = ORDEN_VISTAS_INICIO.find((item) => Boolean(permisos?.[item.permiso]));
  return primera ? primera.vista : 'mis-ventas';
}

// Lee todos los registros superando el límite de 1.000 de Supabase usando bloques en paralelo
async function cargarTablaPaginada(tabla, selectCols, filtros = {}, orden = 'id') {
  const TAMANO_PAG = 1000;

  const construirQuery = (desde, hasta, conConteo = false) => {
    let q = supabase
      .from(tabla)
      .select(selectCols, conConteo ? { count: 'exact' } : undefined)
      .order(orden, { ascending: true })
      .order('id', { ascending: true })
      .range(desde, hasta);

    Object.entries(filtros).forEach(([col, val]) => {
      q = q.eq(col, val);
    });
    return q;
  };

  const primera = await construirQuery(0, TAMANO_PAG - 1, true);
  if (primera.error || !primera.data) {
    return { data: primera.data || null, error: primera.error };
  }

  if (primera.data.length < TAMANO_PAG) {
    return { data: primera.data, error: null };
  }

  if (typeof primera.count === 'number' && primera.count > TAMANO_PAG) {
    const total = Math.min(primera.count, 30000);
    const promesas = [];
    for (let desde = TAMANO_PAG; desde < total; desde += TAMANO_PAG) {
      promesas.push(construirQuery(desde, desde + TAMANO_PAG - 1, false));
    }
    const resultados = await Promise.all(promesas);
    let acumulado = [...primera.data];
    for (const r of resultados) {
      if (r.data && r.data.length > 0) {
        acumulado = acumulado.concat(r.data);
      }
    }
    return { data: acumulado, error: null };
  }

  // Respaldo secuencial si el conteo no viniera disponible
  let acumulado = [...primera.data];
  let desde = TAMANO_PAG;
  while (desde < 30000) {
    const { data, error } = await construirQuery(desde, desde + TAMANO_PAG - 1, false);
    if (error || !data || data.length === 0) break;
    acumulado = acumulado.concat(data);
    if (data.length < TAMANO_PAG) break;
    desde += TAMANO_PAG;
  }

  return { data: acumulado, error: null };
}

export default function App() {
  const [tema, setTema] = useState(() => localStorage.getItem('fn_tema') || 'light');
  const [sesion, setSesion] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [rolesSistema, setRolesSistema] = useState([]);
  const [errorPerfil, setErrorPerfil] = useState('');
  const [cargandoAuth, setCargandoAuth] = useState(true);
  const [vista, setVista] = useState('');
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);

  const pausarRealtimeRef = useRef(false);
  const timersRealtimeRef = useRef({});
  const ultimoSyncFocoRef = useRef(0);

  const [config, setConfig] = useState(() => {
    try {
      const guardada = localStorage.getItem('fn_config_empresa');
      if (guardada) return JSON.parse(guardada);
    } catch {
      // ignorar error de storage
    }
    return {
      nombre_empresa: 'INVERSIONES EL EXITO GRANDE, C.A.',
      tasa_bcv: 1,
      tasa_binance: 1,
      descuento_binance_pct: 0,
      comision_usd_pct: 10,
      comision_bs_pct: 7,
    };
  });

  const [metodosPago, setMetodosPago] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [unidades, setUnidades] = useState([]);
  const [productos, setProductos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [estadoCreditoClientes, setEstadoCreditoClientes] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [pagosClientes, setPagosClientes] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [rutas, setRutas] = useState([]);
  const [guiasDespacho, setGuiasDespacho] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [comprasProveedores, setComprasProveedores] = useState([]);
  const [pagosProveedores, setPagosProveedores] = useState([]);
  const [cuentasBancarias, setCuentasBancarias] = useState([]);
  const [movimientosBancarios, setMovimientosBancarios] = useState([]);

  useEffect(() => {
    const html = document.documentElement;
    if (tema === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
    localStorage.setItem('fn_tema', tema);
  }, [tema]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBuscadorAbierto((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTema = () => setTema((actual) => (actual === 'dark' ? 'light' : 'dark'));

  const irAVista = (nuevaVista) => {
    setVista(nuevaVista);
    setMenuMovilAbierto(false);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSesion(session);
      setCargandoAuth(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSesion(session);
      if (!session) {
        setPerfil(null);
        setRolesSistema([]);
        setErrorPerfil('');
        setVista('');
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const esAdmin = perfil?.rol === 'admin';

  const permisos = useMemo(() => {
    if (!perfil) return {};
    return resolverPermisosDeRol(perfil.rol, rolesSistema);
  }, [perfil, rolesSistema]);

  const puede = useCallback(
    (modulo) => {
      if (!perfil) return false;
      if (perfil.rol === 'admin') return modulo !== 'mis_ventas';
      return Boolean(permisos?.[modulo]);
    },
    [perfil, permisos]
  );

  const nombreRolActual = useMemo(() => {
    if (!perfil) return '';
    const encontrado = rolesSistema.find((r) => r.slug === perfil.rol);
    return encontrado?.nombre || perfil.rol;
  }, [perfil, rolesSistema]);

  const cargarPerfil = useCallback(async () => {
    if (!sesion?.user) return;
    setErrorPerfil('');

    const [{ data, error }, { data: rolesData }] = await Promise.all([
      supabase.from('perfiles').select('*').eq('id', sesion.user.id).maybeSingle(),
      supabase
        .from('roles_sistema')
        .select('*')
        .order('es_sistema', { ascending: false })
        .order('nombre', { ascending: true }),
    ]);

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

    const listaRoles = rolesData || [];
    setRolesSistema(listaRoles);
    setPerfil(data);

    const admin = data.rol === 'admin';
    const permsActuales = resolverPermisosDeRol(data.rol, listaRoles);

    setVista((actual) => {
      if (!actual) return vistaInicialPermitida(permsActuales, admin);
      const key = permisoDeVista(actual);
      if (admin) return actual === 'mis-ventas' ? 'dashboard' : actual;
      return permsActuales?.[key] ? actual : vistaInicialPermitida(permsActuales, false);
    });
  }, [sesion]);

  useEffect(() => {
    cargarPerfil();
  }, [cargarPerfil]);

  useEffect(() => {
    if (!perfil || !vista) return;
    const key = permisoDeVista(vista);
    if (!puede(key)) {
      setVista(vistaInicialPermitida(permisos, esAdmin));
    }
  }, [perfil, vista, puede, permisos, esAdmin]);

  // Carga separada 1: Productos y catálogos (solo se recarga si cambia inventario)
  const cargarProductos = useCallback(async () => {
    if (!perfil) return;
    const [{ data: mrc }, { data: cats }, { data: unds }, { data: prods }] = await Promise.all([
      supabase.from('marcas').select('*').order('nombre', { ascending: true }),
      supabase.from('categorias').select('*').order('nombre', { ascending: true }),
      supabase.from('unidades_medida').select('*').order('nombre', { ascending: true }),
      cargarTablaPaginada('productos', '*', { activo: true }, 'nombre'),
    ]);

    if (mrc) setMarcas(mrc);
    if (cats) setCategorias(cats);
    if (unds) setUnidades(unds);
    if (prods) setProductos(prods);
  }, [perfil]);

  // Carga separada 2: Clientes (solo se recarga si cambia el directorio de clientes)
  const cargarClientes = useCallback(async () => {
    if (!perfil) return;
    const admin = perfil.rol === 'admin';
    const perms = resolverPermisosDeRol(perfil.rol, rolesSistema);
    const has = (m) => admin || Boolean(perms?.[m]);
    const verClientesFull = has('clientes') || has('cobranzas') || has('rutas');
    const colsClientes = verClientesFull
      ? '*'
      : 'id, codigo_interno, razon_social, zona, limite_credito, dias_credito_default';

    const { data: clis } = await cargarTablaPaginada(
      'clientes',
      colsClientes,
      { activo: true },
      'razon_social'
    );
    if (clis) setClientes(clis);
  }, [perfil, rolesSistema]);

  // Carga separada 3: Datos operativos ligeros (ventas, cobranzas, bancos, tasas, rutas, etc.)
  const cargarOperaciones = useCallback(async () => {
    if (!perfil) return;
    const admin = perfil.rol === 'admin';
    const perms = resolverPermisosDeRol(perfil.rol, rolesSistema);
    const has = (m) => admin || Boolean(perms?.[m]);

    const verTodasVentas =
      has('dashboard') || has('cobranzas') || has('comisiones') || has('rutas') || has('bancos');
    const verPagosClientes = has('cobranzas') || has('comisiones') || has('bancos');
    const verPerfiles =
      has('usuarios') || has('dashboard') || has('comisiones') || has('cobranzas') || has('rutas');
    const verRutas = has('rutas');
    const verCompras = has('proveedores') || has('dashboard') || has('bancos');
    const verBancos = has('bancos');

    const ventasQuery = supabase
      .from('ventas')
      .select(SELECT_VENTAS)
      .order('fecha', { ascending: false });
    if (!verTodasVentas) ventasQuery.eq('vendedor_id', perfil.id);

    const [
      { data: cfg },
      { data: rolesData },
      { data: mtd },
      { data: vts },
      { data: credRes },
      { data: pags },
      { data: movs },
      { data: users },
      { data: rts },
      { data: guias },
      { data: provs },
      { data: cmps },
      { data: pagsProv },
      { data: ctasBanco },
      { data: movsBanco },
    ] = await Promise.all([
      supabase.from('configuracion_empresa').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('roles_sistema')
        .select('*')
        .order('es_sistema', { ascending: false })
        .order('nombre', { ascending: true }),
      supabase.from('metodos_pago').select('*').order('orden', { ascending: true }),
      ventasQuery,
      supabase.rpc('resumen_credito_clientes'),
      verPagosClientes
        ? supabase
            .from('pagos_clientes')
            .select(`
              id, venta_id, cliente_id, vendedor_id, monto, metodo_pago, referencia_pago, notas, comprobante_url, fecha,
              ventas ( numero_documento ),
              clientes ( codigo_interno, razon_social )
            `)
            .order('fecha', { ascending: false })
            .limit(300)
        : Promise.resolve({ data: null }),
      admin
        ? supabase
            .from('movimientos_inventario')
            .select('id, tipo, cantidad, motivo, fecha, productos ( nombre ), perfiles ( nombre )')
            .order('fecha', { ascending: false })
            .limit(40)
        : Promise.resolve({ data: null }),
      verPerfiles
        ? supabase
            .from('perfiles')
            .select('*')
            .order('rol', { ascending: true })
            .order('nombre', { ascending: true })
        : Promise.resolve({ data: null }),
      verRutas
        ? supabase
            .from('rutas')
            .select(`
              id, nombre, zona, vendedor_id, chofer_responsable, fecha_programada, estado, notas, created_at,
              perfiles ( nombre, codigo_interno ),
              ruta_paradas (
                id, orden, visitado, observacion, cliente_id, venta_id,
                clientes ( id, codigo_interno, razon_social, zona, direccion, telefono, representante ),
                ventas ( id, numero_documento, total, estado_pago )
              )
            `)
            .order('fecha_programada', { ascending: false })
        : Promise.resolve({ data: null }),
      verRutas
        ? supabase
            .from('guias_despacho')
            .select(`
              id, numero_guia, ruta_id, chofer_responsable, vehiculo, zona,
              fecha_emision, estado, cantidad_bultos, observaciones, created_at,
              rutas ( nombre )
            `)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: null }),
      verCompras
        ? supabase
            .from('proveedores')
            .select('*')
            .eq('activo', true)
            .order('nombre', { ascending: true })
        : Promise.resolve({ data: null }),
      verCompras
        ? supabase
            .from('compras_proveedores')
            .select(`
              id, proveedor_id, numero_factura, descripcion, forma_pago, descuento_general,
              monto_total, monto_pagado, estado_pago, fecha_compra, fecha_vencimiento, created_at,
              proveedores ( id, codigo_interno, nombre )
            `)
            .order('fecha_compra', { ascending: false })
        : Promise.resolve({ data: null }),
      verCompras
        ? supabase
            .from('pagos_proveedores')
            .select(`
              id, compra_id, proveedor_id, monto, metodo_pago, referencia, fecha_pago, notas,
              proveedores ( nombre ),
              compras_proveedores ( numero_factura, descripcion )
            `)
            .order('fecha_pago', { ascending: false })
            .limit(100)
        : Promise.resolve({ data: null }),
      verBancos
        ? supabase
            .from('cuentas_bancarias')
            .select('*')
            .eq('activa', true)
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: null }),
      verBancos
        ? supabase
            .from('movimientos_bancarios')
            .select(`
              id, cuenta_id, tipo, categoria, concepto, referencia, monto, fecha,
              conciliado, venta_id, compra_id, notas, registrado_por, created_at,
              ventas ( numero_documento ),
              compras_proveedores ( numero_factura )
            `)
            .order('fecha', { ascending: false })
            .order('id', { ascending: false })
            .limit(500)
        : Promise.resolve({ data: null }),
    ]);

    if (cfg) {
      setConfig(cfg);
      try {
        localStorage.setItem('fn_config_empresa', JSON.stringify(cfg));
      } catch {
        // ignorar error de storage
      }
    }
    if (rolesData) setRolesSistema(rolesData);
    if (mtd) setMetodosPago(mtd);
    if (vts) setVentas(vts);
    if (credRes) setEstadoCreditoClientes(credRes);
    if (pags) setPagosClientes(pags);
    if (movs) setMovimientos(movs);
    if (users) setUsuarios(users);
    if (rts) setRutas(rts);
    if (guias) setGuiasDespacho(guias);
    if (provs) setProveedores(provs);
    if (cmps) setComprasProveedores(cmps);
    if (pagsProv) setPagosProveedores(pagsProv);
    if (ctasBanco) setCuentasBancarias(ctasBanco);
    if (movsBanco) setMovimientosBancarios(movsBanco);
  }, [perfil, rolesSistema]);

  const cargarDatos = useCallback(async () => {
    if (!perfil) return;
    await Promise.all([cargarOperaciones(), cargarProductos(), cargarClientes()]);
  }, [perfil, cargarOperaciones, cargarProductos, cargarClientes]);

  const limpiarTimersRealtime = () => {
    Object.values(timersRealtimeRef.current).forEach((t) => clearTimeout(t));
    timersRealtimeRef.current = {};
  };

  const programarRecargaRealtime = useCallback(
    (canalTipo) => {
      if (pausarRealtimeRef.current) return;
      if (timersRealtimeRef.current[canalTipo]) {
        clearTimeout(timersRealtimeRef.current[canalTipo]);
      }
      const espera = canalTipo === 'productos' || canalTipo === 'clientes' ? 1400 : 900;
      timersRealtimeRef.current[canalTipo] = setTimeout(() => {
        if (pausarRealtimeRef.current) return;
        if (canalTipo === 'productos') cargarProductos();
        else if (canalTipo === 'clientes') cargarClientes();
        else if (canalTipo === 'perfil') {
          cargarPerfil();
          cargarOperaciones();
        } else {
          cargarOperaciones();
        }
      }, espera);
    },
    [cargarProductos, cargarClientes, cargarOperaciones, cargarPerfil]
  );

  useEffect(() => {
    if (!perfil) return;
    cargarDatos();

    const onProd = () => programarRecargaRealtime('productos');
    const onCli = () => programarRecargaRealtime('clientes');
    const onOps = () => programarRecargaRealtime('operaciones');
    const onPerfil = () => programarRecargaRealtime('perfil');

    const canal = supabase
      .channel('chispa-speed-realtime-enterprise')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, onProd)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'marcas' }, onProd)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categorias' }, onProd)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'unidades_medida' }, onProd)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clientes' }, onCli)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pagos_clientes' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion_empresa' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'metodos_pago' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'detalle_ventas' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'movimientos_inventario' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rutas' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ruta_paradas' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guias_despacho' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'proveedores' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'compras_proveedores' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pagos_proveedores' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cuentas_bancarias' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'movimientos_bancarios' }, onOps)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'roles_sistema' }, onPerfil)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'perfiles' }, onPerfil)
      .subscribe();

    return () => {
      limpiarTimersRealtime();
      supabase.removeChannel(canal);
    };
  }, [perfil, cargarDatos, programarRecargaRealtime]);

  // Al volver a la pestaña, solo refrescar operaciones ligeras y máximo cada 30 segundos
  useEffect(() => {
    if (!perfil) return;
    const syncSuave = () => {
      if (pausarRealtimeRef.current) return;
      const ahora = Date.now();
      if (ahora - ultimoSyncFocoRef.current < 30000) return;
      ultimoSyncFocoRef.current = ahora;
      cargarOperaciones();
    };
    const alVolver = () => {
      if (document.visibilityState === 'visible') syncSuave();
    };
    window.addEventListener('online', syncSuave);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.removeEventListener('online', syncSuave);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [perfil, cargarOperaciones]);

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

  // ===========================================================================
  // SUBIDA DE ARCHIVOS Y FUNCIONES CRUD
  // ===========================================================================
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

  const subirDocumentoStorage = async (archivo, prefijo = 'rif') => {
    if (!archivo) return { ok: true, url: '', nombre: '' };
    const ext = archivo.name.split('.').pop()?.toLowerCase() || 'jpg';
    const nombreArchivo = `${prefijo}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await supabase.storage
      .from('documentos')
      .upload(nombreArchivo, archivo, { cacheControl: '3600', upsert: false });

    if (error) return { ok: false, error: `Error subiendo archivo: ${error.message}` };
    const { data } = supabase.storage.from('documentos').getPublicUrl(nombreArchivo);
    return { ok: true, url: data.publicUrl, nombre: archivo.name };
  };

  const asegurarListasProducto = async ({ marca, categoria, unidad_medida }) => {
    if (marca?.trim()) {
      await supabase.from('marcas').upsert([{ nombre: marca.trim() }], { onConflict: 'nombre' });
    }
    if (categoria?.trim()) {
      await supabase
        .from('categorias')
        .upsert([{ nombre: categoria.trim() }], { onConflict: 'nombre' });
    }
    if (unidad_medida?.trim()) {
      await supabase
        .from('unidades_medida')
        .upsert([{ nombre: unidad_medida.trim() }], { onConflict: 'nombre' });
    }
  };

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

    await Promise.all([
      cargarOperaciones(),
      aprobarInmediato ? cargarProductos() : Promise.resolve(),
    ]);
    return { ok: true, ventaId, venta: ventaCompleta };
  };

  const enviarPresupuestoACola = async (ventaId) => {
    const { error } = await supabase.rpc('enviar_presupuesto_a_cola', { p_venta_id: ventaId });
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const aprobarPedido = async (ventaId) => {
    const { error } = await supabase.rpc('aprobar_pedido', { p_venta_id: ventaId });
    if (error) return { ok: false, error: error.message };
    await Promise.all([cargarOperaciones(), cargarProductos()]);
    return { ok: true };
  };

  const rechazarPedido = async (ventaId, motivo) => {
    const { error } = await supabase.rpc('rechazar_pedido', {
      p_venta_id: ventaId,
      p_motivo: motivo,
    });
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const eliminarVenta = async (ventaId, devolverStock = true) => {
    const { error } = await supabase.rpc('eliminar_venta', {
      p_venta_id: ventaId,
      p_devolver_stock: devolverStock,
    });
    if (error) return { ok: false, error: error.message };
    await Promise.all([
      cargarOperaciones(),
      devolverStock ? cargarProductos() : Promise.resolve(),
    ]);
    return { ok: true };
  };

  const crearCliente = async ({ archivoRif, ...datos }) => {
    let docUrl = '';
    let docNombre = '';
    if (archivoRif) {
      const subida = await subirDocumentoStorage(archivoRif, 'rif');
      if (!subida.ok) return subida;
      docUrl = subida.url;
      docNombre = subida.nombre;
    }

    const { error } = await supabase.from('clientes').insert([
      { ...datos, documento_rif_url: docUrl, documento_rif_nombre: docNombre },
    ]);
    if (error) return { ok: false, error: error.message };
    await cargarClientes();
    return { ok: true };
  };

  const actualizarCliente = async (id, campos, archivoRif) => {
    let docUrl = campos.documento_rif_url || '';
    let docNombre = campos.documento_rif_nombre || '';
    if (archivoRif) {
      const subida = await subirDocumentoStorage(archivoRif, 'rif');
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
    await cargarClientes();
    return { ok: true };
  };

  const eliminarCliente = async (id) => {
    await supabase.from('clientes').update({ activo: false }).eq('id', id);
    await cargarClientes();
  };

  const importarClientesMasivo = async (loteCompleto, onProgreso) => {
    const total = Array.isArray(loteCompleto) ? loteCompleto.length : 0;
    if (total === 0) return { ok: true, importados: 0, fallidos: 0 };

    pausarRealtimeRef.current = true;
    limpiarTimersRealtime();

    const TAMANO_LOTE = 150;
    let procesados = 0;
    let importados = 0;
    let fallidos = 0;
    let ultimoError = '';

    const intentarUpsert = async (bloque, intentos = 2) => {
      for (let t = 0; t <= intentos; t++) {
        const { error } = await supabase
          .from('clientes')
          .upsert(bloque, { onConflict: 'codigo_interno' });
        if (!error) return { ok: true };
        ultimoError = error.message || 'Error desconocido';
        if (t < intentos && !/violates|constraint|invalid/i.test(ultimoError)) {
          await new Promise((r) => setTimeout(r, 700 * (t + 1)));
        } else {
          return { ok: false, error: ultimoError };
        }
      }
      return { ok: false, error: ultimoError };
    };

    try {
      for (let i = 0; i < total; i += TAMANO_LOTE) {
        const chunk = loteCompleto.slice(i, i + TAMANO_LOTE);
        if (onProgreso) {
          onProgreso({
            actual: procesados,
            total,
            fallidos,
            texto: `Subiendo lote ${Math.floor(i / TAMANO_LOTE) + 1} de ${Math.ceil(total / TAMANO_LOTE)} (${procesados}/${total})...`,
          });
        }

        const res = await intentarUpsert(chunk, 2);
        if (res.ok) {
          importados += chunk.length;
          procesados += chunk.length;
        } else {
          for (let j = 0; j < chunk.length; j += 15) {
            const sub = chunk.slice(j, j + 15);
            const resSub = await intentarUpsert(sub, 1);
            if (resSub.ok) {
              importados += sub.length;
              procesados += sub.length;
            } else {
              for (const fila of sub) {
                const resUno = await intentarUpsert([fila], 0);
                if (resUno.ok) importados += 1;
                else fallidos += 1;
                procesados += 1;
              }
            }
          }
        }

        if (onProgreso) {
          onProgreso({
            actual: procesados,
            total,
            fallidos,
            texto: `Guardados ${importados} de ${total} cliente(s)...`,
          });
        }
      }

      if (onProgreso) {
        onProgreso({
          actual: total,
          total,
          fallidos,
          texto: 'Sincronizando directorio completo de clientes...',
        });
      }

      await cargarClientes();

      if (importados === 0 && fallidos > 0) {
        return { ok: false, error: ultimoError || 'No se pudo importar ningún cliente.' };
      }

      return { ok: true, importados, fallidos, ultimoError };
    } catch (err) {
      return { ok: false, error: err?.message || 'Error inesperado subiendo clientes.' };
    } finally {
      pausarRealtimeRef.current = false;
    }
  };

  const registrarAbonoCliente = async ({
    ventaId,
    monto,
    metodoPago,
    referencia,
    notas,
    archivoComprobante,
  }) => {
    let comprobanteUrl = '';
    if (archivoComprobante) {
      const sub = await subirDocumentoStorage(archivoComprobante, 'pago');
      if (!sub.ok) return sub;
      comprobanteUrl = sub.url;
    }

    const { error } = await supabase.rpc('registrar_abono_cliente', {
      p_venta_id: ventaId,
      p_monto: monto,
      p_metodo_pago: metodoPago,
      p_referencia: referencia,
      p_notas: notas,
      p_comprobante_url: comprobanteUrl,
    });
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const crearRuta = async (datos) => {
    const { error } = await supabase.from('rutas').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const actualizarEstadoRuta = async (rutaId, estado) => {
    await supabase.from('rutas').update({ estado }).eq('id', rutaId);
    await cargarOperaciones();
  };

  const eliminarRuta = async (rutaId) => {
    await supabase.from('rutas').delete().eq('id', rutaId);
    await cargarOperaciones();
  };

  const agregarParadaRuta = async (datos) => {
    const { error } = await supabase.from('ruta_paradas').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const toggleParadaVisitada = async (paradaId, visitado) => {
    await supabase.from('ruta_paradas').update({ visitado }).eq('id', paradaId);
    await cargarOperaciones();
  };

  const eliminarParadaRuta = async (paradaId) => {
    await supabase.from('ruta_paradas').delete().eq('id', paradaId);
    await cargarOperaciones();
  };

  const crearGuiaDespacho = async (datos) => {
    const { error } = await supabase.from('guias_despacho').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const actualizarEstadoGuia = async (guiaId, estado) => {
    await supabase.from('guias_despacho').update({ estado }).eq('id', guiaId);
    await cargarOperaciones();
  };

  const eliminarGuiaDespacho = async (guiaId) => {
    await supabase.from('guias_despacho').delete().eq('id', guiaId);
    await cargarOperaciones();
  };

  const crearProveedor = async (datos) => {
    const { error } = await supabase.from('proveedores').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const eliminarProveedor = async (id) => {
    await supabase.from('proveedores').update({ activo: false }).eq('id', id);
    await cargarOperaciones();
  };

  const crearCompraProveedor = async ({
    proveedor_id,
    numero_factura,
    descripcion,
    forma_pago,
    descuento_general = 0,
    monto_total,
    fecha_compra,
    fecha_vencimiento,
    pago_inicial,
    metodo_pago,
    referencia,
  }) => {
    const formaFinal = forma_pago || metodo_pago || 'Transferencia';
    const { data, error } = await supabase
      .from('compras_proveedores')
      .insert([
        {
          proveedor_id,
          numero_factura,
          descripcion,
          forma_pago: formaFinal,
          descuento_general: Math.max(0, Number(descuento_general || 0)),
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
        p_metodo_pago: formaFinal,
        p_referencia: referencia || '',
        p_fecha_pago: fecha_compra,
        p_notas: pago_inicial >= monto_total ? 'Pago completo al registrar compra' : 'Abono inicial',
      });
      if (errPago) return { ok: false, error: errPago.message };
    }

    await cargarOperaciones();
    return { ok: true };
  };

  const eliminarCompraProveedor = async (compraId) => {
    await supabase.from('compras_proveedores').delete().eq('id', compraId);
    await cargarOperaciones();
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
    await cargarOperaciones();
    return { ok: true };
  };

  // ===========================================================================
  // BANCOS Y CONCILIACIÓN BANCARIA
  // ===========================================================================
  const crearCuentaBancaria = async (datos) => {
    const { error } = await supabase.from('cuentas_bancarias').insert([datos]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const desactivarCuentaBancaria = async (id) => {
    await supabase.from('cuentas_bancarias').update({ activa: false }).eq('id', id);
    await cargarOperaciones();
  };

  const registrarMovimientoBancario = async (datos) => {
    const { error } = await supabase.from('movimientos_bancarios').insert([
      {
        ...datos,
        registrado_por: perfil?.id || null,
      },
    ]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const toggleConciliadoMovimiento = async (id, conciliado) => {
    await supabase.from('movimientos_bancarios').update({ conciliado }).eq('id', id);
    await cargarOperaciones();
  };

  const conciliarLoteMovimientos = async (ids, conciliado = true) => {
    const { error } = await supabase
      .from('movimientos_bancarios')
      .update({ conciliado })
      .in('id', ids);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const eliminarMovimientoBancario = async (id) => {
    await supabase.from('movimientos_bancarios').delete().eq('id', id);
    await cargarOperaciones();
  };

  // ===========================================================================
  // CONFIGURACIÓN, INVENTARIO, USUARIOS Y ROLES PERSONALIZADOS
  // ===========================================================================
  const guardarConfig = async (campos) => {
    const { error } = await supabase
      .from('configuracion_empresa')
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq('id', 1);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const actualizarMetodo = async (id, campos) => {
    const { error } = await supabase.from('metodos_pago').update(campos).eq('id', id);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const crearMetodo = async ({ nombre, descuento_pct }) => {
    const { error } = await supabase
      .from('metodos_pago')
      .insert([{ nombre, descuento_pct, orden: metodosPago.length + 1 }]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const eliminarMetodo = async (id) => {
    await supabase.from('metodos_pago').delete().eq('id', id);
    await cargarOperaciones();
  };

  const crearMarca = async (nombre) => {
    const { error } = await supabase.from('marcas').insert([{ nombre }]);
    if (error) return { ok: false, error: error.message };
    await cargarProductos();
    return { ok: true };
  };

  const eliminarMarca = async (id) => {
    await supabase.from('marcas').delete().eq('id', id);
    await cargarProductos();
  };

  const crearCategoria = async (nombre) => {
    const { error } = await supabase.from('categorias').insert([{ nombre }]);
    if (error) return { ok: false, error: error.message };
    await cargarProductos();
    return { ok: true };
  };

  const eliminarCategoria = async (id) => {
    await supabase.from('categorias').delete().eq('id', id);
    await cargarProductos();
  };

  const crearUnidad = async (nombre) => {
    const { error } = await supabase.from('unidades_medida').insert([{ nombre }]);
    if (error) return { ok: false, error: error.message };
    await cargarProductos();
    return { ok: true };
  };

  const eliminarUnidad = async (id) => {
    await supabase.from('unidades_medida').delete().eq('id', id);
    await cargarProductos();
  };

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
    especificaciones_extra = [],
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
    await asegurarListasProducto({ marca, categoria, unidad_medida });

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
          especificaciones_extra,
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
    await cargarProductos();
    return { ok: true };
  };

  const importarProductosMasivo = async (lote, onProgreso) => {
    pausarRealtimeRef.current = true;
    limpiarTimersRealtime();

    const normClave = (s) => String(s || '').toUpperCase().replace(/\s+/g, '').trim();
    const normNombre = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s/_.-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const subirFotoConReintento = async (archivo) => {
      for (let intento = 0; intento < 2; intento++) {
        const sub = await subirFotoProducto(archivo);
        if (sub.ok && sub.url) return sub.url;
        if (intento === 0) await new Promise((r) => setTimeout(r, 400));
      }
      return '';
    };

    try {
      const marcasUnicas = [...new Set(lote.map((i) => i.marca?.trim()).filter(Boolean))];
      const catsUnicas = [...new Set(lote.map((i) => i.categoria?.trim()).filter(Boolean))];
      const undsUnicas = [...new Set(lote.map((i) => i.unidad_medida?.trim()).filter(Boolean))];

      if (marcasUnicas.length > 0) {
        await supabase
          .from('marcas')
          .upsert(
            marcasUnicas.map((nombre) => ({ nombre })),
            { onConflict: 'nombre' }
          );
      }
      if (catsUnicas.length > 0) {
        await supabase
          .from('categorias')
          .upsert(
            catsUnicas.map((nombre) => ({ nombre })),
            { onConflict: 'nombre' }
          );
      }
      if (undsUnicas.length > 0) {
        await supabase
          .from('unidades_medida')
          .upsert(
            undsUnicas.map((nombre) => ({ nombre })),
            { onConflict: 'nombre' }
          );
      }

      const porId = new globalThis.Map();
      const porCodigo = new globalThis.Map();
      const porRef = new globalThis.Map();
      const porNombre = new globalThis.Map();

      (productos || []).forEach((p) => {
        porId.set(p.id, p);
        const cod = normClave(p.codigo_interno);
        const ref = normClave(p.referencia);
        const nom = normNombre(p.nombre);
        if (cod && !porCodigo.has(cod)) porCodigo.set(cod, p);
        if (ref && ref.length >= 4 && !porRef.has(ref)) porRef.set(ref, p);
        if (nom && nom.length >= 5 && !porNombre.has(nom)) porNombre.set(nom, p);
      });

      const filasInsertar = [];
      const actualizacionesPendientes = [];
      let fotosSubidas = 0;
      let procesadosPrep = 0;
      const CONCURRENCIA_FOTOS = 6;

      for (let i = 0; i < lote.length; i += CONCURRENCIA_FOTOS) {
        const grupo = lote.slice(i, i + CONCURRENCIA_FOTOS);
        const resultadosGrupo = await Promise.all(
          grupo.map(async (it) => {
            const permitirActualizar = it._actualizarExistente !== false;
            const permitirReemplazarStock = it._reemplazarStock !== false;
            const permitirActualizarPrecio = it._actualizarPrecio !== false;
            const permitirActualizarFoto = it._actualizarFoto !== false;

            let existente = null;
            if (permitirActualizar) {
              const cod = normClave(it.codigo_interno);
              const ref = normClave(it.referencia);
              const nom = normNombre(it.nombre);

              if (it._productoExistenteId && porId.has(it._productoExistenteId)) {
                existente = porId.get(it._productoExistenteId);
              } else if (cod && !/^PDF-P\d+/i.test(cod) && porCodigo.has(cod)) {
                existente = porCodigo.get(cod);
              } else if (ref && ref.length >= 4 && porRef.has(ref)) {
                existente = porRef.get(ref);
              } else if (cod && cod.length >= 4 && porRef.has(cod)) {
                existente = porRef.get(cod);
              } else if (ref && ref.length >= 4 && porCodigo.has(ref)) {
                existente = porCodigo.get(ref);
              } else if (nom && nom.length >= 5 && porNombre.has(nom)) {
                existente = porNombre.get(nom);
              }
            }

            let fotoUrl = it.foto_url || '';
            let subioFoto = false;
            if (it.fotoFile && (!existente || permitirActualizarFoto)) {
              const url = await subirFotoConReintento(it.fotoFile);
              if (url) {
                fotoUrl = url;
                subioFoto = true;
              }
            }

            return {
              it,
              existente,
              fotoUrl,
              subioFoto,
              permitirReemplazarStock,
              permitirActualizarPrecio,
              permitirActualizarFoto,
            };
          })
        );

        for (const r of resultadosGrupo) {
          if (r.subioFoto) fotosSubidas += 1;
          procesadosPrep += 1;

          const { it, existente, fotoUrl } = r;
          if (existente) {
            const updates = { updated_at: new Date().toISOString() };
            let reemplazoStock = false;

            const traeNuevoStock =
              Boolean(it.stockDetectado) ||
              Boolean(it.stockModificado) ||
              Number(it.stock || 0) > 0;

            if (r.permitirReemplazarStock && traeNuevoStock) {
              updates.stock = Math.max(0, parseInt(it.stock || 0, 10) || 0);
              reemplazoStock = true;
            }
            if (r.permitirActualizarPrecio && Number(it.precio || 0) > 0) {
              updates.precio = Number(it.precio);
            }
            if (r.permitirActualizarFoto && fotoUrl) {
              updates.foto_url = fotoUrl;
            }
            if (!existente.codigo_interno && it.codigo_interno && !/^PDF-P\d+/i.test(it.codigo_interno)) {
              updates.codigo_interno = it.codigo_interno.trim().toUpperCase();
            }
            if (!existente.referencia && it.referencia) {
              updates.referencia = it.referencia.trim().toUpperCase();
            }
            if (!existente.marca && it.marca) {
              updates.marca = it.marca.trim();
            }
            if (!existente.vehiculos_compatibles && it.vehiculos_compatibles) {
              updates.vehiculos_compatibles = it.vehiculos_compatibles.trim();
            }
            if (!existente.ubicacion && it.ubicacion) {
              updates.ubicacion = it.ubicacion.trim();
            }

            actualizacionesPendientes.push({ id: existente.id, updates, reemplazoStock });
          } else {
            filasInsertar.push({
              codigo_interno: (it.codigo_interno || '').trim().toUpperCase(),
              referencia: (it.referencia || '').trim().toUpperCase(),
              nombre: it.nombre.trim(),
              marca: (it.marca || '').trim(),
              categoria: (it.categoria || 'Accesorios').trim(),
              unidad_medida: (it.unidad_medida || 'Unidad').trim(),
              ubicacion: (it.ubicacion || '').trim(),
              vehiculos_compatibles: (it.vehiculos_compatibles || '').trim(),
              descripcion: (it.descripcion || '').trim(),
              especificaciones_extra: [],
              foto_url: fotoUrl,
              precio: Math.max(0, Number(it.precio || 0)),
              stock: Math.max(0, parseInt(it.stock || 0, 10) || 0),
              stock_minimo: Math.max(0, parseInt(it.stock_minimo || 5, 10) || 5),
            });
          }
        }

        if (onProgreso) {
          onProgreso(
            procesadosPrep,
            lote.length,
            `Preparando productos y subiendo fotos (${procesadosPrep}/${lote.length} · ${fotosSubidas} fotos)...`
          );
        }
      }

      let actualizados = 0;
      let stockReemplazados = 0;
      const CONCURRENCIA_UPDATES = 10;

      for (let i = 0; i < actualizacionesPendientes.length; i += CONCURRENCIA_UPDATES) {
        const grupoUpd = actualizacionesPendientes.slice(i, i + CONCURRENCIA_UPDATES);
        if (onProgreso) {
          onProgreso(
            lote.length,
            lote.length,
            `Actualizando inventario existente (${Math.min(i + grupoUpd.length, actualizacionesPendientes.length)}/${actualizacionesPendientes.length})...`
          );
        }
        const resGrupo = await Promise.all(
          grupoUpd.map(async (u) => {
            const { error } = await supabase.from('productos').update(u.updates).eq('id', u.id);
            return { ok: !error, error, reemplazoStock: u.reemplazoStock };
          })
        );
        for (const r of resGrupo) {
          if (!r.ok) return { ok: false, error: r.error.message };
          actualizados += 1;
          if (r.reemplazoStock) stockReemplazados += 1;
        }
      }

      let insertados = 0;
      let omitidos = 0;
      const TAMANO_INSERT = 100;

      for (let i = 0; i < filasInsertar.length; i += TAMANO_INSERT) {
        const chunk = filasInsertar.slice(i, i + TAMANO_INSERT);
        if (onProgreso) {
          onProgreso(
            lote.length,
            lote.length,
            `Guardando productos nuevos (${Math.min(i + chunk.length, filasInsertar.length)}/${filasInsertar.length})...`
          );
        }
        const { error } = await supabase.from('productos').insert(chunk);
        if (!error) {
          insertados += chunk.length;
        } else {
          for (let j = 0; j < chunk.length; j += 10) {
            const sub = chunk.slice(j, j + 10);
            const { error: errSub } = await supabase.from('productos').insert(sub);
            if (!errSub) {
              insertados += sub.length;
            } else {
              for (const fila of sub) {
                const { error: errUno } = await supabase.from('productos').insert([fila]);
                if (!errUno) insertados += 1;
                else omitidos += 1;
              }
            }
          }
        }
      }

      if (onProgreso) {
        onProgreso(lote.length, lote.length, 'Sincronizando inventario completo...');
      }
      await cargarProductos();

      const partes = [];
      if (insertados > 0) partes.push(`${insertados} nuevo(s)`);
      if (actualizados > 0) {
        partes.push(
          `${actualizados} actualizado(s) (${stockReemplazados} con stock reemplazado)`
        );
      }
      if (fotosSubidas > 0) partes.push(`${fotosSubidas} foto(s) subidas`);
      if (omitidos > 0) partes.push(`${omitidos} omitido(s)`);

      return {
        ok: true,
        mensaje: `Inventario sincronizado: ${partes.join(' · ') || 'sin cambios'}.`,
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'Error inesperado en la importación' };
    } finally {
      pausarRealtimeRef.current = false;
    }
  };

  const actualizarProducto = async (id, campos, archivoFoto) => {
    let fotoUrl = campos.foto_url || '';
    if (archivoFoto) {
      const subida = await subirFotoProducto(archivoFoto);
      if (!subida.ok) return subida;
      fotoUrl = subida.url;
    }
    await asegurarListasProducto({
      marca: campos.marca,
      categoria: campos.categoria,
      unidad_medida: campos.unidad_medida,
    });

    const { error } = await supabase
      .from('productos')
      .update({ ...campos, foto_url: fotoUrl, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { ok: false, error: error.message };
    await cargarProductos();
    return { ok: true };
  };

  const desactivarProducto = async (id) => {
    await supabase.from('productos').update({ activo: false }).eq('id', id);
    await cargarProductos();
  };

  const registrarEntrada = async (productoId, cantidad, motivo) => {
    const { error } = await supabase.rpc('registrar_entrada_stock', {
      p_producto_id: productoId,
      p_cantidad: cantidad,
      p_motivo: motivo,
    });
    if (error) return { ok: false, error: error.message };
    await Promise.all([cargarProductos(), cargarOperaciones()]);
    return { ok: true };
  };

  const eliminarMovimiento = async (movimientoId) => {
    const { error } = await supabase.rpc('eliminar_movimiento', {
      p_movimiento_id: movimientoId,
    });
    if (error) return { ok: false, error: error.message };
    await Promise.all([cargarProductos(), cargarOperaciones()]);
    return { ok: true };
  };

  const crearUsuario = async ({ codigo_interno, usuario, nombre, password, rol }) => {
    const rolBaseRpc = rol === 'admin' || rol === 'vendedor' ? rol : 'vendedor';
    const { error } = await supabase.rpc('crear_usuario_sistema', {
      p_usuario: usuario,
      p_nombre: nombre,
      p_password: password,
      p_rol: rolBaseRpc,
      p_codigo_interno: codigo_interno || '',
    });
    if (error) return { ok: false, error: error.message };

    if (rol !== rolBaseRpc) {
      const { error: errRol } = await supabase.rpc('asignar_rol_usuario', {
        p_usuario: usuario,
        p_rol: rol,
      });
      if (errRol) return { ok: false, error: errRol.message };
    }

    await cargarOperaciones();
    return { ok: true };
  };

  const cambiarRolUsuario = async (userId, nuevoRol) => {
    const { error } = await supabase.rpc('cambiar_rol_usuario', {
      p_user_id: userId,
      p_rol: nuevoRol,
    });
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const crearRol = async ({ slug, nombre, descripcion, permisos: permsRol }) => {
    const { error } = await supabase.from('roles_sistema').insert([
      {
        slug,
        nombre,
        descripcion,
        permisos: permsRol,
        es_sistema: false,
      },
    ]);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const actualizarRol = async (id, { nombre, descripcion, permisos: permsRol }) => {
    const { error } = await supabase
      .from('roles_sistema')
      .update({
        nombre,
        descripcion,
        permisos: permsRol,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const eliminarRol = async (id) => {
    const { error } = await supabase.from('roles_sistema').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
    return { ok: true };
  };

  const actualizarCodigoVendedor = async (userId, codigo) => {
    const { error } = await supabase
      .from('perfiles')
      .update({ codigo_interno: codigo })
      .eq('id', userId);
    if (error) return { ok: false, error: error.message };
    await cargarOperaciones();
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
    await cargarOperaciones();
    return { ok: true };
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    setVista('');
  };

  if (cargandoAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-white">
        <div className="w-12 h-12 rounded-2xl bg-amber-500 flex items-center justify-center animate-pulse">
          <Zap className="w-6 h-6 text-slate-950 fill-slate-950" />
        </div>
        <p className="text-sm font-semibold text-slate-300">Cargando sistema...</p>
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

  const navBtn = (id) =>
    `w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
      vista === id
        ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-600/25'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  const tieneAlgunModuloAdmin =
    puede('clientes') ||
    puede('cobranzas') ||
    puede('comisiones') ||
    puede('bancos') ||
    puede('rutas') ||
    puede('proveedores') ||
    puede('usuarios') ||
    puede('configuracion');

  const contenidoSidebar = (
    <>
      <div className="p-5 flex items-center justify-between border-b border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl shadow-md shadow-amber-500/20 shrink-0">
            <Zap className="w-5 h-5 text-slate-950 fill-slate-950" />
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-sm leading-tight truncate text-white">
              {config?.nombre_empresa || 'INVERSIONES EL EXITO GRANDE, C.A.'}
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
              <Wifi className="w-3 h-3" /> En vivo
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMenuMovilAbierto(false)}
          className="md:hidden p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-3.5 border-b border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{perfil.nombre}</p>
            <p className="text-[11px] text-slate-400 font-mono truncate">
              @{perfil.usuario} {perfil.codigo_interno ? `· ${perfil.codigo_interno}` : ''}
            </p>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 uppercase font-extrabold shrink-0">
            {nombreRolActual}
          </span>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {puede('dashboard') && (
          <button onClick={() => irAVista('dashboard')} className={navBtn('dashboard')}>
            <span className="flex items-center gap-3">
              <LayoutDashboard className="w-4 h-4" /> Panel y Reportes
            </span>
          </button>
        )}

        {!esAdmin && puede('mis_ventas') && (
          <button onClick={() => irAVista('mis-ventas')} className={navBtn('mis-ventas')}>
            <span className="flex items-center gap-3">
              <BarChart3 className="w-4 h-4" /> Vendido y Cobrado
            </span>
          </button>
        )}

        {puede('pos') && (
          <button onClick={() => irAVista('pos')} className={navBtn('pos')}>
            <span className="flex items-center gap-3">
              <ShoppingCart className="w-4 h-4" /> Ventas / Presupuestos
            </span>
          </button>
        )}

        {puede('pedidos') && (
          <button onClick={() => irAVista('pedidos')} className={navBtn('pedidos')}>
            <span className="flex items-center gap-3">
              <ClipboardList className="w-4 h-4" /> Cola y Documentos
            </span>
            {pedidosEnColaCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-extrabold bg-amber-500 text-slate-950 rounded-full">
                {pedidosEnColaCount}
              </span>
            )}
          </button>
        )}

        {puede('inventario') && (
          <button onClick={() => irAVista('inventario')} className={navBtn('inventario')}>
            <span className="flex items-center gap-3">
              <Package className="w-4 h-4" />
              {esAdmin ? 'Inventario y Catálogo' : 'Catálogo e Inventario'}
            </span>
            <span className="text-[11px] opacity-70">{productos.length}</span>
          </button>
        )}

        {tieneAlgunModuloAdmin && (
          <div className="pt-3 pb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Gestión y Finanzas
          </div>
        )}

        {puede('clientes') && (
          <button onClick={() => irAVista('clientes')} className={navBtn('clientes')}>
            <span className="flex items-center gap-3">
              <Building2 className="w-4 h-4" /> Clientes
            </span>
            <span className="text-[11px] opacity-70">{clientes.length}</span>
          </button>
        )}

        {puede('cobranzas') && (
          <button onClick={() => irAVista('cobranzas')} className={navBtn('cobranzas')}>
            <span className="flex items-center gap-3">
              <Wallet className="w-4 h-4" /> Cuentas por Cobrar
            </span>
            {cuentasVencidasCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-extrabold bg-red-500 text-white rounded-full">
                {cuentasVencidasCount}
              </span>
            )}
          </button>
        )}

        {puede('comisiones') && (
          <button onClick={() => irAVista('comisiones')} className={navBtn('comisiones')}>
            <span className="flex items-center gap-3">
              <Percent className="w-4 h-4" /> Comisiones
            </span>
          </button>
        )}

        {puede('bancos') && (
          <button onClick={() => irAVista('bancos')} className={navBtn('bancos')}>
            <span className="flex items-center gap-3">
              <Landmark className="w-4 h-4" /> Bancos y Conciliación
            </span>
          </button>
        )}

        {puede('rutas') && (
          <button onClick={() => irAVista('rutas')} className={navBtn('rutas')}>
            <span className="flex items-center gap-3">
              <MapIcon className="w-4 h-4" /> Rutas y Guías
            </span>
          </button>
        )}

        {puede('proveedores') && (
          <button onClick={() => irAVista('proveedores')} className={navBtn('proveedores')}>
            <span className="flex items-center gap-3">
              <Truck className="w-4 h-4" /> Compras y Proveedores
            </span>
          </button>
        )}

        {puede('usuarios') && (
          <button onClick={() => irAVista('usuarios')} className={navBtn('usuarios')}>
            <span className="flex items-center gap-3">
              <Users className="w-4 h-4" /> Perfiles y Roles
            </span>
          </button>
        )}

        {puede('configuracion') && (
          <button onClick={() => irAVista('configuracion')} className={navBtn('configuracion')}>
            <span className="flex items-center gap-3">
              <Settings className="w-4 h-4" /> Tasas y Empresa
            </span>
          </button>
        )}
      </nav>

      <div className="p-3.5 border-t border-slate-800/80 space-y-2">
        <button
          onClick={toggleTema}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800/80 hover:bg-slate-700 rounded-xl transition cursor-pointer"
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
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-600/20 rounded-xl transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex transition-colors">
      <aside className="hidden md:flex w-64 bg-slate-900 border-r border-slate-800 text-slate-100 flex-col shrink-0 sticky top-0 h-screen">
        {contenidoSidebar}
      </aside>

      {menuMovilAbierto && (
        <div
          onClick={() => setMenuMovilAbierto(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs md:hidden flex"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] bg-slate-900 text-slate-100 flex flex-col h-full shadow-2xl"
          >
            {contenidoSidebar}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setMenuMovilAbierto(true)}
              className="md:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setBuscadorAbierto(true)}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 text-xs font-medium border border-slate-200 dark:border-slate-700 transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-indigo-500" />
              <span className="hidden sm:inline">
                {puede('clientes')
                  ? 'Buscar repuesto, cliente o factura...'
                  : 'Buscar repuesto o pedido...'}
              </span>
              <span className="sm:hidden">Buscar...</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded">
                Ctrl+K
              </kbd>
            </button>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-900">
                BCV: Bs {Number(config?.tasa_bcv || 1).toFixed(2)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-900">
                Binance: Bs {Number(config?.tasa_binance || 1).toFixed(2)}
                {Number(config?.descuento_binance_pct || 0) > 0 &&
                  ` (-${Number(config.descuento_binance_pct)}%)`}
              </span>
              <button
                type="button"
                onClick={cargarDatos}
                title="Sincronizar tasas y datos"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {puede('pos') && (
              <button
                onClick={() => irAVista('pos')}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer transition"
              >
                + Venta
              </button>
            )}
            {puede('pedidos') && (
              <button
                onClick={() => irAVista('pedidos')}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer transition"
              >
                Cola ({pedidosEnColaCount})
              </button>
            )}
            {puede('clientes') && (
              <button
                onClick={() => irAVista('clientes')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
              >
                + Cliente
              </button>
            )}
            {puede('cobranzas') && (
              <button
                onClick={() => irAVista('cobranzas')}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer transition"
              >
                Cobranzas
              </button>
            )}
            {puede('comisiones') && (
              <button
                onClick={() => irAVista('comisiones')}
                className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-800 dark:text-indigo-300 text-xs font-bold cursor-pointer transition"
              >
                Comisiones
              </button>
            )}
            {puede('bancos') && (
              <button
                onClick={() => irAVista('bancos')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
              >
                Bancos
              </button>
            )}
            {puede('inventario') && (
              <button
                onClick={() => irAVista('inventario')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
              >
                Catálogo
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 overflow-y-auto">
          {vista === 'dashboard' && puede('dashboard') && (
            <Dashboard
              ventas={ventas}
              productos={productos}
              usuarios={usuarios}
              comprasProveedores={comprasProveedores}
              config={config}
              onEliminarVenta={eliminarVenta}
              onIrACola={() => irAVista('pedidos')}
              onIrACobranzas={() => irAVista('cobranzas')}
              onIrAInventario={() => irAVista('inventario')}
              onIrAPos={() => irAVista('pos')}
              tema={tema}
            />
          )}

          {vista === 'mis-ventas' && !esAdmin && puede('mis_ventas') && (
            <ResumenVendedor
              ventas={ventas}
              perfil={perfil}
              config={config}
              tema={tema}
            />
          )}

          {vista === 'pos' && puede('pos') && (
            <PuntoVenta
              esAdmin={esAdmin}
              productos={productos}
              clientes={clientes}
              ventas={ventas}
              estadoCreditoClientes={estadoCreditoClientes}
              metodosPago={metodosPago}
              config={config}
              usuarioActual={perfil}
              onCrearPedidoOPresupuesto={crearPedidoOPresupuesto}
              onIrAPedidos={() => irAVista('pedidos')}
            />
          )}

          {vista === 'pedidos' && puede('pedidos') && (
            <PedidosPresupuestos
              esAdmin={esAdmin}
              ventas={ventas}
              config={config}
              onAprobarPedido={aprobarPedido}
              onRechazarPedido={rechazarPedido}
              onEnviarPresupuestoACola={enviarPresupuestoACola}
              onEliminarVenta={eliminarVenta}
              onNuevoDocumento={() => irAVista('pos')}
            />
          )}

          {vista === 'inventario' && puede('inventario') && (
            <Inventario
              esAdmin={esAdmin}
              productos={productos}
              movimientos={movimientos}
              marcas={marcas}
              categorias={categorias}
              unidades={unidades}
              config={config}
              onCrearProducto={crearProducto}
              onImportarProductosMasivo={importarProductosMasivo}
              onActualizarProducto={actualizarProducto}
              onDesactivarProducto={desactivarProducto}
              onRegistrarEntrada={registrarEntrada}
              onEliminarMovimiento={eliminarMovimiento}
              onCrearMarca={crearMarca}
              onEliminarMarca={eliminarMarca}
              onCrearCategoria={crearCategoria}
              onEliminarCategoria={eliminarCategoria}
              onCrearUnidad={crearUnidad}
              onEliminarUnidad={eliminarUnidad}
            />
          )}

          {vista === 'clientes' && puede('clientes') && (
            <Clientes
              esAdmin={esAdmin || puede('clientes')}
              clientes={clientes}
              ventas={ventas}
              onCrearCliente={crearCliente}
              onActualizarCliente={actualizarCliente}
              onEliminarCliente={eliminarCliente}
              onImportarClientesMasivo={importarClientesMasivo}
              onIrACobranzas={() => irAVista('cobranzas')}
            />
          )}

          {vista === 'cobranzas' && puede('cobranzas') && (
            <CuentasPorCobrar
              esAdmin={esAdmin || puede('cobranzas')}
              ventas={ventas}
              pagosClientes={pagosClientes}
              clientes={clientes}
              metodosPago={metodosPago}
              onRegistrarAbono={registrarAbonoCliente}
            />
          )}

          {vista === 'comisiones' && puede('comisiones') && (
            <Comisiones
              esAdmin={esAdmin}
              ventas={ventas}
              pagosClientes={pagosClientes}
              usuarios={usuarios}
              metodosPago={metodosPago}
              config={config}
              onGuardarConfig={guardarConfig}
            />
          )}

          {vista === 'bancos' && puede('bancos') && (
            <Bancos
              cuentas={cuentasBancarias}
              movimientos={movimientosBancarios}
              ventas={ventas}
              comprasProveedores={comprasProveedores}
              config={config}
              onCrearCuenta={crearCuentaBancaria}
              onDesactivarCuenta={desactivarCuentaBancaria}
              onRegistrarMovimiento={registrarMovimientoBancario}
              onToggleConciliado={toggleConciliadoMovimiento}
              onConciliarLote={conciliarLoteMovimientos}
              onEliminarMovimiento={eliminarMovimientoBancario}
            />
          )}

          {vista === 'rutas' && puede('rutas') && (
            <Rutas
              rutas={rutas}
              guiasDespacho={guiasDespacho}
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
              onCrearGuia={crearGuiaDespacho}
              onActualizarEstadoGuia={actualizarEstadoGuia}
              onEliminarGuia={eliminarGuiaDespacho}
            />
          )}

          {vista === 'proveedores' && puede('proveedores') && (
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

          {vista === 'usuarios' && puede('usuarios') && (
            <Usuarios
              usuarios={usuarios}
              roles={rolesSistema}
              perfilActual={perfil}
              onCrearUsuario={crearUsuario}
              onCambiarClave={cambiarClaveUsuario}
              onToggleActivo={toggleUsuarioActivo}
              onActualizarCodigoVendedor={actualizarCodigoVendedor}
              onCambiarRolUsuario={cambiarRolUsuario}
              onCrearRol={crearRol}
              onActualizarRol={actualizarRol}
              onEliminarRol={eliminarRol}
            />
          )}

          {vista === 'configuracion' && puede('configuracion') && (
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

      <BuscadorGlobal
        abierto={buscadorAbierto}
        onCerrar={() => setBuscadorAbierto(false)}
        esAdmin={esAdmin}
        permisos={permisos}
        productos={productos}
        clientes={clientes}
        ventas={ventas}
        onNavegar={irAVista}
      />
    </div>
  );
}