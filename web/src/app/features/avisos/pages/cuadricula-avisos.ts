import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { LucideRefreshCw } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '../../../core/config/config.service';
import { mensajeDeError } from '../../../core/errores/mensajes';
import { recargaEnCola } from '../../../core/http/recarga';
import { TiempoRealService } from '../../../core/realtime/tiempo-real.service';
import { HoraServidor } from '../../../core/tiempo/hora-servidor';
import { Boton } from '../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';
import { SonidoService } from '../../../shared/util/sonido';
import {
  RUTA_AVISOS,
  RUTA_ENVIAR_AVISO,
  RUTA_INSUMOS,
  accionAlAtender,
  accionAlPedir,
  leerAvisos,
  leerInsumos,
  rutaEstadoAviso,
  sonidoParaAvisoEntrante,
  ultimoAvisoPorInsumo,
  vistaDeInsumo,
  type Aviso,
  type Insumo,
  type ModoCuadricula,
  type Prioridad,
  type VistaInsumo,
} from '../data-access/avisos';
import { BotonInsumo } from '../ui/boton-insumo/boton-insumo';

/** El LISTO verde se apaga por tiempo: se revisa cada segundo (la hora del servidor solo avanza cada 15 s). */
const TIC_VISUAL_MS = 1_000;

/**
 * Cuadricula unica de insumos (CLAUDE.md, Avisos de insumo) con dos modos:
 *  - pedir (F-12, HU-28) en Caja y Mozo: gris/verde -> NORMAL; rojo NORMAL -> URGENTE (RN-19).
 *  - atender (F-14, HU-29) en Cocina: rojo -> PREPARANDO; ambar -> LISTO; suena al llegar aviso o escalar.
 *
 * REST es la fuente de verdad: GET /insumos y GET /avisos al entrar, al reconectar el tiempo real y con cada evento
 * de /topic/avisos. El verde de LISTO dura AVISO_LISTO_VISIBLE_SEG (config.json) desde `listoEn`, medido con la
 * hora del servidor. Cada boton se bloquea mientras espera su respuesta.
 */
@Component({
  selector: 'app-cuadricula-avisos',
  imports: [BotonInsumo, Boton, EstadoVacio, LucideRefreshCw],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container flex flex-col gap-3' },
  template: `
    <div class="flex flex-col gap-0.5">
      <h2 id="t-avisos" class="font-display text-xl font-bold tracking-tight text-texto">
        {{ modo() === 'atender' ? 'Avisos de insumo' : 'Avisar a cocina' }}
      </h2>
      <p class="text-texto-suave">
        @if (modo() === 'atender') {
          Toca en rojo al empezar y en ámbar cuando esté listo.
        } @else {
          Toca un insumo cuando falte. Otro toque en rojo lo marca urgente.
        }
      </p>
    </div>

    @if (error(); as e) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(e) }}</p>
        <button appBoton type="button" variante="secundario" (click)="recargar()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (insumosLista(); as lista) {
      @if (lista.length === 0) {
        <app-estado-vacio
          titulo="No hay insumos para avisar"
          descripcion="El administrador puede activarlos desde la configuración."
        />
      } @else {
        <ul
          [class]="clasesLista()"
          aria-labelledby="t-avisos"
          data-testid="cuadricula-avisos"
        >
          @for (insumo of lista; track insumo.id) {
            <li class="min-w-0">
              <app-boton-insumo
                [nombre]="insumo.nombre"
                [vista]="vistaDe(insumo)"
                [bloqueado]="enviando().has(insumo.id)"
                (tocar)="tocar(insumo)"
              />
            </li>
          }
        </ul>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-avisos">
        <p class="sr-only">Cargando insumos</p>
        <div [class]="clasesLista()" aria-hidden="true">
          @for (n of [1, 2, 3, 4, 5, 6]; track n) {
            <div class="shimmer h-24 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }
  `,
})
export class CuadriculaAvisos {
  readonly modo = input<ModoCuadricula>('pedir');

  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private readonly hora = inject(HoraServidor);
  private readonly toast = inject(ToastService);
  private readonly sonido = inject(SonidoService);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly insumos = httpResource(() => RUTA_INSUMOS, { parse: leerInsumos });
  protected readonly avisos = httpResource(() => RUTA_AVISOS, { parse: leerAvisos });
  protected readonly enviando = signal<ReadonlySet<number>>(new Set());
  private readonly tic = signal(Date.now());
  private readonly sonidosVistos = new Map<number, { id: number; prioridad: Prioridad }>();

