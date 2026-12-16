import { mkdirSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { expectSinViolacionesGraves } from './accesibilidad';
import { expect, test, TOKEN_FALSO } from './base';

/**
 * F-24 go-live:
 * 1. Auditoria de accesibilidad AA (axe-core) en todas las vistas del sistema (claro y oscuro + reduced-motion).
 * 2. Prueba de carga simulando un domingo en el kiosko de cocina (25 comandas en cola + rafaga de Listo + avisos).
 * 3. Flujo operativo completo del dia simulado (apertura -> pedidos mesa/para llevar -> cocina/avisos -> entrega -> cobros -> cierre).
 */
const CARPETA = '../docs/capturas/F-24';
const HORA_SERVIDOR = 'Tue, 10 Dec 2026 17:30:00 GMT';

const PRODUCTOS_MOCK = [
  {
    id: 1,
    nombre: 'Ceviche clásico',
    categoria: 'PLATO',
    precio: 25,
    disponible: true,
    activo: true,
    requiereCocina: true,
    presentaciones: [],
    acompanamientos: [{ id: 10, nombre: 'Cancha' }],
  },
  {
    id: 2,
    nombre: 'Chicha morada',
    categoria: 'BEBIDA',
    precio: 0,
    disponible: true,
    activo: true,
    requiereCocina: false,
    presentaciones: [{ id: 20, nombre: 'Jarra 1 L', precio: 18 }],
    acompanamientos: [],
  },
];

const INSUMOS_MOCK = [
  { id: 1, nombre: 'Ceviche', activo: true, orden: 1 },
  { id: 2, nombre: 'Jugo de ceviche', activo: true, orden: 2 },
  { id: 3, nombre: 'Cancha', activo: true, orden: 3 },
];

async function conSesion(
  page: Page,
  rol: 'ADMIN' | 'MOZO' | 'COCINA',
  tema: 'claro' | 'oscuro' = 'claro',
): Promise<void> {
  await page.addInitScript(
    ([token, r, t]) => {
      sessionStorage.setItem('cl.splash-visto', '1');
      localStorage.setItem(
        'cl.sesion',
        JSON.stringify({
          token,
          usuarioId: 1,
          nombre: r === 'ADMIN' ? 'Lourdes' : r === 'MOZO' ? 'Diego' : 'Julio',
          rol: r,
          expiraEn: '2099-01-01T00:00:00Z',
        }),
      );
      localStorage.setItem('cl.tema', t);
    },
    [TOKEN_FALSO, rol, tema] as const,
  );
}

async function capturar(page: Page, info: TestInfo, nombre: string): Promise<void> {
  if (!process.env['CAPTURAS']) {
    return;
  }
  mkdirSync(CARPETA, { recursive: true });
  await page.screenshot({ path: `${CARPETA}/${nombre}.png`, fullPage: true });
  void info;
}

function comandasDomingo(cantidad: number): object[] {
  const baseMs = Date.parse('2026-12-10T17:30:00Z');
  return Array.from({ length: cantidad }, (_, i) => {
    const esLlevar = i % 5 === 0;
    const atrasoMin = (i % 4) * 8 + 2;
    return {
      pedidoId: 500 + i,
      cuentaId: 900 + i,
      mesa: esLlevar ? null : (i % 14) + 1,
      cliente: esLlevar ? `Cliente ${i + 1}` : null,
      llegoEn: new Date(baseMs - atrasoMin * 60_000).toISOString(),
      items: [
        {
          detalleId: 1000 + i * 2,
          descripcion: i % 2 === 0 ? 'Ceviche clásico' : 'Arroz con mariscos',
          cantidad: (i % 3) + 1,
          nota: i % 6 === 0 ? 'Sin ají' : null,
          sin: i % 7 === 0 ? ['Camote'] : [],
        },
      ],
    };
  });
}

test.describe('F-24 auditoria AA en todas las vistas y carga de domingo en el kiosko', () => {
  test.skip(
    ({ viewport }) => viewport?.width !== 1024,
    'Un solo proyecto corre la auditoria completa y la prueba de carga para evitar duplicar trabajo',
  );

  test.describe('auditoria axe-core AA en todas las vistas (claro/oscuro) con prefers-reduced-motion', () => {
    const rutasPorTema: {
      ruta: string;
      rol: 'ADMIN' | 'MOZO' | 'COCINA' | null;
      temas: ('claro' | 'oscuro')[];
      ancho: number;
      alto: number;
      listo: string;
    }[] = [
      { ruta: '/login', rol: null, temas: ['claro', 'oscuro'], ancho: 390, alto: 844, listo: 'Bienvenido' },
      { ruta: '/mozo', rol: 'MOZO', temas: ['claro', 'oscuro'], ancho: 390, alto: 844, listo: 'Mesas' },
      { ruta: '/mozo/mesa/1', rol: 'MOZO', temas: ['claro', 'oscuro'], ancho: 390, alto: 844, listo: 'Mesa 1' },
      { ruta: '/mozo/para-llevar', rol: 'MOZO', temas: ['claro', 'oscuro'], ancho: 390, alto: 844, listo: 'Para llevar' },
      { ruta: '/mozo/listos', rol: 'MOZO', temas: ['claro', 'oscuro'], ancho: 390, alto: 844, listo: 'Pedidos listos' },
      { ruta: '/mozo/cuenta/40', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 390, alto: 844, listo: 'Mesa 1' },
      { ruta: '/caja', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 1024, alto: 768, listo: 'Caja' },
      { ruta: '/admin/reportes', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 1024, alto: 768, listo: 'Reportes' },
      { ruta: '/admin/usuarios', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 1024, alto: 768, listo: 'Usuarios' },
      { ruta: '/admin/carta', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 1024, alto: 768, listo: 'Carta' },
      { ruta: '/admin/insumos', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 1024, alto: 768, listo: 'Insumos' },
      { ruta: '/admin/gastos', rol: 'ADMIN', temas: ['claro', 'oscuro'], ancho: 1024, alto: 768, listo: 'Gastos' },
      { ruta: '/cocina', rol: 'COCINA', temas: ['oscuro'], ancho: 1440, alto: 900, listo: 'Cola de cocina' },
      { ruta: '/cocina/porciones', rol: 'COCINA', temas: ['oscuro'], ancho: 1440, alto: 900, listo: 'Porciones del día' },
    ];

    for (const caso of rutasPorTema) {
      for (const tema of caso.temas) {
        test(`${caso.ruta} (${tema}, ${caso.ancho}x${caso.alto}): sin desborde y axe AA`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: caso.ancho, height: caso.alto });
          await page.emulateMedia({ reducedMotion: 'reduce' });

          await page.route('**/api/v1/productos?*', (r) =>
            r.fulfill({
              json: {
                contenido: PRODUCTOS_MOCK,
                pagina: 0,
                tamano: 100,
                totalElementos: PRODUCTOS_MOCK.length,
                totalPaginas: 1,
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route(/\/api\/v1\/insumos(?:\?|$)/, (r) =>
            r.fulfill({
              json: {
                contenido: INSUMOS_MOCK,
                pagina: 0,
                tamano: 100,
                totalElementos: INSUMOS_MOCK.length,
                totalPaginas: 1,
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/cuentas?*', (r) =>
            r.fulfill({
              json: {
                contenido: [
                  {
                    id: 40,
                    tipo: 'MESA',
                    mesa: 1,
                    estado: 'ABIERTA',
                    total: 25,
                    abiertaEn: '2026-12-10T17:00:00Z',
                    pedidosListos: [{ id: 90, listoEn: '2026-12-10T17:20:00Z' }],
                  },
                ],
                pagina: 0,
                tamano: 100,
                totalElementos: 1,
                totalPaginas: 1,
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/cuentas/40', (r) =>
            r.fulfill({
              json: {
                id: 40,
                tipo: 'MESA',
                mesa: 1,
                estado: 'ABIERTA',
                total: 25,
                abiertaEn: '2026-12-10T17:00:00Z',
                pedidos: [
                  {
                    id: 90,
                    estado: 'LISTO',
                    creadoEn: '2026-12-10T17:00:00Z',
                    items: [
                      {
                        id: 100,
                        descripcion: 'Ceviche clásico',
                        cantidad: 1,
                        importe: 25,
                        sinAcompanamientos: [],
                      },
                    ],
                  },
                ],
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/cocina/cola?*', (r) =>
            r.fulfill({
              json: {
                contenido: comandasDomingo(3),
                pagina: 0,
                tamano: 100,
                totalElementos: 3,
                totalPaginas: 1,
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/usuarios?*', (r) =>
            r.fulfill({
              json: {
                contenido: [
                  { id: 1, nombre: 'Lourdes', username: 'lourdes', rol: 'ADMIN', activo: true },
                  { id: 2, nombre: 'Diego', username: 'diego', rol: 'MOZO', activo: true },
                ],
                pagina: 0,
                tamano: 100,
                totalElementos: 2,
                totalPaginas: 1,
              },
            }),
          );
          await page.route('**/api/v1/mesas', (r) =>
            r.fulfill({
              json: Array.from({ length: 14 }, (_, i) => ({
                numero: i + 1,
                estado: i === 0 ? 'OCUPADA' : 'LIBRE',
                cuentaId: i === 0 ? 40 : undefined,
                total: i === 0 ? 25 : undefined,
                abiertaEn: i === 0 ? '2026-12-10T17:00:00Z' : undefined,
                pedidosListos: 0,
              })),
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/avisos?*', (r) =>
            r.fulfill({
              json: {
                contenido: [
                  {
                    id: 50,
                    insumoId: 1,
                    insumoNombre: 'Ceviche',
                    prioridad: 'URGENTE',
                    estado: 'PENDIENTE',
                    creadoEn: '2026-12-10T17:25:00Z',
                  },
                ],
                pagina: 0,
                tamano: 100,
                totalElementos: 1,
                totalPaginas: 1,
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/cajas/actual', (r) =>
            r.fulfill({
              json: {
                id: 8,
                fecha: '2026-12-10',
                montoInicial: 50,
                estado: 'ABIERTA',
                ventasPorMetodo: { EFECTIVO: 25, YAPE: 0 },
                totalVentas: 25,
                efectivoEsperado: 75,
                abiertaPor: 1,
                abiertaEn: '2026-12-10T12:00:00Z',
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );
          await page.route('**/api/v1/cocina/porciones?*', (r) =>
            r.fulfill({
              json: {
                fecha: '2026-12-10',
                totalVendidas: 12,
                totalPreparadas: 9,
                totalPendientes: 3,
                platos: {
                  contenido: [
                    {
                      productoId: 1,
                      nombre: 'Ceviche clásico',
                      vendidas: 12,
                      preparadas: 9,
                      pendientes: 3,
                      disponible: true,
                    },
                  ],
                  pagina: 0,
                  tamano: 100,
                  totalElementos: 1,
                  totalPaginas: 1,
                },
              },
              headers: { Date: HORA_SERVIDOR },
            }),
          );

          if (caso.rol) {
            await conSesion(page, caso.rol, tema);
          } else {
            await page.addInitScript((t) => {
              sessionStorage.setItem('cl.splash-visto', '1');
              localStorage.setItem('cl.tema', t);
            }, tema);
          }

          await page.goto(caso.ruta);
          await expect(page.getByRole('heading', { level: 1, name: caso.listo })).toBeVisible();
          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(desborde, `${caso.ruta} (${tema}) sin desborde`).toBeLessThanOrEqual(0);
          await expectSinViolacionesGraves(page);
        });
      }
    }
  });

  test('prueba de carga: domingo con 25 comandas en kiosko /cocina, avisos URGENTE y rafaga de Listo', async ({
    page,
  }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await conSesion(page, 'COCINA', 'oscuro');

    const erroresPagina: string[] = [];
    page.on('pageerror', (e) => erroresPagina.push(e.message));

    let cola = comandasDomingo(25);
    await page.route('**/api/v1/cocina/cola?*', (r) =>
      r.fulfill({
        json: {
          contenido: cola,
          pagina: 0,
          tamano: 100,
          totalElementos: cola.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/insumos', (r) =>
      r.fulfill({
        json: {
          contenido: INSUMOS_MOCK,
          pagina: 0,
          tamano: 100,
          totalElementos: INSUMOS_MOCK.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/avisos?*', (r) =>
      r.fulfill({
        json: {
          contenido: [
            {
              id: 70,
              insumoId: 1,
              insumoNombre: 'Ceviche',
              prioridad: 'URGENTE',
              estado: 'PENDIENTE',
              creadoEn: '2026-12-10T17:28:00Z',
            },
          ],
          pagina: 0,
          tamano: 100,
          totalElementos: 1,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/pedidos/*/estado', async (r) => {
      const id = Number(new URL(r.request().url()).pathname.split('/').at(-2));
      cola = (cola as { pedidoId: number }[]).filter((c) => c.pedidoId !== id);
      await r.fulfill({
        json: {
          id,
          estado: 'LISTO',
          listoEn: '2026-12-10T17:30:00Z',
          deshacerHasta: '2026-12-10T17:30:10Z',
        },
      });
    });

    await page.goto('/cocina');

    const tarjetas = page.locator('[data-testid="cola-cocina"] article');
    await expect(tarjetas).toHaveCount(25);
    await expect(page.getByTestId('cuadricula-avisos')).toContainText('URGENTE');
    await expectSinViolacionesGraves(page);
    await capturar(page, info, 'go-live-domingo-kiosko-1920-oscuro');

    const inicioRafaga = Date.now();
    for (let i = 0; i < 10; i++) {
      await tarjetas.first().getByRole('button', { name: /^Listo / }).click();
    }
    await expect(tarjetas).toHaveCount(15);
    const duracionMs = Date.now() - inicioRafaga;
    expect(duracionMs, '10 despachos seguidos en < 8 s bajo carga').toBeLessThan(8_000);
    expect(erroresPagina).toEqual([]);
  });

  test('flujo operativo simulado del dia: apertura -> pedidos -> cocina/avisos -> entrega -> cobros -> cierre', async ({
    page,
  }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1024, height: 768 });
    await conSesion(page, 'ADMIN', 'claro');

    let estadoCaja: 'SIN_CAJA' | 'ABIERTA' | 'CERRADA' = 'SIN_CAJA';
    let efectivoVentas = 0;
    let yapeVentas = 0;
    let mesas = Array.from({ length: 14 }, (_, i) => ({
      numero: i + 1,
      estado: 'LIBRE',
      pedidosListos: 0,
    }));
    let cuentas: {
      id: number;
      tipo: 'MESA' | 'PARA_LLEVAR';
      mesa?: number;
      cliente?: string;
      estado: string;
      total: number;
      abiertaEn: string;
      pedidosListos: { id: number; listoEn: string }[];
    }[] = [];
    let colaCocina: object[] = [];
    let avisos: object[] = [];

    await page.route('**/api/v1/cajas/actual', (r) => {
      if (estadoCaja !== 'ABIERTA') {
        return r.fulfill({
          status: 404,
          json: { code: 'CAJA_NO_ABIERTA' },
          headers: { Date: HORA_SERVIDOR },
        });
      }
      return r.fulfill({
        json: {
          id: 8,
          fecha: '2026-12-10',
          montoInicial: 50,
          estado: 'ABIERTA',
          ventasPorMetodo: { EFECTIVO: efectivoVentas, YAPE: yapeVentas },
          totalVentas: efectivoVentas + yapeVentas,
          efectivoEsperado: 50 + efectivoVentas,
          abiertaPor: 1,
          abiertaEn: '2026-12-10T12:00:00Z',
        },
        headers: { Date: HORA_SERVIDOR },
      });
    });
    await page.route('**/api/v1/cajas/apertura', (r) => {
      estadoCaja = 'ABIERTA';
      return r.fulfill({
        status: 201,
        json: { id: 8, fecha: '2026-12-10', montoInicial: 50, estado: 'ABIERTA' },
      });
    });
    await page.route('**/api/v1/cajas/8/cierre', (r) => {
      estadoCaja = 'CERRADA';
      return r.fulfill({
        json: {
          id: 8,
          fecha: '2026-12-10',
          estado: 'CERRADA',
          montoInicial: 50,
          ventasPorMetodo: { EFECTIVO: efectivoVentas, YAPE: yapeVentas },
          totalVentas: efectivoVentas + yapeVentas,
          efectivoEsperado: 50 + efectivoVentas,
          efectivoContado: 50 + efectivoVentas,
          diferencia: 0,
          observacion: null,
          abiertaPor: 1,
          cerradaPor: 1,
          cerradaEn: '2026-12-10T22:00:00Z',
        },
      });
    });
    await page.route('**/api/v1/mesas', (r) =>
      r.fulfill({ json: mesas, headers: { Date: HORA_SERVIDOR } }),
    );
    await page.route('**/api/v1/productos?*', (r) =>
      r.fulfill({
        json: {
          contenido: PRODUCTOS_MOCK,
          pagina: 0,
          tamano: 100,
          totalElementos: PRODUCTOS_MOCK.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/pedidos/mesa', (r) => {
      mesas = mesas.map((m) =>
        m.numero === 4 ? { ...m, estado: 'OCUPADA', pedidosListos: 0 } : m,
      );
      cuentas = [
        ...cuentas,
        {
          id: 40,
          tipo: 'MESA',
          mesa: 4,
          estado: 'ABIERTA',
          total: 25,
          abiertaEn: '2026-12-10T17:10:00Z',
          pedidosListos: [],
        },
      ];
      colaCocina = [
        {
          pedidoId: 90,
          cuentaId: 40,
          mesa: 4,
          cliente: null,
          llegoEn: '2026-12-10T17:10:00Z',
          items: [
            { detalleId: 100, descripcion: 'Ceviche clásico', cantidad: 1, nota: null, sin: [] },
          ],
        },
      ];
      return r.fulfill({ status: 201, json: { cuentaId: 40, totalCuenta: 25, pedido: { id: 90 } } });
    });
    await page.route('**/api/v1/pedidos/para-llevar', (r) => {
      cuentas = [
        ...cuentas,
        {
          id: 41,
          tipo: 'PARA_LLEVAR',
          cliente: 'Rosa',
          estado: 'ABIERTA',
          total: 25,
          abiertaEn: '2026-12-10T17:12:00Z',
          pedidosListos: [],
        },
      ];
      return r.fulfill({ status: 201, json: { cuentaId: 41, totalCuenta: 25, pedido: { id: 91 } } });
    });
    await page.route('**/api/v1/cuentas?*', (r) =>
      r.fulfill({
        json: {
          contenido: cuentas,
          pagina: 0,
          tamano: 100,
          totalElementos: cuentas.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/cuentas/*', (r) => {
      const id = Number(new URL(r.request().url()).pathname.split('/').pop());
      const base = cuentas.find((c) => c.id === id) ?? cuentas[0]!;
      return r.fulfill({
        json: {
          ...base,
          pedidos: [
            {
              id: id === 40 ? 90 : 91,
              estado: 'LISTO',
              creadoEn: '2026-12-10T17:10:00Z',
              items: [
                {
                  id: 100,
                  descripcion: 'Ceviche clásico',
                  cantidad: 1,
                  importe: 25,
                  sinAcompanamientos: [],
                },
              ],
            },
          ],
        },
        headers: { Date: HORA_SERVIDOR },
      });
    });
    await page.route('**/api/v1/insumos', (r) =>
      r.fulfill({
        json: {
          contenido: INSUMOS_MOCK,
          pagina: 0,
          tamano: 100,
          totalElementos: INSUMOS_MOCK.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/avisos?*', (r) =>
      r.fulfill({
        json: {
          contenido: avisos,
          pagina: 0,
          tamano: 100,
          totalElementos: avisos.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/avisos', (r) => {
      avisos = [
        {
          id: 1,
          insumoId: 1,
          insumoNombre: 'Ceviche',
          prioridad: 'NORMAL',
          estado: 'PENDIENTE',
          creadoEn: '2026-12-10T17:15:00Z',
        },
      ];
      return r.fulfill({ status: 201, json: avisos[0]! });
    });
    await page.route('**/api/v1/cocina/cola?*', (r) =>
      r.fulfill({
        json: {
          contenido: colaCocina,
          pagina: 0,
          tamano: 100,
          totalElementos: colaCocina.length,
          totalPaginas: 1,
        },
        headers: { Date: HORA_SERVIDOR },
      }),
    );
    await page.route('**/api/v1/pedidos/*/estado', (r) => {
      const body = r.request().postDataJSON() as { accion: string };
      if (body.accion === 'MARCAR_LISTO') {
        colaCocina = [];
        cuentas = cuentas.map((c) =>
          c.id === 40
            ? { ...c, pedidosListos: [{ id: 90, listoEn: '2026-12-10T17:20:00Z' }] }
            : c,
        );
        return r.fulfill({
          json: {
            id: 90,
            estado: 'LISTO',
            listoEn: '2026-12-10T17:20:00Z',
            deshacerHasta: '2026-12-10T17:20:10Z',
          },
        });
      }
      cuentas = cuentas.map((c) => (c.id === 40 ? { ...c, pedidosListos: [] } : c));
      return r.fulfill({ json: { id: 90, estado: 'ENTREGADO' } });
    });
    await page.route('**/api/v1/cuentas/*/pagos', (r) => {
      const id = Number(new URL(r.request().url()).pathname.split('/').at(-2));
      const body = r.request().postDataJSON() as { metodo: 'EFECTIVO' | 'YAPE'; recibido?: number };
      cuentas = cuentas.filter((c) => c.id !== id);
      if (body.metodo === 'EFECTIVO') {
        efectivoVentas += 25;
        return r.fulfill({
          status: 201,
          json: {
            pagoId: 1,
            cuentaId: 40,
            mesa: 4,
            metodo: 'EFECTIVO',
            total: 25,
            recibido: body.recibido ?? 25,
            vuelto: (body.recibido ?? 25) - 25,
          },
        });
      }
      yapeVentas += 25;
      return r.fulfill({
        status: 201,
        json: {
          pagoId: 2,
          cuentaId: 41,
          cliente: 'Rosa',
          metodo: 'YAPE',
          total: 25,
          nroOperacion: '887766',
        },
      });
    });

    // 1. Apertura de caja con S/ 50.00
    await page.goto('/caja');
    await expect(page.getByTestId('apertura-caja')).toBeVisible();
    const teclado = page.getByRole('group', { name: 'Teclado numérico' });
    await teclado.getByRole('button', { name: '5', exact: true }).click();
    await teclado.getByRole('button', { name: '0', exact: true }).click();
    await page.getByRole('button', { name: 'Abrir caja' }).click();
    await expect(page.getByTestId('estado-caja-abierta')).toBeVisible();

    // 2. Pedido mesa 4 y pedido para llevar
    await page.goto('/mozo/mesa/4');
    await page.getByRole('button', { name: /Ceviche clásico/ }).click();
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await page.goto('/mozo/para-llevar');
    await page.getByLabel('Nombre del cliente').fill('Rosa');
    await page.getByRole('button', { name: /Ceviche clásico/ }).click();
    await page.getByRole('button', { name: 'Registrar pedido' }).click();

    // 3. Cocina: aviso de insumo y marcar LISTO Mesa 4
    await page.goto('/cocina');
    await expect(page.getByTestId('cola-cocina')).toContainText('Mesa 4');
    await page.getByRole('button', { name: /Listo · Mesa 4/ }).click();
    await expect(page.getByTestId('cola-cocina')).toHaveCount(0);

    // 4. Mozo entrega Mesa 4
    await page.goto('/mozo/listos');
    await page.getByRole('button', { name: /Entregado · Mesa 4/ }).click();

    // 5. Caja cobra EFECTIVO (vuelto S/ 5.00), cobra YAPE, y cierra caja cuadrado
    await page.goto('/caja');
    await page.getByRole('button', { name: 'Cobrar · Mesa 4' }).click();
    const tecCobro = page.getByRole('group', { name: 'Teclado numérico' });
    await tecCobro.getByRole('button', { name: '3', exact: true }).click();
    await tecCobro.getByRole('button', { name: '0', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(page.getByTestId('vuelto-cobro')).toContainText('5.00');
    await page.getByRole('button', { name: 'Listo', exact: true }).click();

    await page.getByRole('button', { name: 'Cobrar · Para llevar · Rosa' }).click();
    await page.getByRole('button', { name: 'Yape' }).click();
    await page.getByRole('button', { name: 'Confirmar cobro' }).click();
    await page.getByRole('button', { name: 'Listo', exact: true }).click();

    await page.getByRole('button', { name: 'Cerrar caja' }).click();
    await page.getByRole('button', { name: 'Esperado' }).click();
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();
    await expect(page.getByTestId('confirmacion-cierre')).toContainText('Cuadra exacto');
    await page.getByRole('button', { name: 'Listo', exact: true }).click();
    await expect(page.getByTestId('resumen-caja-cerrada')).toContainText('Cerrada');
    await capturar(page, info, 'go-live-dia-caja-1024-claro');
  });
});
