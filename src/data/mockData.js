export const USUARIOS_DEMO = [
  { id: 'u-admin', nombre: 'Gabriel (Admin)', email: 'admin@ferreira.com', rol: 'admin' },
  { id: 'u-vend1', nombre: 'Carlos Pérez', email: 'carlos@ferreira.com', rol: 'vendedor' },
  { id: 'u-vend2', nombre: 'María Gómez', email: 'maria@ferreira.com', rol: 'vendedor' },
];

export const PRODUCTOS_INICIALES = [
  { id: 1, nombre: 'Taladro Percutor 650W', categoria: 'Herramientas', precio: 55.00, stock: 12, stockMinimo: 4 },
  { id: 2, nombre: 'Juego de Llaves Combinadas', categoria: 'Herramientas', precio: 24.50, stock: 3, stockMinimo: 5 },
  { id: 3, nombre: 'Pintura Caucho Blanco 1Gal', categoria: 'Pinturas', precio: 18.00, stock: 0, stockMinimo: 5 },
  { id: 4, nombre: 'Cemento Gris 42.5kg', categoria: 'Construcción', precio: 9.50, stock: 40, stockMinimo: 10 },
  { id: 5, nombre: 'Bombillo LED 12W', categoria: 'Electricidad', precio: 2.50, stock: 4, stockMinimo: 10 },
  { id: 6, nombre: 'Cinta Métrica 5m', categoria: 'Medición', precio: 6.00, stock: 18, stockMinimo: 5 },
];

export const VENTAS_INICIALES = [
  {
    id: 1001,
    vendedorId: 'u-vend1',
    vendedorNombre: 'Carlos Pérez',
    fecha: '2026-12-04T10:15:00',
    total: 110.00,
    items: [{ productoId: 1, nombre: 'Taladro Percutor 650W', cantidad: 2, precioUnitario: 55.00, subtotal: 110.00 }],
  },
  {
    id: 1002,
    vendedorId: 'u-vend2',
    vendedorNombre: 'María Gómez',
    fecha: '2026-12-05T14:30:00',
    total: 67.00,
    items: [
      { productoId: 2, nombre: 'Juego de Llaves Combinadas', cantidad: 2, precioUnitario: 24.50, subtotal: 49.00 },
      { productoId: 6, nombre: 'Cinta Métrica 5m', cantidad: 3, precioUnitario: 6.00, subtotal: 18.00 },
    ],
  },
  {
    id: 1003,
    vendedorId: 'u-vend1',
    vendedorNombre: 'Carlos Pérez',
    fecha: '2026-12-06T09:45:00',
    total: 47.50,
    items: [{ productoId: 4, nombre: 'Cemento Gris 42.5kg', cantidad: 5, precioUnitario: 9.50, subtotal: 47.50 }],
  },
];

export const MOVIMIENTOS_INICIALES = [
  { id: 1, productoNombre: 'Taladro Percutor 650W', tipo: 'entrada', cantidad: 14, motivo: 'Compra a proveedor', usuario: 'Gabriel (Admin)', fecha: '2026-12-03T08:00:00' },
  { id: 2, productoNombre: 'Taladro Percutor 650W', tipo: 'salida', cantidad: 2, motivo: 'Venta #1001', usuario: 'Carlos Pérez', fecha: '2026-12-04T10:15:00' },
  { id: 3, productoNombre: 'Cemento Gris 42.5kg', tipo: 'salida', cantidad: 5, motivo: 'Venta #1003', usuario: 'Carlos Pérez', fecha: '2026-12-06T09:45:00' },
];