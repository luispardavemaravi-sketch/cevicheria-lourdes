import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../../testing/sesiones';
import { AuthStore } from '../../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../../core/http/interceptores';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { rutaAnularCuenta, rutaAnularItem } from '../../data-access/cuenta';
import {
  DialogoAnulacion,
  type ObjetivoAnulacion,
  type ResultadoAnulacion,
} from './dialogo-anulacion';

const OBJ_CUENTA: ObjetivoAnulacion = {
  tipo: 'CUENTA',
  cuentaId: 40,
  etiqueta: 'Mesa 6',
  total: 53,
};

const OBJ_ITEM: ObjetivoAnulacion = {
  tipo: 'ITEM',
  pedidoId: 90,
  itemId: 100,
  descripcion: '2× Ceviche mixto',
  importe: 50,
};

@Component({
  imports: [DialogoAnulacion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo-anulacion
      [objetivo]="objetivo()"
      [(abierto)]="abierto"
      (anulado)="resultados.push($event)"
    />
  `,
})
class Anfitrion {
  readonly objetivo = signal<ObjetivoAnulacion | null>(OBJ_CUENTA);
  readonly abierto = signal(false);
  readonly resultados: ResultadoAnulacion[] = [];
}

describe('DialogoAnulacion (F-18)', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let http: HttpTestingController;
  let vista: HTMLElement;

  beforeAll(simularDialogoNativo);

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const boton = (texto: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find(
      (x) =>
        x.textContent?.replace(/\s+/g, ' ').trim() === texto ||
        x.getAttribute('aria-label') === texto,
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Anfitrion],
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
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

  it('anula cuenta abierta con motivo obligatorio (max 200) y emite resultado', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    fixture.componentInstance.abierto.set(true);
    await render();

    expect(vista.querySelector('[data-testid="aviso-anulacion"]')?.textContent).toContain('53.00');
    expect(boton('Confirmar anulación').disabled).toBe(true);

    const textarea = vista.querySelector<HTMLTextAreaElement>('#anulacion-motivo')!;
    expect(textarea.maxLength).toBe(200);
    textarea.value = 'El cliente se retiró';
    textarea.dispatchEvent(new Event('input'));
    await render();

    expect(boton('Confirmar anulación').disabled).toBe(false);
    boton('Confirmar anulación').click();
    await render();

    const req = http.expectOne(rutaAnularCuenta(40));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motivo: 'El cliente se retiró' });

    req.flush({
      cuentaId: 40,
      tipo: 'MESA',
      mesa: 6,
      estado: 'ANULADA',
      total: 53,
      motivo: 'El cliente se retiró',
      anuladaPor: 1,
      anuladaEn: '2026-12-10T18:00:00Z',
      pedidosRetiradosDeCocina: 1,
    });
    await render();

    expect(exito).toHaveBeenCalledWith('Cuenta anulada');
    expect(fixture.componentInstance.abierto()).toBe(false);
    expect(fixture.componentInstance.resultados).toHaveLength(1);
  });

  it('anula item con DELETE y motivo obligatorio (max 120)', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    fixture.componentInstance.objetivo.set(OBJ_ITEM);
    fixture.componentInstance.abierto.set(true);
    await render();

    const textarea = vista.querySelector<HTMLTextAreaElement>('#anulacion-motivo')!;
    expect(textarea.maxLength).toBe(120);
    textarea.value = 'Error al digitar plato';
    textarea.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar anulación').click();
    await render();

    const req = http.expectOne(rutaAnularItem(90, 100));
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ motivo: 'Error al digitar plato' });

    req.flush({
      pedidoId: 90,
      itemId: 100,
      estadoPedido: 'ENTREGADO',
      importeAnulado: 50,
      cuentaId: 40,
      totalCuenta: 3,
      motivo: 'Error al digitar plato',
      anuladoPor: 1,
      anuladoEn: '2026-12-10T18:02:00Z',
      retiradoDeCocina: true,
    });
    await render();

    expect(exito).toHaveBeenCalledWith('Ítem anulado');
    expect(fixture.componentInstance.abierto()).toBe(false);
    expect(fixture.componentInstance.resultados[0]?.tipo).toBe('ITEM');
  });

  it('muestra error del backend dentro del dialogo ante 409 CONFLICTO_CONCURRENTE', async () => {
    fixture.componentInstance.objetivo.set(OBJ_ITEM);
    fixture.componentInstance.abierto.set(true);
    await render();

    const textarea = vista.querySelector<HTMLTextAreaElement>('#anulacion-motivo')!;
    textarea.value = 'Cambiar plato';
    textarea.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar anulación').click();
    await render();

    http
      .expectOne(rutaAnularItem(90, 100))
      .flush({ code: 'CONFLICTO_CONCURRENTE' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(vista.querySelector('[data-testid="error-anulacion"]')?.textContent).toBeTruthy();
    expect(fixture.componentInstance.abierto()).toBe(true);
  });
});
