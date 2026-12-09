import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideMinus,
  LucidePlus,
  LucideRefreshCw,
  LucideSend,
  LucideSlidersHorizontal,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { AccionIdempotente, conAccion } from '../../../../core/http/idempotencia.interceptor';
import { Boton } from '../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../shared/ui/dialogo/dialogo';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import {
  leerCarta,
  RUTA_CARTA,
  RUTA_PARA_LLEVAR,
  RUTA_PEDIDO_MESA,
  type Producto,
  type PedidoRegistrado,
} from '../data-access/carta';
import { rutaPedidosDeCuenta } from '../../cuenta/data-access/cuenta';
import {
  agregar,
  ajustar,
  cambiarCantidad,
  CLIENTE_MAXIMO,
  cuerpoNuevoPedido,
  cuerpoParaLlevar,
  cuerpoPedidoMesa,
  NOTA_MAXIMA,
  unidades,
  type Linea,
} from '../data-access/pedido';

/**
 * F-08: pedido de mesa en 3 toques (HU-07): mesa (en el mapa) -> platos -> Enviar. Cada toque a un plato suma una
 * unidad; una bebida pide su presentacion (HU-04). "Ajustar" quita acompanamientos y agrega una nota (HU-09).
 *
 * El front no calcula dinero: muestra el precio de cada producto tal como llega y, al enviar, el total que
 * devuelve el backend. "Enviar" usa una Idempotency-Key por accion: un reintento del mismo pedido no lo duplica.
 */
