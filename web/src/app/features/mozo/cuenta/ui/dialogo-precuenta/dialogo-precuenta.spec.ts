import { DOCUMENT } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../../testing/dialogo-jsdom';
import { ConfigService } from '../../../../../core/config/config.service';
import { CONFIG_POR_DEFECTO, type ConfigOperacion } from '../../../../../core/config/config-operacion';
import { HoraServidor } from '../../../../../core/tiempo/hora-servidor';
import type { CobroRealizado } from '../../../../caja/data-access/caja';
import type { Cuenta } from '../../data-access/cuenta';
import { DialogoPrecuenta } from './dialogo-precuenta';

const CUENTA_MESA: Cuenta = {
  id: 42,
  tipo: 'MESA',
  mesa: 7,
  cliente: null,
  estado: 'ABIERTA',
  total: 46,
  abiertaEn: '2026-12-15T17:00:00Z',
  pedidos: [
    {
      id: 101,
      estado: 'ENTREGADO',
      creadoEn: '2026-12-15T17:00:00Z',
      items: [
        {
          id: 1,
          descripcion: 'Ceviche clásico',
          cantidad: 2,
          importe: 40,
          nota: 'poco ají',
          sin: ['cebolla'],
        },
        {
          id: 2,
          descripcion: 'Chicha morada · Vaso',
          cantidad: 1,
          importe: 6,
          nota: null,
          sin: [],
        },
      ],
    },
    {
      id: 102,
      estado: 'ANULADO',
      creadoEn: '2026-12-15T17:05:00Z',
      items: [
        {
          id: 3,
          descripcion: 'Chicharrón anulado',
          cantidad: 1,
          importe: 25,
          nota: null,
          sin: [],
        },
      ],
    },
  ],
};

