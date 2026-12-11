import { httpResource } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { recargaEnCola } from './recarga';

@Component({ template: '' })
class AnfitrionPrueba {
  readonly recurso = httpResource<number[]>(() => '/api/v1/cola');
  readonly recargar = recargaEnCola(this.recurso);
}

describe('recargaEnCola', () => {
  async function flush(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  it('encola una recarga final si llegan eventos mientras ya habia una carga en vuelo', async () => {
    TestBed.configureTestingModule({
      imports: [AnfitrionPrueba],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AnfitrionPrueba);
    const comp = fixture.componentInstance;

    // 1. Carga inicial
    await flush();
    http.expectOne('/api/v1/cola').flush([1]);
    await flush();
    expect(comp.recurso.value()).toEqual([1]);

    // 2. Primer evento dispara recarga (T1); segundo y tercer evento llegan con T1 en vuelo.
    comp.recargar();
    await flush();
    const t1 = http.expectOne('/api/v1/cola');
    comp.recargar();
    comp.recargar();

    // T1 devuelve datos parciales (antes del commit del 3er evento): al terminar dispara T2 automatico.
    t1.flush([1, 2]);
    await flush();
    const t2 = http.expectOne('/api/v1/cola');
    t2.flush([1, 2, 3, 4]);
    await flush();

    expect(comp.recurso.value()).toEqual([1, 2, 3, 4]);
    http.verify();
    void fixture;
  });

  it('no dispara una recarga extra cuando no hubo eventos superpuestos', async () => {
    TestBed.configureTestingModule({
      imports: [AnfitrionPrueba],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AnfitrionPrueba);
    const comp = fixture.componentInstance;

    await flush();
    http.expectOne('/api/v1/cola').flush([1]);
    await flush();

    comp.recargar();
    await flush();
    http.expectOne('/api/v1/cola').flush([1, 2]);
    await flush();

    expect(comp.recurso.value()).toEqual([1, 2]);
    http.verify();
    void fixture;
  });
});