@Component({
  selector: 'app-pedido-mesa-page',
  imports: [
    RouterLink,
    Boton,
    Dialogo,
    LucideArrowLeft,
    LucideMinus,
    LucidePlus,
    LucideRefreshCw,
    LucideSend,
    LucideSlidersHorizontal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5 pb-28' },
  template: `
    <div class="flex items-center gap-3">
      <a
        [routerLink]="volver()"
        class="press inline-flex min-h-toque min-w-toque items-center justify-center rounded-xl text-enlace ring-1 ring-borde hover:bg-superficie-alta"
      >
        <svg lucideArrowLeft class="size-5" aria-hidden="true"></svg>
        <span class="sr-only">{{ cuentaId() ? 'Volver a la cuenta' : 'Volver a las mesas' }}</span>
      </a>
      <h1 class="font-display text-2xl font-bold tracking-tight text-texto">
        {{ paraLlevar() ? 'Para llevar' : 'Mesa ' + numero() }}
        @if (cuentaId()) {
          <span class="font-sans text-lg font-semibold text-texto-suave">· agregar</span>
        }
      </h1>
    </div>

    @if (paraLlevar()) {
      <label class="flex flex-col gap-1">
        <span class="font-semibold text-texto">Nombre del cliente</span>
        <input
          type="text"
          autocomplete="off"
          autocapitalize="words"
          enterkeyhint="done"
          required
          [attr.maxlength]="clienteMaximo"
          class="min-h-toque rounded-xl bg-superficie px-3 text-lg text-texto ring-1 ring-borde-fuerte outline-none focus:ring-2 focus:ring-accion"
          placeholder="p. ej. Rosa"
          [value]="cliente()"
          (input)="escribirCliente($event)"
        />
        <span class="text-sm text-texto-suave"
          >Se cobra antes de cocinar: después del pedido, pásalo a caja.</span
        >
      </label>
    }

    @if (carta.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="carta.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (!carta.hasValue()) {
      <div aria-busy="true" data-testid="cargando-carta">
        <p class="sr-only">Cargando la carta</p>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
          @for (n of [1, 2, 3, 4, 5, 6]; track n) {
            <div class="shimmer h-24 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    } @else {
      @for (grupo of grupos(); track grupo.titulo) {
        <section class="flex flex-col gap-3" [attr.aria-labelledby]="'g-' + grupo.titulo">
          <h2 [id]="'g-' + grupo.titulo" class="text-lg font-semibold text-texto">
            {{ grupo.titulo }}
          </h2>
          @if (grupo.productos.length === 0) {
            <p class="text-texto-suave">No hay {{ grupo.titulo.toLowerCase() }} en la carta.</p>
          }
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            @for (p of grupo.productos; track p.id) {
              <li>
                <button
                  type="button"
                  class="press flex min-h-24 w-full flex-col items-start justify-between gap-2 rounded-2xl bg-superficie p-3 text-left shadow-tarjeta ring-1 ring-borde enabled:hover:ring-2 enabled:hover:ring-accion disabled:bg-superficie-alta disabled:shadow-none"
                  [disabled]="!p.disponible || enviando()"
                  (click)="tocar(p)"
                >
                  <span class="font-semibold text-texto">{{ p.nombre }}</span>
                  <span class="flex w-full items-center justify-between gap-2 text-sm">
                    @if (!p.disponible) {
                      <span class="font-semibold text-tinta-peligro">Agotado</span>
                    } @else {
                      <span class="text-texto-suave cifras">{{ precio(p) }}</span>
                    }
                    @if (cantidadDe(p.id); as n) {
                      <span
                        class="grid min-w-7 place-items-center rounded-full bg-accion px-2 py-0.5 font-bold text-sobre-accion cifras"
                        >{{ n }}<span class="sr-only"> en el pedido</span></span
                      >
                    }
                  </span>
                </button>
              </li>
            }
          </ul>
        </section>
      }

      @if (lineas().length > 0) {
        <section class="flex flex-col gap-3" aria-labelledby="t-pedido">
          <h2 id="t-pedido" class="text-lg font-semibold text-texto">Tu pedido</h2>
          <ul class="flex flex-col gap-2" data-testid="lineas-pedido">
            @for (l of lineas(); track l.clave) {
              <li
                class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-superficie p-3 shadow-tarjeta ring-1 ring-borde"
              >
                <div class="min-w-0 flex-1">
                  <p class="font-semibold text-texto">{{ l.descripcion }}</p>
                  @if (detalle(l); as d) {
                    <p class="text-sm text-texto-suave">{{ d }}</p>
                  }
                </div>
                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    class="press grid min-h-toque min-w-toque place-items-center rounded-xl ring-1 ring-borde text-texto hover:bg-superficie-alta"
                    [disabled]="enviando()"
                    (click)="cantidad(l, l.cantidad - 1)"
                  >
                    <svg lucideMinus class="size-5" aria-hidden="true"></svg>
                    <span class="sr-only">Uno menos de {{ l.descripcion }}</span>
                  </button>
                  <span class="min-w-8 text-center text-lg font-bold text-texto cifras">{{
                    l.cantidad
                  }}</span>
                  <button
                    type="button"
                    class="press grid min-h-toque min-w-toque place-items-center rounded-xl ring-1 ring-borde text-texto hover:bg-superficie-alta"
                    [disabled]="enviando()"
                    (click)="cantidad(l, l.cantidad + 1)"
                  >
                    <svg lucidePlus class="size-5" aria-hidden="true"></svg>
                    <span class="sr-only">Uno más de {{ l.descripcion }}</span>
                  </button>
                  <button
                    type="button"
                    class="press inline-flex min-h-toque items-center gap-1 rounded-xl px-3 font-semibold text-enlace hover:bg-superficie-alta"
                    [disabled]="enviando()"
                    (click)="abrirAjuste(l)"
                  >
                    <svg lucideSlidersHorizontal class="size-5" aria-hidden="true"></svg>
                    Ajustar<span class="sr-only"> {{ l.descripcion }}</span>
                  </button>
                </div>
              </li>
            }
          </ul>
        </section>
      }
    }

    <!-- Barra fija: el 3.er toque siempre a mano, sobre la barra de gestos. -->
    <div
      class="fixed inset-x-0 bottom-0 z-10 border-t border-borde bg-superficie/95 px-seguro pt-3 pb-seguro shadow-elevada backdrop-blur"
    >
      <div class="mx-auto flex max-w-5xl items-center gap-3">
        <p class="flex-1 text-texto" aria-live="polite">
          @if (total() === 0) {
            <span class="text-texto-suave">Toca los platos para agregarlos</span>
          } @else if (faltaCliente()) {
            <span class="text-texto-suave">Escribe el nombre del cliente</span>
          } @else {
            <span class="font-bold cifras">{{ total() }}</span>
            {{ total() === 1 ? 'producto' : 'productos' }}
          }
        </p>
        <button
          appBoton
          type="button"
          tamano="grande"
          [deshabilitado]="total() === 0 || faltaCliente()"
          [cargando]="enviando()"
          (click)="enviar()"
        >
          <svg lucideSend class="size-5 shrink-0" aria-hidden="true"></svg>
          {{ paraLlevar() ? 'Registrar pedido' : 'Enviar pedido' }}
        </button>
      </div>
    </div>

    <app-dialogo
      modo="hoja"
      [titulo]="bebida()?.nombre ?? 'Bebida'"
      descripcion="Elige el tamaño"
      [abierto]="bebida() !== null"
      (abiertoChange)="!$event && bebida.set(null)"
    >
      <div class="grid grid-cols-2 gap-2">
        @for (pr of bebida()?.presentaciones ?? []; track pr.id) {
          <button
            appBoton
            type="button"
            variante="secundario"
            [bloque]="true"
            (click)="elegirPresentacion(pr.id)"
          >
            {{ pr.nombre }} · <span class="cifras">{{ soles(pr.precio) }}</span>
          </button>
        }
      </div>
    </app-dialogo>

    <app-dialogo
      modo="hoja"
      [titulo]="ajustando()?.descripcion ?? 'Ajustar'"
      descripcion="Lo que se quita no cambia el precio."
      [abierto]="ajustando() !== null"
      (abiertoChange)="!$event && ajustando.set(null)"
    >
      @if (acompanamientosDe(ajustando()); as acomp) {
        @if (acomp.length > 0) {
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 font-semibold text-texto">Sin…</legend>
            @for (a of acomp; track a.id) {
              <label
                class="flex min-h-toque items-center gap-3 rounded-xl px-3 ring-1 ring-borde has-checked:bg-tinte-atencion has-checked:ring-trazo-atencion"
              >
                <input
                  type="checkbox"
                  class="size-5 accent-accion"
                  [checked]="sinElegidos().includes(a.id)"
                  (change)="alternarSin(a.id)"
                />
                <span class="text-texto">{{ a.nombre }}</span>
              </label>
            }
          </fieldset>
        }
      }
      <label class="mt-3 flex flex-col gap-1">
        <span class="font-semibold text-texto">Nota para cocina</span>
        <textarea
          rows="2"
          [attr.maxlength]="notaMaxima"
          class="rounded-xl bg-superficie p-3 text-texto ring-1 ring-borde-fuerte outline-none focus:ring-2 focus:ring-accion"
          placeholder="p. ej. bien picante"
          [value]="nota()"
          (input)="escribirNota($event)"
        ></textarea>
        <span class="self-end text-sm text-texto-suave cifras"
          >{{ nota().length }}/{{ notaMaxima }}</span
        >
      </label>
      <ng-container acciones>
        <button appBoton type="button" variante="secundario" (click)="ajustando.set(null)">
          Cancelar
        </button>
        <button appBoton type="button" (click)="guardarAjuste()">Listo</button>
      </ng-container>
    </app-dialogo>
  `,
})
export class PedidoMesaPage {
  /** De la ruta (/mozo/mesa/:numero) o del query param al agregar a una cuenta; null en para llevar. */
  readonly numero = input(null, {
    transform: (v: unknown) =>
      v === undefined || v === null || v === '' ? null : numberAttribute(v),
  });
  /** /mozo/para-llevar (HU-08), por `data` de la ruta: pide el nombre del cliente y no abre mesa. */
  readonly paraLlevar = input(false);
  /** /mozo/cuenta/:cuentaId/agregar (HU-10): el pedido va a esa cuenta abierta en vez de abrir una. */
  readonly cuentaId = input(null, {
    transform: (v: unknown) =>
      v === undefined || v === null || v === '' ? null : numberAttribute(v),
  });

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly envio = new AccionIdempotente();

  protected readonly notaMaxima = NOTA_MAXIMA;
  protected readonly clienteMaximo = CLIENTE_MAXIMO;
  protected readonly cliente = signal('');
  protected readonly faltaCliente = computed(
    () => this.paraLlevar() && this.cliente().trim().length === 0,
  );
  protected readonly carta = httpResource(() => RUTA_CARTA, { parse: leerCarta });
  protected readonly lineas = signal<Linea[]>([]);
  protected readonly enviando = signal(false);
  protected readonly bebida = signal<Producto | null>(null);
  protected readonly ajustando = signal<Linea | null>(null);
  protected readonly sinElegidos = linkedSignal(() => [...(this.ajustando()?.sin ?? [])]);
  protected readonly nota = linkedSignal(() => this.ajustando()?.nota ?? '');

  protected readonly volver = computed(() => {
    const cuenta = this.cuentaId();
    return cuenta === null ? '/mozo' : `/mozo/cuenta/${cuenta}`;
  });
  protected readonly total = computed(() => unidades(this.lineas()));
  protected readonly grupos = computed(() => {
    const productos = this.carta.hasValue() ? this.carta.value() : [];
    return [
      { titulo: 'Platos', productos: productos.filter((p) => p.categoria === 'PLATO') },
      { titulo: 'Bebidas', productos: productos.filter((p) => p.categoria === 'BEBIDA') },
    ];
  });

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  /** Precio tal como llega; en una bebida, el de su presentacion mas barata (el backend las ordena asi). */
  protected precio(p: Producto): string {
    const primera = p.presentaciones[0];
    if (p.precio !== null) {
      return formatearSoles(p.precio);
    }
    return primera ? `desde ${formatearSoles(primera.precio)}` : '';
  }

  protected cantidadDe(productoId: number): number {
    return this.lineas()
      .filter((l) => l.productoId === productoId)
      .reduce((n, l) => n + l.cantidad, 0);
  }

  protected detalle(l: Linea): string {
    const producto = this.carta.hasValue()
      ? this.carta.value().find((p) => p.id === l.productoId)
      : undefined;
    const sin = (producto?.acompanamientos ?? [])
      .filter((a) => l.sin.includes(a.id))
      .map((a) => a.nombre.toLowerCase());
    return [sin.length > 0 ? `Sin ${sin.join(', ')}` : '', l.nota].filter(Boolean).join(' · ');
  }

  protected acompanamientosDe(linea: Linea | null): Producto['acompanamientos'] {
    if (!linea || !this.carta.hasValue()) {
      return [];
    }
    return this.carta.value().find((p) => p.id === linea.productoId)?.acompanamientos ?? [];
  }

  protected tocar(p: Producto): void {
    if (p.categoria === 'BEBIDA') {
      this.bebida.set(p);
      return;
    }
    this.lineas.update((ls) => agregar(ls, p));
  }

  protected elegirPresentacion(presentacionId: number): void {
    const p = this.bebida();
    if (p) {
      this.lineas.update((ls) => agregar(ls, p, presentacionId));
    }
    this.bebida.set(null);
  }

  protected cantidad(l: Linea, cantidad: number): void {
    this.lineas.update((ls) => cambiarCantidad(ls, l.clave, cantidad));
  }

  protected abrirAjuste(l: Linea): void {
    this.ajustando.set(l);
  }

  protected alternarSin(id: number): void {
    this.sinElegidos.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );
  }

  protected escribirNota(evento: Event): void {
    this.nota.set((evento.target as HTMLTextAreaElement).value);
  }

  protected escribirCliente(evento: Event): void {
    this.cliente.set((evento.target as HTMLInputElement).value);
  }

  protected guardarAjuste(): void {
    const l = this.ajustando();
    if (l) {
      this.lineas.update((ls) =>
        ajustar(ls, l.clave, { nota: this.nota(), sin: this.sinElegidos() }),
      );
    }
    this.ajustando.set(null);
  }

  /**
   * Mesa libre: abre la cuenta (HU-07). Cuenta abierta: nuevo pedido en la misma cuenta (HU-10). Para llevar:
   * cuenta a nombre del cliente, pendiente de pago (HU-08).
   */
  private peticion(): [string, object] {
    const cuenta = this.cuentaId();
    if (this.paraLlevar()) {
      return [RUTA_PARA_LLEVAR, cuerpoParaLlevar(this.cliente(), this.lineas())];
    }
    return cuenta === null
      ? [RUTA_PEDIDO_MESA, cuerpoPedidoMesa(this.numero() ?? 0, this.lineas())]
      : [rutaPedidosDeCuenta(cuenta), cuerpoNuevoPedido(this.lineas())];
  }

  private avisoDeExito(r: PedidoRegistrado): string {
    const total = formatearSoles(r.totalCuenta);
    if (this.paraLlevar()) {
      return `Para llevar de ${this.cliente().trim()}: total ${total}. Se cocina cuando se pague en caja.`;
    }
    const destino = r.pedido.estado === 'ENTREGADO' ? 'registrado' : 'enviado a cocina';
    return `Mesa ${this.numero()}: pedido ${destino}. Total ${total}`;
  }

  protected async enviar(): Promise<void> {
    if (this.enviando() || this.lineas().length === 0 || this.faltaCliente()) {
      return;
    }
    this.enviando.set(true);
    try {
      const respuesta = await firstValueFrom(
        this.http.post<PedidoRegistrado>(...this.peticion(), { context: conAccion(this.envio) }),
      );
      this.toast.exito(this.avisoDeExito(respuesta));
      this.lineas.set([]);
      void this.router.navigateByUrl(this.volver());
    } catch (error) {
      // El pedido queda armado: "Enviar" reintenta con la misma Idempotency-Key si el cuerpo no cambio.
      this.toast.error(mensajeDeError(error));
    } finally {
      this.enviando.set(false);
    }
  }
}
