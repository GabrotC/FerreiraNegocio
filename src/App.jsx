import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  Store,
  History,
  LogOut,
  Wifi,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import PuntoVenta from './components/PuntoVenta';
import Inventario from './components/Inventario';
import Usuarios from './components/Usuarios';

export default function App() {
  const [sesion, setSesion] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [errorPerfil, setErrorPerfil] = useState('');
  const [cargandoAuth, setCargandoAuth] = useState(true);
  const [vista, setVista] = useState('');

  const [productos, setProductos] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);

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
      if (!actual) return data.rol === 'admin' ? 'dashboard' : 'pos';
      if (data.rol === 'admin') return actual === 'mis-ventas' ? 'dashboard' : actual;
      return actual === 'dashboard' || actual === 'usuarios' ? 'pos' : actual;
    });
  }, [sesion]);

  useEffect(() => {
    cargarPerfil();
  }, [cargarPerfil]);

  const cargarDatos = useCallback(async () => {
    if (!perfil) return;

    const { data: prods } = await supabase
      .from('productos')
      .select('*')
      .eq('activo', true)
      .order('nombre', { ascending: true });
    if (prods) setProductos(prods);

    const { data: vts } = await supabase
      .from('ventas')
      .select(`
        id,
        vendedor_id,
        total,
        fecha,
        perfiles ( nombre, usuario, email ),
        detalle_ventas (
          id,
          cantidad,
          precio_unitario,
          subtotal,
          productos ( nombre )
        )
      `)
      .order('fecha', { ascending: false });
    if (vts) setVentas(vts);

    if (perfil.rol === 'admin') {
      const { data: movs } = await supabase
        .from('movimientos_inventario')
        .select(`
          id,
          tipo,
          cantidad,
          motivo,
          fecha,
          productos ( nombre ),
          perfiles ( nombre )
        `)
        .order('fecha', { ascending: false })
        .limit(40);
      if (movs) setMovimientos(movs);

      const { data: users } = await supabase
        .from('perfiles')
        .select('*')
        .order('rol', { ascending: true })
        .order('nombre', { ascending: true });
      if (users) setUsuarios(users);
    }
  }, [perfil]);

  useEffect(() => {
    if (!perfil) return;
    cargarDatos();

    const canal = supabase
      .channel('ferreira-realtime-total')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'detalle_ventas' }, cargarDatos)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'movimientos_inventario' },
        cargarDatos
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'perfiles' }, () => {
        cargarPerfil();
        cargarDatos();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [perfil, cargarDatos, cargarPerfil]);

  const registrarVenta = async (carrito) => {
    const items = carrito.map((i) => ({
      producto_id: i.producto.id,
      cantidad: i.cantidad,
    }));
    const { data, error } = await supabase.rpc('registrar_venta', { p_items: items });
    if (error) return { ok: false, error: error.message };
    await cargarDatos();
    return { ok: true, ventaId: data };
  };

  const crearProducto = async ({
    nombre,
    categoria,
    descripcion,
    precio,
    stockInicial,
    stock_minimo,
  }) => {
    const { data, error } = await supabase
      .from('productos')
      .insert([{ nombre, categoria, descripcion, precio, stock: 0, stock_minimo }])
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

  const actualizarProducto = async (id, campos) => {
    const { error } = await supabase
      .from('productos')
      .update({ ...campos, updated_at: new Date().toISOString() })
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

  const crearUsuario = async ({ usuario, nombre, password, rol }) => {
    const { error } = await supabase.rpc('crear_usuario_sistema', {
      p_usuario: usuario,
      p_nombre: nombre,
      p_password: password,
      p_rol: rol,
    });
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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white text-sm">
        Cargando sistema...
      </div>
    );
  }

  if (!sesion) return <Login />;

  if (!perfil) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 text-center">
          {errorPerfil ? (
            <>
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
              <p className="text-sm text-red-700">{errorPerfil}</p>
            </>
          ) : (
            <p className="text-sm text-slate-600">Cargando perfil de usuario...</p>
          )}
          <div className="flex justify-center gap-2">
            <button
              onClick={cargarPerfil}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar
            </button>
            <button
              onClick={cerrarSesion}
              className="px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 cursor-pointer"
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
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-slate-900 text-slate-100 flex flex-col shrink-0">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800">
          <div className="p-2 bg-indigo-600 rounded-lg">
            <Store className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">Ferreira Negocio</h1>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <Wifi className="w-3 h-3" /> En vivo
            </span>
          </div>
        </div>

        <div className="p-4 border-b border-slate-800 bg-slate-950/40">
          <p className="text-sm font-semibold text-white truncate">{perfil.nombre}</p>
          <p className="text-xs text-slate-400 font-mono truncate">@{perfil.usuario}</p>
          <span className="inline-block mt-1.5 text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 uppercase font-semibold">
            {perfil.rol}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {esAdmin && (
            <button
              onClick={() => setVista('dashboard')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                vista === 'dashboard'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              Panel y Gráficas
            </button>
          )}

          <button
            onClick={() => setVista('pos')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              vista === 'pos'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            Punto de Venta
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
            {esAdmin ? 'Inventario y Entradas' : 'Consultar Inventario'}
          </button>

          {esAdmin ? (
            <button
              onClick={() => setVista('usuarios')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                vista === 'usuarios'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4" />
              Usuarios y Claves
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
              <History className="w-4 h-4" />
              Mis Ventas
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <button
            onClick={cerrarSesion}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-rose-300 hover:text-white hover:bg-rose-600/20 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8 overflow-y-auto">
        {vista === 'dashboard' && esAdmin && (
          <Dashboard ventas={ventas} productos={productos} usuarios={usuarios} />
        )}

        {vista === 'pos' && (
          <PuntoVenta
            productos={productos}
            usuarioActual={perfil}
            onRegistrarVenta={registrarVenta}
          />
        )}

        {vista === 'inventario' && (
          <Inventario
            esAdmin={esAdmin}
            productos={productos}
            movimientos={movimientos}
            onCrearProducto={crearProducto}
            onActualizarProducto={actualizarProducto}
            onDesactivarProducto={desactivarProducto}
            onRegistrarEntrada={registrarEntrada}
          />
        )}

        {vista === 'usuarios' && esAdmin && (
          <Usuarios
            usuarios={usuarios}
            perfilActual={perfil}
            onCrearUsuario={crearUsuario}
            onCambiarClave={cambiarClaveUsuario}
            onToggleActivo={toggleUsuarioActivo}
          />
        )}

        {vista === 'mis-ventas' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-800">Mis Ventas Realizadas</h2>
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
                  <tr>
                    <th className="px-5 py-3">Fecha</th>
                    <th className="px-5 py-3">Productos</th>
                    <th className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ventas.length === 0 ? (
                    <tr>
                      <td colSpan="3" className="px-5 py-6 text-center text-slate-400">
                        Aún no has registrado ventas.
                      </td>
                    </tr>
                  ) : (
                    ventas.map((v) => (
                      <tr key={v.id}>
                        <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                          {new Date(v.fecha).toLocaleString('es-VE')}
                        </td>
                        <td className="px-5 py-3">
                          {(v.detalle_ventas || []).map((i) => (
                            <span
                              key={i.id}
                              className="inline-block mr-1.5 mb-1 bg-slate-100 px-2 py-0.5 rounded text-xs"
                            >
                              {i.productos?.nombre || 'Producto'} x{i.cantidad}
                            </span>
                          ))}
                        </td>
                        <td className="px-5 py-3 text-right font-bold text-emerald-700">
                          ${Number(v.total).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}