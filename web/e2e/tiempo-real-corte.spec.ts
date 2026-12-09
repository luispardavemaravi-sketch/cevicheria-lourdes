import { expect, test } from './base';
import {
  abrirMesa,
  abrirPanel,
  admin,
  anularCuenta,
  anuncio,
  arrancarApi,
  crearMozo,
  crearPlato,
  detenerApi,
  esperarApi,
  hayStack,
  indicador,
  login,
  mesaLibre,
} from './tiempo-real-apoyo';

/**
 * F-06: se corta la API (docker stop) con un mozo en turno. Corre en su propio proyecto de Playwright, despues de
 * todos los demas (dependencies en playwright.config.ts): con la API detenida cualquier otra prueba fallaria.
 */
test.describe('F-06 tiempo real: corte y recuperacion', () => {
  test.skip(!hayStack, 'Requiere el stack (E2E_BASE_URL) y E2E_ADMIN_USERNAME / E2E_ADMIN_PIN');

  test.afterAll(async ({ request }) => {
    // Pase lo que pase, el stack queda arriba.
    arrancarApi();
    await esperarApi(request);
  });

  test('sin API muestra "Reconectando", y al volver reconecta y sigue recibiendo eventos', async ({
    browser,
    request,
  }) => {
    // Escenario largo por naturaleza: detener la API, esperar el backoff (tope 30 s) y que Spring arranque.
    test.setTimeout(240_000);
    const sesionAdmin = await login(request, admin.username, admin.pin);
    const sesionMozo = await crearMozo(request, sesionAdmin.token);
    const plato = await crearPlato(request, sesionAdmin.token);
    const { contexto, pagina } = await abrirPanel(browser, sesionMozo, '/mozo');

    detenerApi();
    await expect(indicador(pagina)).toHaveAttribute('data-estado', 'reconectando', {
      timeout: 30_000,
    });
    await expect(indicador(pagina)).toHaveAttribute('title', 'Reconectando…');
    // La sesion sigue: no hay vuelta al login.
    await expect(pagina).toHaveURL('/mozo');

    arrancarApi();
    await esperarApi(request);
    await expect(indicador(pagina)).toHaveAttribute('data-estado', 'conectado', {
      timeout: 60_000,
    });
    await expect(pagina).toHaveURL('/mozo');

    // Suscrito de nuevo: el siguiente evento llega sin recargar.
    const mesa = await mesaLibre(request, sesionAdmin.token);
    const cuenta = await abrirMesa(request, sesionAdmin.token, mesa, plato);
    await expect(anuncio(pagina)).toHaveText(`Mesa ${mesa}: ocupada`);
    await anularCuenta(request, sesionAdmin.token, cuenta);

    await contexto.close();
  });
});
