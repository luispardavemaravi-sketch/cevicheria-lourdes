import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CONFIG_POR_DEFECTO } from './config-operacion';
import { ConfigService } from './config.service';

describe('ConfigService', () => {
  let servicio: ConfigService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ConfigService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('antes de cargar usa los valores por defecto', () => {
    expect(servicio.config()).toEqual(CONFIG_POR_DEFECTO);
    expect(servicio.origen()).toBe('por-defecto');
  });

  it('usa los valores de /config.json cuando son validos, sin cache', async () => {
    const carga = servicio.cargar();
    const req = http.expectOne('/config.json');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Cache-Control')).toBe('no-cache');

    req.flush({ cocinaEsperaAmbarMin: 8, cocinaEsperaRojoMin: 15, avisoListoVisibleSeg: 45 });
    await carga;

    expect(servicio.config()).toEqual({
      cocinaEsperaAmbarMin: 8,
      cocinaEsperaRojoMin: 15,
      avisoListoVisibleSeg: 45,
      tiempoRealRuta: '/ws',
      yapeTitular: '',
      yapeNumero: '',
      yapeQrRuta: '/qr-yape.png',
    });
    expect(servicio.origen()).toBe('archivo');
  });

  it('lee los campos opcionales de Yape cuando estan presentes en /config.json', async () => {
    const carga = servicio.cargar();
    http.expectOne('/config.json').flush({
      cocinaEsperaAmbarMin: 10,
      cocinaEsperaRojoMin: 20,
      avisoListoVisibleSeg: 30,
      tiempoRealRuta: '/ws',
      yapeTitular: 'Cevichería Lourdes',
      yapeNumero: '999 888 777',
      yapeQrRuta: '/assets/mi-qr.png',
    });
    await carga;

    expect(servicio.config()).toMatchObject({
      yapeTitular: 'Cevichería Lourdes',
      yapeNumero: '999 888 777',
      yapeQrRuta: '/assets/mi-qr.png',
    });
    expect(servicio.origen()).toBe('archivo');
  });

  it('mantiene los valores por defecto si /config.json no es coherente', async () => {
    const carga = servicio.cargar();
    http
      .expectOne('/config.json')
      .flush({ cocinaEsperaAmbarMin: 30, cocinaEsperaRojoMin: 20, avisoListoVisibleSeg: 30 });
    await carga;

    expect(servicio.config()).toEqual(CONFIG_POR_DEFECTO);
    expect(servicio.origen()).toBe('por-defecto');
  });

  it('no rompe el arranque si /config.json no existe', async () => {
    const carga = servicio.cargar();
    http.expectOne('/config.json').flush('no encontrado', { status: 404, statusText: 'Not Found' });

    await expect(carga).resolves.toBeUndefined();
    expect(servicio.config()).toEqual(CONFIG_POR_DEFECTO);
  });
});
