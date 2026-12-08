import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideLogIn,
  LucideMoon,
  LucideSend,
  LucideSun,
  LucideTrash2,
  LucideWallet,
} from '@lucide/angular';
import { TemaService } from '../../../core/tema/tema.service';
import { BadgeEstado } from '../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../shared/ui/boton/boton';
import { Cabecera } from '../../../shared/ui/cabecera/cabecera';
import { Chip } from '../../../shared/ui/chip/chip';
import { Dialogo } from '../../../shared/ui/dialogo/dialogo';
import { EstadoVacio } from '../../../shared/ui/estado-vacio/estado-vacio';
import { IndicadorPin } from '../../../shared/ui/indicador-pin/indicador-pin';
import { Skeleton } from '../../../shared/ui/skeleton/skeleton';
import { TecladoNumerico } from '../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';
import { type EstadoMesa, TarjetaMesa } from '../../mozo/ui/tarjeta-mesa/tarjeta-mesa';

interface MesaDemo {
  readonly numero: number;
  readonly estado: EstadoMesa;
  readonly total: string | null;
  readonly minutos: number | null;
}

/** Datos falsos para ver los tres estados de mesa en el catalogo. */
const MESAS_DEMO: readonly MesaDemo[] = [
  { numero: 1, estado: 'OCUPADA', total: '58.00', minutos: 12 },
  { numero: 2, estado: 'LIBRE', total: null, minutos: null },
  { numero: 3, estado: 'PEDIDO_LISTO', total: '96.50', minutos: 24 },
  { numero: 4, estado: 'OCUPADA', total: '42.50', minutos: 7 },
  { numero: 5, estado: 'LIBRE', total: null, minutos: null },
  { numero: 6, estado: 'LIBRE', total: null, minutos: null },
  { numero: 7, estado: 'OCUPADA', total: '125.00', minutos: 31 },
  { numero: 8, estado: 'LIBRE', total: null, minutos: null },
  { numero: 9, estado: 'PEDIDO_LISTO', total: '37.00', minutos: 15 },
  { numero: 10, estado: 'LIBRE', total: null, minutos: null },
  { numero: 11, estado: 'OCUPADA', total: '64.00', minutos: 3 },
  { numero: 12, estado: 'LIBRE', total: null, minutos: null },
  { numero: 13, estado: 'LIBRE', total: null, minutos: null },
  { numero: 14, estado: 'OCUPADA', total: '18.00', minutos: 1 },
];

/** PIN de la demo del catalogo (no es un PIN real: el login valida contra la API). */
const PIN_DEMO = '1234';

const COLORES = [
  { nombre: 'Acción principal', clase: 'bg-accion' },
  { nombre: 'Pedido listo', clase: 'bg-info-600' },
  { nombre: 'Confirmar', clase: 'bg-confirmar' },
  { nombre: 'Libre', clase: 'bg-trazo-exito' },
  { nombre: 'Ocupada', clase: 'bg-trazo-atencion' },
  { nombre: 'Urgente', clase: 'bg-coral-500' },
  { nombre: 'Peligro', clase: 'bg-anular' },
  { nombre: 'Fondo', clase: 'bg-fondo' },
] as const;

/**
 * Catalogo del design system (solo desarrollo, ruta /ui). Sirve para revisar a ojo cada componente y para
 * que los e2e les pasen axe en todos los anchos. No es una pantalla del producto.
 */