  /** Durante una recarga se conserva la lista anterior (sin volver al esqueleto). */
  protected readonly insumosLista = computed<Insumo[] | undefined>(() =>
    this.insumos.hasValue() ? this.insumos.value() : undefined,
  );
  protected readonly error = computed<unknown>(() => this.insumos.error() ?? this.avisos.error());
  private readonly ultimos = computed(() =>
    ultimoAvisoPorInsumo(this.avisos.hasValue() ? this.avisos.value() : []),
  );
  /** Hora del servidor para el verde de LISTO: reloj local + desfase medido con `Date` de la API. */
  private readonly ahora = computed(() => this.tic() + this.hora.desfaseMs());
  protected readonly clasesLista = computed(() =>
    this.modo() === 'atender'
      ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2'
      : 'grid grid-cols-2 gap-3 @md:grid-cols-3',
  );

  private readonly recargarInsumos = recargaEnCola(this.insumos);
  private readonly recargarAvisos = recargaEnCola(this.avisos);

  constructor() {
    const refrescar = (): void => this.recargar();
    const dejarEvento = this.tiempoReal.escuchar('/topic/avisos', (entrante) => {
      if (this.modo() === 'atender') {
        const previo = this.sonidosVistos.get(entrante.insumoId) ?? this.ultimos().get(entrante.insumoId);
        const tipoSonido = sonidoParaAvisoEntrante(entrante, previo);
        this.sonidosVistos.set(entrante.insumoId, {
          id: entrante.id,
          prioridad: entrante.prioridad,
        });
        if (tipoSonido) {
          this.sonido.sonar(tipoSonido);
        }
      }
      refrescar();
    });
    const dejarResync = this.tiempoReal.alResincronizar(refrescar);
    const intervalo = setInterval(() => this.tic.set(Date.now()), TIC_VISUAL_MS);
    inject(DestroyRef).onDestroy(() => {
      dejarEvento();
      dejarResync();
      clearInterval(intervalo);
    });
  }

  protected vistaDe(insumo: Insumo): VistaInsumo {
    return vistaDeInsumo(
      this.ultimos().get(insumo.id),
      this.ahora(),
      this.config.config().avisoListoVisibleSeg,
    );
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected recargar(): void {
    this.recargarInsumos();
    this.recargarAvisos();
  }

  protected async tocar(insumo: Insumo): Promise<void> {
    if (this.enviando().has(insumo.id)) {
      return;
    }
    const ultimo = this.ultimos().get(insumo.id);
    const vista = this.vistaDe(insumo);
    if (this.modo() === 'atender') {
      await this.atender(insumo, vista, ultimo);
      return;
    }
    await this.pedir(insumo, vista);
  }

  private async pedir(insumo: Insumo, vista: VistaInsumo): Promise<void> {
    const accion = accionAlPedir(vista);
    if (accion.tipo === 'avisar') {
      this.toast.info(`${insumo.nombre}: ${accion.mensaje.toLowerCase()}`);
      return;
    }
    this.marcarEnviando(insumo.id, true);
    try {
      await firstValueFrom(
        this.http.post(RUTA_ENVIAR_AVISO, { insumoId: insumo.id, prioridad: accion.prioridad }),
      );
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(textoDeExito(insumo.nombre, accion.prioridad));
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
    } finally {
      this.marcarEnviando(insumo.id, false);
      this.avisos.reload();
    }
  }

  private async atender(
    insumo: Insumo,
    vista: VistaInsumo,
    ultimo: Aviso | undefined,
  ): Promise<void> {
    const accion = accionAlAtender(vista, ultimo);
    if (accion.tipo === 'nada') {
      return;
    }
    this.marcarEnviando(insumo.id, true);
    try {
      await firstValueFrom(
        this.http.patch(rutaEstadoAviso(accion.id), { estado: accion.estado }),
      );
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        accion.estado === 'PREPARANDO'
          ? `${insumo.nombre}: preparando`
          : `${insumo.nombre}: listo`,
      );
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
    } finally {
      this.marcarEnviando(insumo.id, false);
      this.avisos.reload();
    }
  }

  private marcarEnviando(id: number, activo: boolean): void {
    this.enviando.update((actual) => {
      const copia = new Set(actual);
      if (activo) {
        copia.add(id);
      } else {
        copia.delete(id);
      }
      return copia;
    });
  }
}

function textoDeExito(nombre: string, prioridad: Prioridad): string {
  return prioridad === 'URGENTE' ? `${nombre}: ahora es urgente` : `${nombre}: cocina avisada`;
}
