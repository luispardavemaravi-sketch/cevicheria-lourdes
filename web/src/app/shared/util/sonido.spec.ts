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
    expect(servicio.bloqueado()).toBe(false);
  });

  it('se desbloquea automaticamente al primer pointerdown global y deja bloqueado en false', async () => {
    const oyentes = new Map<string, EventListener>();
    const docFalso = {
      defaultView: {
        AudioContext: class {
          state: AudioContextState = 'suspended';
          currentTime = 0;
          destination = {};
          resume = vi.fn().mockImplementation(function (this: { state: AudioContextState }) {
            this.state = 'running';
            return Promise.resolve();
          });
          close = vi.fn().mockResolvedValue(undefined);
          addEventListener = vi.fn();
          createOscillator = vi.fn();
          createGain = vi.fn();
        },
      },
      addEventListener: (tipo: string, fn: EventListener) => oyentes.set(tipo, fn),
      removeEventListener: (tipo: string) => oyentes.delete(tipo),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: docFalso }],
    });
    const servicio = TestBed.inject(SonidoService);

    expect(servicio.bloqueado()).toBe(true);
    expect(oyentes.has('pointerdown')).toBe(true);
    expect(oyentes.has('keydown')).toBe(true);

    oyentes.get('pointerdown')?.(new Event('pointerdown'));
    await Promise.resolve();

    expect(servicio.activo()).toBe(true);
    expect(servicio.bloqueado()).toBe(false);
    expect(oyentes.size).toBe(0);
  });
});
