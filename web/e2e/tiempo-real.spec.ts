import { expect, test } from './base';
import {
  abrirMesa,
  abrirPanel,
  admin,
  anularCuenta,
  anotarAnuncios,
  anuncio,
  crearMozo,
  crearPlato,
  hayStack,
  indicador,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-06 tiempo real contra el stack (E2E_BASE_URL + ADMIN del .env). Un solo proyecto: las mesas son compartidas y
 * dos proyectos a la vez abririan la misma mesa libre.
 */
test.describe('F-06 tiempo real', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');
  test.skip(({ viewport }) => viewport?.width !== 1024, 'Un solo proyecto: mesas compartidas');

  test('en el login no hay socket; al entrar a un panel conecta solo, sin "Iniciar turno"', async ({
    page,
  }) => {
    const sockets: string[] = [];
    page.on('websocket', (ws) => sockets.push(ws.url()));
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Bienvenido' })).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(sockets).toEqual([]);

    const sesion = await login(page.request, admin.username, admin.pin);
    await page.evaluate(
      (valor) => localStorage.setItem('cl.sesion', valor),
      JSON.stringify(sesion),
    );
    await page.goto('/caja');
    await expect(indicador(page)).toHaveAttribute('data-estado', 'conectado');
    await expect(page.getByText('Tu turno a�n no empieza')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Iniciar turno' })).toHaveCount(0);
    expect(sockets).toHaveLength(1);
    // El JWT viaja en el frame CONNECT, nunca en la URL.
    expect(sockets[0]).toMatch(/^ws:\/\/[^?]+\/ws$/);

    // Tras un F5 el audio vuelve a bloquearse: la cabecera lo ofrece y el primer toque lo desbloquea.
    await page.reload();
    await expect(indicador(page)).toHaveAttribute('data-estado', 'conectado');
    const activar = page.getByRole('button', { name: 'Activar sonido' });
    if (await activar.isVisible()) {
      await page.locator('main').click({ position: { x: 5, y: 5 } });
      await expect(activar).toHaveCount(0);
    }
  });
  test('lo que ADMIN hace por REST le llega al mozo en vivo, sin recargar', async ({
    browser,
    request,
  }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const plato = await crearPlato(request, sesionAdmin.token);

    const caja = await abrirPanel(browser, sesionAdmin, '/caja');
    const mozo = await abrirPanel(browser, sesionMozo, '/mozo');
    let recargas = 0;
    mozo.pagina.on('load', () => recargas++);
    const anunciosCaja = await anotarAnuncios(caja.pagina);

    const mesa = await mesaLibre(request, sesionAdmin.token);
    const cuenta = await abrirMesa(request, sesionAdmin.token, mesa, plato);
    await expect(anuncio(mozo.pagina)).toHaveText(`Mesa ${mesa}: ocupada`);
    // ADMIN hereda MOZO (RN-16): tambien lo ve. Ademas recibe la comanda (/topic/cocina), en cualquier orden.
    await expect.poll(anunciosCaja).toContain(`Mesa ${mesa}: ocupada`);

    await anularCuenta(request, sesionAdmin.token, cuenta);
    await expect(anuncio(mozo.pagina)).toHaveText(`Mesa ${mesa}: libre`);
    expect(recargas).toBe(0);

    await caja.contexto.close();
    await mozo.contexto.close();
  });

  test('Salir cierra el socket y no vuelve a abrir otro', async ({ browser, request }) => {
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const { contexto, pagina, socket } = await abrirPanel(browser, sesionAdmin, '/caja');
    const otros: string[] = [];
    pagina.on('websocket', (ws) => otros.push(ws.url()));
    const cerrado = socket.waitForEvent('close');

    await pagina.getByRole('button', { name: 'Salir' }).click();

    await cerrado;
    await expect(pagina).toHaveURL('/login');
    await pagina.waitForTimeout(2_000); // mas que el primer reintento (1 s): no hay reconexion
    expect(otros).toEqual([]);
    await contexto.close();
  });
});
