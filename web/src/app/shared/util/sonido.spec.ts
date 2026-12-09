import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SonidoService } from './sonido';

describe('SonidoService (F-13)', () => {
  function crearAudioContextFalso() {
    const iniciados: number[] = [];
    const resume = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    class AudioContextFalso {
      state: AudioContextState = 'suspended';
      currentTime = 1;
      destination = {};
      resume = resume;
      close = close;
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: (t: number) => iniciados.push(t),
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
    }
    return { AudioContextFalso, iniciados, resume, close };
  }

  it('no suena antes de activar() y suena con cada patron despues del gesto', () => {
    const { AudioContextFalso, iniciados, resume } = crearAudioContextFalso();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: { defaultView: { AudioContext: AudioContextFalso } } },
      ],
    });
    const servicio = TestBed.inject(SonidoService);

    expect(servicio.activo()).toBe(false);
    servicio.sonar('comanda');
    expect(iniciados).toHaveLength(0);

    servicio.activar();
    expect(servicio.activo()).toBe(true);
    expect(resume).toHaveBeenCalled();

    servicio.sonar('comanda');
    expect(iniciados).toHaveLength(2);
    servicio.sonar('aviso-urgente');
    expect(iniciados).toHaveLength(5);
  });

  it('sin AudioContext en el navegador no falla nunca', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: {} } }],
    });
    const servicio = TestBed.inject(SonidoService);

    expect(() => {
      servicio.activar();
      servicio.sonar('comanda');
      servicio.sonar('anulado');
    }).not.toThrow();
  });
});