describe('DialogoPrecuenta (F-25)', () => {
  beforeAll(() => simularDialogoNativo());

  function montar(configParcial: Partial<ConfigOperacion> = {}) {
    const configSig = signal<ConfigOperacion>({
      ...CONFIG_POR_DEFECTO,
      yapeTitular: 'Cevichería Lourdes',
      yapeNumero: '999 888 777',
      yapeQrRuta: '/qr-yape.png',
      ...configParcial,
    });
    const printSpy = vi.fn();

    TestBed.configureTestingModule({
      imports: [DialogoPrecuenta],
      providers: [
        { provide: ConfigService, useValue: { config: configSig.asReadonly() } },
        { provide: HoraServidor, useValue: { ahora: signal(Date.parse('2026-12-15T17:30:00Z')) } },
      ],
    });
    const doc = TestBed.inject(DOCUMENT);
    if (doc.defaultView) {
      vi.spyOn(doc.defaultView, 'print').mockImplementation(printSpy);
    }

    const fixture = TestBed.createComponent(DialogoPrecuenta);
    fixture.componentRef.setInput('cuenta', CUENTA_MESA);
    fixture.componentRef.setInput('abierto', true);
    fixture.detectChanges();
    return { fixture, vista: fixture.nativeElement as HTMLElement, printSpy };
  }

  it('muestra cabecera, items vigentes sin anulados, total a pagar, bloque Yape y pie legal', () => {
    const { vista, printSpy } = montar();
    const texto = vista.textContent ?? '';

    expect(texto).toContain('CEVICHERÍA LOURDES');
    expect(texto).toContain('Cuenta #42');
    expect(texto).toContain('MESA 7');
    expect(texto).toContain('Ceviche clásico');
    expect(texto).toContain('sin cebolla · poco ají');
    expect(texto).toContain('Chicha morada · Vaso');
    expect(texto).not.toContain('Chicharrón anulado');
    expect(texto).toContain('TOTAL A PAGAR');
    expect(texto).toContain('46.00');
    expect(texto).toContain('¿Pagas con Yape? Escanea aquí');
    expect(texto).toContain('Cevichería Lourdes');
    expect(texto).toContain('999 888 777');
    expect(texto).toContain('Ticket de control interno — No válido como comprobante de pago');

    const img = vista.querySelector<HTMLImageElement>('[data-testid="precuenta-qr"]');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/qr-yape.png');

    const btnImprimir = [...vista.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Imprimir ticket'),
    );
    btnImprimir?.click();
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('oculta la imagen si falla al cargar y mantiene titular y numero visibles', () => {
    const { fixture, vista } = montar();
    const img = vista.querySelector<HTMLImageElement>('[data-testid="precuenta-qr"]')!;
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(vista.querySelector('[data-testid="precuenta-qr"]')).toBeNull();
    expect(vista.querySelector('[data-testid="precuenta-yape-titular"]')?.textContent).toContain(
      'Cevichería Lourdes',
    );
    expect(vista.querySelector('[data-testid="precuenta-yape-numero"]')?.textContent).toContain(
      '999 888 777',
    );
  });

  it('omite titular y numero cuando no estan configurados', () => {
    const { vista } = montar({ yapeTitular: '', yapeNumero: '' });
    expect(vista.querySelector('[data-testid="precuenta-yape-titular"]')).toBeNull();
    expect(vista.querySelector('[data-testid="precuenta-yape-numero"]')).toBeNull();
    expect(vista.querySelector('[data-testid="precuenta-qr"]')).not.toBeNull();
  });

  it('muestra TOTAL PAGADO, metodo y vuelto cuando recibe resultado de cobro y oculta el bloque QR', () => {
    const { fixture, vista } = montar();
    const pago: CobroRealizado = {
      pagoId: 9,
      cuentaId: 42,
      mesa: 7,
      cliente: null,
      metodo: 'EFECTIVO',
      total: 46,
      recibido: 50,
      vuelto: 4,
      nroOperacion: null,
    };
    fixture.componentRef.setInput('pago', pago);
    fixture.detectChanges();

    const texto = vista.textContent ?? '';
    expect(texto).toContain('TOTAL PAGADO');
    expect(texto).toContain('Efectivo');
    expect(texto).toContain('50.00');
    expect(texto).toContain('4.00');
    expect(vista.querySelector('[data-testid="precuenta-yape"]')).toBeNull();
  });

  it('formatea destino PARA LLEVAR con el nombre del cliente', () => {
    const { fixture, vista } = montar();
    fixture.componentRef.setInput('cuenta', {
      ...CUENTA_MESA,
      tipo: 'PARA_LLEVAR',
      mesa: null,
      cliente: 'Rosa',
    });
    fixture.detectChanges();

    expect(vista.querySelector('[data-testid="precuenta-destino"]')?.textContent?.trim()).toBe(
      'PARA LLEVAR: Rosa',
    );
  });

  it('muestra el desglose completo de Efectivo, Yape, Recibido y Vuelto en constancia de pago MIXTO', () => {
    const { fixture, vista } = montar();
    const pagoMixto: CobroRealizado = {
      pagoId: 12,
      cuentaId: 42,
      mesa: 7,
      cliente: null,
      metodo: 'MIXTO',
      total: 46,
      recibido: 30,
      vuelto: 4,
      nroOperacion: '887766',
      pagos: [
        { id: 12, metodo: 'EFECTIVO', monto: 26, recibido: 30, vuelto: 4, nroOperacion: null },
        { id: 13, metodo: 'YAPE', monto: 20, recibido: null, vuelto: null, nroOperacion: '887766' },
      ],
    };
    fixture.componentRef.setInput('pago', pagoMixto);
    fixture.detectChanges();

    const texto = vista.textContent ?? '';
    expect(texto).toContain('TOTAL PAGADO');
    expect(texto).toContain('Mixto (Efectivo + Yape)');
    expect(texto).toContain('Efectivo');
    expect(texto).toContain('26.00');
    expect(texto).toContain('Yape');
    expect(texto).toContain('20.00');
    expect(texto).toContain('Recibido (efectivo)');
    expect(texto).toContain('30.00');
    expect(texto).toContain('Vuelto');
    expect(texto).toContain('4.00');
    expect(texto).toContain('887766');
    expect(vista.querySelector('[data-testid="precuenta-yape"]')).toBeNull();
  });
});