@Component({
  selector: 'app-catalogo-ui-page',
  imports: [
    Boton,
    Chip,
    Skeleton,
    BadgeEstado,
    Dialogo,
    TecladoNumerico,
    IndicadorPin,
    Cabecera,
    EstadoVacio,
    TarjetaMesa,
    LucideMoon,
    LucideSun,
    LucideSend,
    LucideWallet,
    LucideTrash2,
    LucideLogIn,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    <app-cabecera subtitulo="Sistema de diseño">
      <a
        routerLink="/ui/login"
        class="press inline-flex min-h-toque items-center gap-2 rounded-xl px-3 font-semibold text-white ring-1 ring-primary-300/50 hover:bg-primary-950/70"
      >
        <svg lucideLogIn class="size-5"></svg><span class="hidden sm:inline">Login</span
        ><span class="sr-only sm:hidden">Ver el login</span>
      </a>
      <button
        type="button"
        class="press inline-flex min-h-toque items-center gap-2 rounded-xl bg-primary-950/40 px-3 font-semibold text-white ring-1 ring-primary-300/50 hover:bg-primary-950/70"
        [attr.aria-pressed]="cocina()"
        (click)="tema.alternar()"
      >
        @if (cocina()) {
          <svg lucideSun class="size-5"></svg>
        } @else {
          <svg lucideMoon class="size-5"></svg>
        }
        Tema cocina
      </button>
    </app-cabecera>

    <main class="flex w-full flex-1 flex-col gap-6 px-seguro py-6 pb-seguro lg:px-8 2xl:px-12">
      <div>
        <h1 class="text-3xl font-bold text-texto sm:text-4xl">Catálogo de componentes</h1>
        <p class="mt-1 max-w-prose text-texto-suave">
          Cada pieza de la app, en sus estados reales. Datos de ejemplo.
        </p>
      </div>

      <section aria-labelledby="t-mesas" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <h2 id="t-mesas" class="text-xl font-semibold">Mesas</h2>
          <p class="text-sm text-texto-suave cifras">
            {{ resumenMesas() }}
          </p>
        </div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          @for (mesa of mesas; track mesa.numero; let i = $index) {
            <app-tarjeta-mesa
              [numero]="mesa.numero"
              [estado]="mesa.estado"
              [total]="mesa.total"
              [minutos]="mesa.minutos"
              [indice]="i"
            />
          }
        </div>
      </section>

      <div class="gap-5 md:columns-2 xl:columns-3 2xl:columns-4 *:mb-5 *:break-inside-avoid">
        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-botones"
        >
          <h2 id="t-botones" class="text-xl font-semibold">Botones</h2>
          <div class="flex flex-wrap gap-3">
            <button appBoton type="button" (click)="toast.exito('Pedido enviado a cocina')">
              <svg lucideSend class="size-5"></svg>Enviar pedido
            </button>
            <button appBoton type="button" variante="secundario">Ver cuenta</button>
            <button appBoton type="button" variante="exito" (click)="confirmar()">
              <svg lucideWallet class="size-5"></svg>Cobrar
            </button>
            <button appBoton type="button" variante="peligro" (click)="confirmando.set(true)">
              <svg lucideTrash2 class="size-5"></svg>Anular cuenta
            </button>
            <button appBoton type="button" variante="fantasma">Cancelar</button>
            <button appBoton type="button" [cargando]="true">Enviando</button>
            <button appBoton type="button" [deshabilitado]="true">Sin caja abierta</button>
          </div>
          <button appBoton type="button" tamano="grande" [bloque]="true">Tomar pedido</button>
        </section>

        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-teclado"
        >
          <h2 id="t-teclado" class="text-xl font-semibold">Ingreso con PIN</h2>
          <p class="text-texto-suave">
            Escribe 4 dígitos. El de la demo es 1234; otro sacude los puntos.
          </p>
          <app-indicador-pin class="py-3" [cantidad]="pin().length" [errores]="erroresPin()" />
          <app-teclado-numerico
            etiquetaAccion="Entrar"
            [accionDeshabilitada]="pin().length < 4"
            (digito)="pin.set((pin() + $event).slice(0, 4))"
            (borrar)="pin.set(pin().slice(0, -1))"
            (accion)="entrar()"
          />
        </section>

        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-estados"
        >
          <h2 id="t-estados" class="text-xl font-semibold">Estados</h2>
          <div class="flex flex-wrap gap-2">
            <app-badge-estado tono="libre">Libre</app-badge-estado>
            <app-badge-estado tono="ocupada">Ocupada</app-badge-estado>
            <app-badge-estado tono="listo" [pulso]="true">Pedido listo</app-badge-estado>
            <app-badge-estado tono="pendiente">Pendiente</app-badge-estado>
            <app-badge-estado tono="preparando">Preparando</app-badge-estado>
            <app-badge-estado tono="hecho">Listo</app-badge-estado>
            <app-badge-estado tono="urgente">Urgente</app-badge-estado>
            <app-badge-estado tono="peligro">Anulada</app-badge-estado>
            <app-badge-estado tono="neutro">Para llevar</app-badge-estado>
          </div>
        </section>

        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-chips"
        >
          <h2 id="t-chips" class="text-xl font-semibold">Acompañamientos</h2>
          <div class="flex flex-wrap gap-2">
            <button appChip type="button">Sin cebolla</button>
            <button appChip type="button" [seleccionado]="true">Sin camote</button>
            <button appChip type="button">Sin cancha</button>
          </div>
          <button appBoton type="button" variante="secundario" (click)="hojaAbierta.set(true)">
            Abrir hoja inferior
          </button>
        </section>

        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-toasts"
        >
          <h2 id="t-toasts" class="text-xl font-semibold">Notificaciones</h2>
          <div class="flex flex-wrap gap-3">
            <button
              appBoton
              type="button"
              variante="secundario"
              (click)="toast.error('No se pudo enviar el pedido')"
            >
              Error
            </button>
            <button
              appBoton
              type="button"
              variante="secundario"
              (click)="toast.aviso('Falta cebolla en cocina')"
            >
              Aviso
            </button>
            <button appBoton type="button" variante="secundario" (click)="conDeshacer()">
              Con deshacer
            </button>
          </div>
        </section>

        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-cargando"
          aria-busy="true"
        >
          <h2 id="t-cargando" class="text-xl font-semibold">Cargando</h2>
          <span class="sr-only">Cargando cuenta</span>
          <div class="flex items-center gap-3">
            <app-skeleton forma="circulo" />
            <app-skeleton class="flex-1" [lineas]="2" />
          </div>
          <app-skeleton forma="bloque" />
        </section>

        <section
          class="flex flex-col p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-vacio"
        >
          <h2 id="t-vacio" class="text-xl font-semibold">Sin datos</h2>
          <app-estado-vacio
            titulo="No hay pedidos para llevar"
            descripcion="Cuando registres uno, aparece aquí hasta que se cobre."
          >
            <button appBoton type="button">Nuevo para llevar</button>
          </app-estado-vacio>
        </section>

        <section
          class="flex flex-col p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-vacio-avisos"
        >
          <h2 id="t-vacio-avisos" class="text-xl font-semibold">Sin avisos</h2>
          <app-estado-vacio
            ilustracion="campana"
            titulo="Ningún pedido listo"
            descripcion="Te avisamos aquí cuando cocina termine un plato."
          />
        </section>

        <section
          class="flex flex-col gap-4 p-5 rounded-3xl bg-superficie shadow-tarjeta ring-1 ring-borde"
          aria-labelledby="t-colores"
        >
          <h2 id="t-colores" class="text-xl font-semibold">Colores</h2>
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            @for (color of colores; track color.nombre) {
              <li class="flex flex-col gap-1.5">
                <span class="h-12 rounded-xl ring-1 ring-borde-fuerte" [class]="color.clase"></span>
                <span class="text-sm text-texto-suave">{{ color.nombre }}</span>
              </li>
            }
          </ul>
        </section>
      </div>

      <app-dialogo
        titulo="Anular cuenta"
        descripcion="La mesa 4 quedará libre. Lo ya preparado en cocina no se revierte."
        [(abierto)]="confirmando"
      >
        <ng-container acciones>
          <button appBoton type="button" variante="secundario" (click)="confirmando.set(false)">
            Volver
          </button>
          <button appBoton type="button" variante="peligro" (click)="anular()">
            Anular cuenta
          </button>
        </ng-container>
      </app-dialogo>

      <app-dialogo titulo="Sin acompañamientos" modo="hoja" [(abierto)]="hojaAbierta">
        <div class="flex flex-wrap gap-2">
          <button appChip type="button">Sin cebolla</button>
          <button appChip type="button">Sin camote</button>
        </div>
        <ng-container acciones>
          <button
            appBoton
            type="button"
            variante="secundario"
            [bloque]="true"
            (click)="toast.info('Aviso enviado a cocina')"
          >
            Avisar a cocina
          </button>
          <button appBoton type="button" [bloque]="true" (click)="hojaAbierta.set(false)">
            Listo
          </button>
        </ng-container>
      </app-dialogo>
    </main>
  `,
})
export class CatalogoUiPage {
  protected readonly toast = inject(ToastService);
  protected readonly tema = inject(TemaService);
  protected readonly cocina = computed(() => this.tema.tema() === 'cocina');
  protected readonly confirmando = signal(false);
  protected readonly hojaAbierta = signal(false);
  protected readonly pin = signal('');
  protected readonly erroresPin = signal(0);
  protected readonly mesas = MESAS_DEMO;
  protected readonly colores = COLORES;

  protected readonly resumenMesas = computed(() => {
    const libres = this.mesas.filter((m) => m.estado === 'LIBRE').length;
    const listas = this.mesas.filter((m) => m.estado === 'PEDIDO_LISTO').length;
    return `${libres} libres, ${this.mesas.length - libres} ocupadas, ${listas} con pedido listo`;
  });

  protected entrar(): void {
    if (this.pin() === PIN_DEMO) {
      vibrar(VIBRACION.confirmacion);
      this.toast.exito('PIN correcto');
    } else {
      this.erroresPin.update((n) => n + 1);
      this.toast.error('PIN incorrecto');
    }
    this.pin.set('');
  }

  protected confirmar(): void {
    vibrar(VIBRACION.confirmacion);
    this.toast.exito('Cobro registrado. Vuelto S/ 4.50');
  }

  protected conDeshacer(): void {
    this.toast.info('Mesa 4: pedido listo', {
      duracionMs: 10_000,
      accion: { texto: 'Deshacer', ejecutar: () => this.toast.info('Se deshizo') },
    });
  }

  protected anular(): void {
    this.confirmando.set(false);
    this.toast.exito('Cuenta anulada');
  }
}
