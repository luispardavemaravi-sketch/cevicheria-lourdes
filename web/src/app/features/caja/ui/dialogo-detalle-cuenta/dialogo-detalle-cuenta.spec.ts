import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import type { CuentaPorCobrar } from '../../data-access/caja';
import { DialogoDetalleCuenta } from './dialogo-detalle-cuenta';

const CUENTA: CuentaPorCobrar = {
  id: 31,
  tipo: 'MESA',
  mesa: 4,
  cliente: null,
  total: 68.5,
  abiertaEn: '2026-12-16T17:10:00Z',
};

@Component({
  imports: [DialogoDetalleCuenta],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo-detalle-cuenta
      [cuenta]="cuenta()"
      [(abierto)]="abierto"
      (cobrar)="aCobrar.push($event)"
    />
  `,
})
class Anfitrion {
  readonly cuenta = signal<CuentaPorCobrar | null>(CUENTA);
  readonly abierto = signal(false);
  readonly aCobrar: CuentaPorCobrar[] = [];
}

describe('DialogoDetalleCuenta', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let http: HttpTestingController;
  let vista: HTMLElement;

  beforeAll(simularDialogoNativo);

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Anfitrion);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('carga GET /cuentas/{id}, muestra pedidos vigentes, colapsa anulados y permite ir a Cobrar', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();

    http.expectOne('/api/v1/cuentas/31').flush({
      id: 31,
      tipo: 'MESA',
      mesa: 4,
      cliente: null,
      estado: 'ABIERTA',
      total: 68.5,
      abiertaEn: '2026-12-16T17:10:00Z',
      pedidos: [
        {
          id: 101,
          estado: 'LISTO',
          creadoEn: '2026-12-16T17:10:00Z',
          items: [
            {
              id: 1,
              descripcion: 'Ceviche mixto especial con chicharrón de pota',
              cantidad: 2,
              importe: 68.5,
              nota: 'sin ají',
              sinAcompanamientos: [{ nombre: 'cebolla' }],
            },
          ],
        },
        {
          id: 102,
          estado: 'ANULADO',
          creadoEn: '2026-12-16T17:12:00Z',
          items: [
            { id: 2, descripcion: 'Chicha morada', cantidad: 1, importe: 10, sinAcompanamientos: [] },
          ],
        },
      ],
    });
    await render();

    const bloque = vista.querySelector('[data-testid="detalle-rapido-cuenta"]')?.textContent ?? '';
    expect(bloque).toContain('Ceviche mixto especial con chicharrón de pota');
    expect(bloque).toContain('Sin cebolla · sin ají');
    expect(bloque).toContain('68.50');
    expect(bloque).toContain('Ver 1 pedido anulado');

    const enlaceMozo = vista.querySelector<HTMLAnchorElement>('a[href="/mozo/cuenta/31"]');
    expect(enlaceMozo).not.toBeNull();

    const btnCobrar = [...vista.querySelectorAll('button')].find(
      (b) => b.textContent?.replace(/\s+/g, ' ').trim() === 'Cobrar',
    );
    btnCobrar?.click();
    await render();
    expect(fixture.componentInstance.abierto()).toBe(false);
    expect(fixture.componentInstance.aCobrar).toEqual([CUENTA]);
  });
});
