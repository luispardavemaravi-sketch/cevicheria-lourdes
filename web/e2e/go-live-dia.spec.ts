import { randomBytes } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './base';
import {
  abrirPanel,
  admin,
  anularCuenta,
  crearMozo,
  crearPlato,
  hayStack,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-24 suite E2E completa contra el stack real (Nginx + API + PostgreSQL 17):
 * apertura de caja -> pedidos mesa y para llevar -> avisos en vivo -> cola cocina -> entrega mozo ->
 * rafaga concurrente simulando un domingo en el kiosko -> cobros EFECTIVO/YAPE -> cierre de caja (RN-11).
 *
 * Corre en el proyecto serial `go-live-dia` (despues de `DISPOSITIVOS` y antes de `tiempo-real-corte`).
 */
function uuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function crearCocinero(request: APIRequestContext, tokenAdmin: string) {
  const username = `e2e.glc.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 6)}`;
  const pin = '4321';
  const r = await request.post('/api/v1/usuarios', {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
    data: { username, nombre: 'E2E GoLive Cocina', rol: 'COCINA', pin },
  });
  expect(r.status(), 'crear cocinero go-live').toBe(201);
  return login(request, username, pin);
}

test.describe('F-24 flujo operativo completo del dia contra el stack real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');

  test('dia completo: apertura -> pedidos mesa/para llevar -> cocina y avisos -> rafaga domingo -> entregas -> cobros -> cierre de caja', async ({
    browser,
    request,
  }) => {
    test.setTimeout(90_000);
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const autorizacion = { Authorization: `Bearer ${sesionAdmin.token}` };
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const sesionCocina = await crearCocinero(request, sesionAdmin.token);
    const platoId = await crearPlato(request, sesionAdmin.token);
    const clienteUi = `GL Rosa ${Date.now().toString(36)}`.slice(0, 26);

    // 1. Limpia cuentas abiertas y ordenes residuales en cola de cocina de pruebas previas.
    const rAbiertas = await request.get('/api/v1/cuentas?estado=ABIERTA&size=100', {
      headers: autorizacion,
    });
    expect(rAbiertas.status()).toBe(200);
    const pagAbiertas = (await rAbiertas.json()) as { contenido: { id: number }[] };
    for (const c of pagAbiertas.contenido) {
      await anularCuenta(request, sesionAdmin.token, c.id);
    }
    const rColaPrevia = await request.get('/api/v1/cocina/cola?size=100', { headers: autorizacion });
    expect(rColaPrevia.status()).toBe(200);
    const colaPrevia = (await rColaPrevia.json()) as { contenido: { pedidoId: number }[] };
    for (const p of colaPrevia.contenido) {
      await request.patch(`/api/v1/pedidos/${p.pedidoId}/estado`, {
        headers: autorizacion,
        data: { accion: 'MARCAR_LISTO' },
      });
      await request.patch(`/api/v1/pedidos/${p.pedidoId}/estado`, {
        headers: autorizacion,
        data: { accion: 'MARCAR_ENTREGADO' },
      });
    }

    // 2. Caja: abre desde UI si aun estaba 404, o verifica estado abierta si ya la abrio otro spec.
    const caja = await abrirPanel(browser, sesionAdmin, '/caja');
    const rCaja = await request.get('/api/v1/cajas/actual', { headers: autorizacion });
    if (rCaja.status() === 404) {
      await expect(caja.pagina.getByTestId('apertura-caja')).toBeVisible();
      const teclado = caja.pagina.getByRole('group', { name: 'Teclado numérico' });
      await teclado.getByRole('button', { name: '5', exact: true }).click();
      await teclado.getByRole('button', { name: '0', exact: true }).click();
      await caja.pagina.getByRole('button', { name: 'Abrir caja' }).click();
    }
    await expect(caja.pagina.getByTestId('estado-caja-abierta')).toBeVisible();

    const mesa = await mesaLibre(request, sesionAdmin.token);
    const mozo = await abrirPanel(browser, sesionMozo, '/mozo');
    const cocina = await abrirPanel(browser, sesionCocina, '/cocina');
    const errores: string[] = [];
    caja.pagina.on('pageerror', (e) => errores.push(`caja: ${e.message}`));
    mozo.pagina.on('pageerror', (e) => errores.push(`mozo: ${e.message}`));
    cocina.pagina.on('pageerror', (e) => errores.push(`cocina: ${e.message}`));

    // 3. Mozo pide mesa desde UI -> entra a cocina y caja en vivo.
    await mozo.pagina.getByRole('button', { name: new RegExp(`^Mesa ${mesa} `) }).click();
    await mozo.pagina.getByRole('button', { name: /E2E Ceviche/ }).first().click();
    await mozo.pagina.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(mozo.pagina).toHaveURL(/\/mozo$/);
    await expect(cocina.pagina.getByTestId('cola-cocina')).toContainText(`Mesa ${mesa}`);
    await expect(caja.pagina.getByTestId('lista-cuentas-cobrar')).toContainText(`Mesa ${mesa}`);

    // 4. Mozo registra para llevar desde UI (no entra a cocina ni dispara WS hasta cobrar: RN-03).
    await mozo.pagina.getByRole('button', { name: 'Para llevar', exact: true }).click();
    await mozo.pagina.getByLabel('Nombre del cliente').fill(clienteUi);
    await mozo.pagina.getByRole('button', { name: /E2E Ceviche/ }).first().click();
    await mozo.pagina.getByRole('button', { name: 'Registrar pedido' }).click();
    await expect(mozo.pagina).toHaveURL(/\/mozo$/);
    await caja.pagina.getByRole('button', { name: 'Actualizar' }).click();
    await expect(caja.pagina.getByTestId('lista-cuentas-cobrar')).toContainText(
      `Para llevar · ${clienteUi}`,
    );

    // 4b. Avisos de insumo en vivo entre Caja y Cocina (/topic/avisos).
    const btnAvisoCaja = caja.pagina
      .getByTestId('cuadricula-avisos')
      .getByRole('button', { name: /^Fideos\b/ });
    const btnAvisoCocina = cocina.pagina
      .getByTestId('cuadricula-avisos')
      .getByRole('button', { name: /^Fideos\b/ });
    await btnAvisoCaja.click();
    await expect(btnAvisoCocina).toContainText('Pedido a cocina');
    await btnAvisoCocina.click();
    await expect(btnAvisoCocina).toContainText('Cocina preparando');
    await expect(btnAvisoCaja).toContainText('Cocina preparando');
    await btnAvisoCocina.click();
    await expect(btnAvisoCocina).toContainText('Listo');
    await expect(btnAvisoCaja).toContainText('Listo');

    // 5. Cocina marca LISTO Mesa -> Mozo entrega desde /mozo/listos (navegacion SPA sin cortar WS).
    const btnListoMesa = cocina.pagina.getByRole('button', {
      name: `Listo · Mesa ${mesa}`,
      exact: true,
    });
    await btnListoMesa.click();
    await expect(btnListoMesa).toHaveCount(0);

    await mozo.pagina.getByRole('button', { name: /Pedidos listos/ }).click();
    await expect(mozo.pagina).toHaveURL(/\/mozo\/listos$/);
    const btnEntregadoMesa = mozo.pagina.getByRole('button', {
      name: `Entregado · Mesa ${mesa}`,
      exact: true,
    });
    await expect(btnEntregadoMesa).toBeVisible();
    await btnEntregadoMesa.click();

    // 6. Caja cobra mesa en EFECTIVO (vuelto calculado por backend) y para llevar por YAPE (entra a cocina RN-03).
    await caja.pagina.getByRole('button', { name: `Cobrar · Mesa ${mesa}` }).click();
    await expect(caja.pagina.getByTestId('detalle-cobro')).toBeVisible();
    const tec = caja.pagina.getByRole('group', { name: 'Teclado numérico' });
    await tec.getByRole('button', { name: '2', exact: true }).click();
    await tec.getByRole('button', { name: '0', exact: true }).click();
    await caja.pagina.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(caja.pagina.getByTestId('efecto-cobro')).toContainText(`Mesa ${mesa} liberada`);
    await caja.pagina.getByRole('button', { name: 'Listo', exact: true }).click();

    await caja.pagina.getByRole('button', { name: `Cobrar · Para llevar · ${clienteUi}` }).click();
    await caja.pagina.getByRole('button', { name: 'Yape' }).click();
    await caja.pagina.getByLabel('Nro. de operación (opcional)').fill('998877');
    await caja.pagina.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(caja.pagina.getByTestId('efecto-cobro')).toContainText('enviado a cocina');
    await caja.pagina.getByRole('button', { name: 'Listo', exact: true }).click();

    await expect(cocina.pagina.getByTestId('cola-cocina')).toContainText(clienteUi);
    await cocina.pagina
      .locator('[data-testid="cola-cocina"] article')
      .filter({ hasText: clienteUi })
      .getByRole('button', { name: `Listo · Para llevar · ${clienteUi}` })
      .click();

    // 7. Rafaga de carga simulando domingo sobre el stack real (8 pedidos para llevar concurrentes -> /cocina en vivo).
    const rafaga = await Promise.all(
      Array.from({ length: 8 }, async (_, idx) => {
        const cli = `Dom-${idx}-${Date.now().toString(36).slice(-4)}`;
        const regRes = await request.post('/api/v1/pedidos/para-llevar', {
          headers: { ...autorizacion, 'Idempotency-Key': uuid() },
          data: { cliente: cli, items: [{ productoId: platoId, cantidad: 1 }] },
        });
        expect(regRes.status()).toBe(201);
        const reg = (await regRes.json()) as { cuentaId: number; pedido: { id: number } };
        const pagRes = await request.post(`/api/v1/cuentas/${reg.cuentaId}/pagos`, {
          headers: { ...autorizacion, 'Idempotency-Key': uuid() },
          data: { metodo: 'YAPE', nroOperacion: `1000${idx}` },
        });
        expect(pagRes.status()).toBe(201);
        return { cli, pedidoId: reg.pedido.id };
      }),
    );

    for (const r of rafaga) {
      await expect(cocina.pagina.getByTestId('cola-cocina')).toContainText(r.cli);
    }

    // Despacha toda la rafaga de cocina y verifica limpieza de cuentas antes del cierre.
    for (const r of rafaga) {
      const btn = cocina.pagina
        .locator('[data-testid="cola-cocina"] article')
        .filter({ hasText: r.cli })
        .getByRole('button', { name: `Listo · Para llevar · ${r.cli}` });
      await btn.click();
      await expect(btn).toHaveCount(0);
    }

    // 8. Cierre y arqueo de caja exacto al final del dia (RN-11).
    await caja.pagina.getByRole('button', { name: 'Actualizar' }).click();
    await expect(caja.pagina.getByTestId('resumen-por-cobrar')).toContainText('0 cuentas abiertas');
    await caja.pagina.getByRole('button', { name: 'Cerrar caja' }).click();
    await caja.pagina.getByRole('button', { name: 'Esperado' }).click();
    await caja.pagina.getByRole('button', { name: 'Confirmar cierre' }).click();
    await expect(caja.pagina.getByTestId('confirmacion-cierre')).toContainText('Cuadra exacto');
    await caja.pagina.getByRole('button', { name: 'Listo', exact: true }).click();
    await expect(caja.pagina.getByTestId('resumen-caja-cerrada')).toContainText('Cerrada');

    expect(errores).toEqual([]);
    await caja.contexto.close();
    await mozo.contexto.close();
    await cocina.contexto.close();
  });
});
