import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCalendar,
  LucideChevronLeft,
  LucideChevronRight,
  LucideRefreshCw,
  LucideTrendingUp,
  LucideTriangleAlert,
  LucideTrophy,
} from '@lucide/angular';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { HoraServidor } from '../../../../core/tiempo/hora-servidor';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import { fechaOperativaLima, mesOperativoLima } from '../../gastos/data-access/gastos';
import {
  FILTROS_CATEGORIA_VENTA,
  TAMANO_PAGINA_RANKING,
  etiquetaCategoriaVenta,
  leerGananciaMes,
  leerRanking,
  leerVentasDia,
  rutaGananciaMes,
  rutaRanking,
  rutaVentasDia,
  type CategoriaVenta,
  type FiltroCategoriaVenta,
  type GananciaMes,
  type ProductoVendidoDia,
  type RankingPlatos,
  type VentasDia,
} from '../data-access/reportes';

type PestanaReporte = 'ventas' | 'ganancia' | 'ranking';

/**
 * F-23: reportes administrativos para ADMIN (HU-24 ventas del dia, HU-25 ganancia del mes con dias sin gasto,
 * HU-26 ranking de platos por rango de fechas). Todos los montos llegan calculados por el backend (cero aritmetica
 * monetaria en el front) y las fechas por defecto salen de `HoraServidor` en America/Lima (RN-14).
 */
@Component({
  selector: 'app-reportes-page',
  imports: [
    RouterLink,
    Boton,
    EstadoVacio,
    LucideCalendar,
    LucideChevronLeft,
    LucideChevronRight,
    LucideRefreshCw,
    LucideTrendingUp,
    LucideTriangleAlert,
    LucideTrophy,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-0.5">
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Reportes</h1>
        <p class="text-sm text-texto-suave">
          Ventas pagadas, ganancia mensual y ranking de platos.
        </p>
      </div>
      <button appBoton type="button" variante="secundario" (click)="recargarActual()">
        <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
        Actualizar
      </button>
    </div>

    <div
      role="tablist"
      aria-label="Tipo de reporte"
      class="grid grid-cols-1 gap-1.5 rounded-xl bg-superficie-alta p-1.5 ring-1 ring-borde sm:grid-cols-3"
      data-testid="tabs-reportes"
    >
      <button
        type="button"
        role="tab"
        [attr.aria-selected]="pestana() === 'ventas'"
        class="press flex min-h-toque items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold"
        [class]="
          pestana() === 'ventas'
            ? 'bg-superficie text-texto shadow-tarjeta ring-1 ring-borde-fuerte'
            : 'text-texto-suave hover:bg-superficie hover:text-texto'
        "
        (click)="pestana.set('ventas')"
      >
        <svg lucideCalendar class="size-5 shrink-0" aria-hidden="true"></svg>
        Ventas del día
      </button>
      <button
        type="button"
        role="tab"
        [attr.aria-selected]="pestana() === 'ganancia'"
        class="press flex min-h-toque items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold"
        [class]="
          pestana() === 'ganancia'
            ? 'bg-superficie text-texto shadow-tarjeta ring-1 ring-borde-fuerte'
            : 'text-texto-suave hover:bg-superficie hover:text-texto'
        "
        (click)="pestana.set('ganancia')"
      >
        <svg lucideTrendingUp class="size-5 shrink-0" aria-hidden="true"></svg>
        Ganancia del mes
      </button>
      <button
        type="button"
        role="tab"
        [attr.aria-selected]="pestana() === 'ranking'"
        class="press flex min-h-toque items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold"
        [class]="
          pestana() === 'ranking'
            ? 'bg-superficie text-texto shadow-tarjeta ring-1 ring-borde-fuerte'
            : 'text-texto-suave hover:bg-superficie hover:text-texto'
        "
        (click)="pestana.set('ranking')"
      >
        <svg lucideTrophy class="size-5 shrink-0" aria-hidden="true"></svg>
        Ranking de platos
      </button>
    </div>

    <!-- 1. VENTAS DEL DIA (HU-24) -->
    @if (pestana() === 'ventas') {
      <section aria-label="Ventas del día" class="flex flex-col gap-4" data-testid="panel-ventas-dia">
        <div class="inline-flex flex-wrap items-end gap-3 self-start rounded-xl bg-superficie p-3.5 ring-1 ring-borde">
          <div class="flex flex-col gap-1">
            <label for="reporte-fecha-dia" class="text-sm font-semibold text-texto">
              Día operativo (Lima)
            </label>
            <input
              id="reporte-fecha-dia"
              type="date"
              class="min-h-toque rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco cifras"
              data-testid="input-fecha-ventas"
              [value]="fechaDia()"
              (change)="cambiarFechaDia($event)"
            />
          </div>
          @if (fechaDia() !== hoyLima()) {
            <button appBoton type="button" variante="fantasma" (click)="fechaDia.set(hoyLima())">
              Hoy ({{ hoyLima() }})
            </button>
          }
        </div>

        @if (ventasRes.error(); as err) {
          <div
            role="alert"
            class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
            data-testid="error-ventas-dia"
          >
            <p class="font-semibold text-tinta-peligro">{{ mensaje(err) }}</p>
            <button appBoton type="button" variante="secundario" (click)="ventasRes.reload()">
              <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
              Reintentar
            </button>
          </div>
        } @else if (ventasData(); as v) {
          <dl class="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-5" data-testid="kpis-ventas-dia">
            <div class="col-span-2 flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde xl:col-span-1">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Total vendido</dt>
              <dd class="font-display text-2xl font-bold text-texto cifras">{{ soles(v.total) }}</dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Efectivo</dt>
              <dd class="font-display text-xl font-bold text-texto cifras">{{ soles(v.efectivo) }}</dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Yape</dt>
              <dd class="font-display text-xl font-bold text-texto cifras">{{ soles(v.yape) }}</dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Cuentas pagadas</dt>
              <dd class="font-display text-xl font-bold text-texto cifras">
                {{ v.cuentasMesa + v.cuentasParaLlevar }}
              </dd>
              <dd class="text-xs text-texto-suave cifras">
                {{ v.cuentasMesa }} mesa · {{ v.cuentasParaLlevar }} para llevar
              </dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Pedidos</dt>
              <dd class="font-display text-xl font-bold text-texto cifras">
                {{ v.pedidosMesa + v.pedidosParaLlevar }}
              </dd>
              <dd class="text-xs text-texto-suave cifras">
                {{ v.pedidosMesa }} mesa · {{ v.pedidosParaLlevar }} para llevar
              </dd>
            </div>
          </dl>

          @if (v.efectivo > 0 || v.yape > 0) {
            <section
              aria-label="Proporción Efectivo y Yape"
              class="flex flex-col gap-2.5 rounded-xl bg-superficie p-4 ring-1 ring-borde"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span class="tracking-wide text-texto-suave uppercase">Efectivo vs. Yape</span>
                <div class="flex flex-wrap items-center gap-4 cifras">
                  <span class="inline-flex items-center gap-1.5 text-texto">
                    <span class="size-2.5 rounded-full bg-confirmar" aria-hidden="true"></span>
                    Efectivo {{ soles(v.efectivo) }}
                  </span>
                  <span class="inline-flex items-center gap-1.5 text-texto">
                    <span class="size-2.5 rounded-full bg-accion" aria-hidden="true"></span>
                    Yape {{ soles(v.yape) }}
                  </span>
                </div>
              </div>
              <div
                class="flex h-3 w-full overflow-hidden rounded-full bg-superficie-alta ring-1 ring-borde"
                role="img"
                [attr.aria-label]="'Efectivo ' + soles(v.efectivo) + ', Yape ' + soles(v.yape)"
              >
                @if (v.efectivo > 0) {
                  <span class="h-full bg-confirmar" [style.flex-grow]="v.efectivo"></span>
                }
                @if (v.yape > 0) {
                  <span class="h-full bg-accion" [style.flex-grow]="v.yape"></span>
                }
              </div>
            </section>
          }

          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-display text-lg font-bold text-texto">Detalle por producto</h2>
            <div
              role="group"
              aria-label="Filtrar ventas por categoría"
              class="flex flex-wrap gap-1.5"
              data-testid="filtros-ventas-categoria"
            >
              @for (f of filtrosCategoria; track f.valor) {
                <button
                  type="button"
                  class="press inline-flex min-h-toque items-center rounded-xl px-3.5 text-sm font-semibold ring-1"
                  [class]="
                    filtroCategoria() === f.valor
                      ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
                      : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
                  "
                  [attr.aria-pressed]="filtroCategoria() === f.valor"
                  (click)="filtroCategoria.set(f.valor)"
                >
                  {{ f.etiqueta }}
                </button>
              }
            </div>
          </div>

          @if (productosFiltrados().length === 0) {
            <app-estado-vacio
              titulo="Sin ventas registradas"
              descripcion="No hay ventas pagadas para el día y categoría seleccionados."
            />
          } @else {
            <div class="overflow-hidden rounded-xl bg-superficie ring-1 ring-borde">
              <div
                class="hidden grid-cols-12 items-center gap-4 border-b border-borde bg-superficie-alta px-4 py-2.5 text-xs font-semibold tracking-wide text-texto-suave uppercase lg:grid"
                aria-hidden="true"
              >
                <span class="col-span-6">Producto</span>
                <span class="col-span-2">Categoría</span>
                <span class="col-span-2 text-right">Cantidad</span>
                <span class="col-span-2 text-right">Importe</span>
              </div>
              <ul class="divide-y divide-borde" data-testid="lista-ventas-productos">
                @for (p of productosFiltrados(); track p.clave) {
                  <li class="grid grid-cols-12 items-center gap-2 px-4 py-3 lg:py-2.5">
                    <span class="col-span-8 min-w-0 font-semibold break-words text-texto lg:col-span-6">
                      {{ p.descripcion }}
                    </span>
                    <span
                      class="col-span-4 justify-self-end rounded-lg bg-superficie-alta px-2 py-0.5 text-xs font-semibold text-texto ring-1 ring-borde lg:col-span-2 lg:justify-self-start"
                    >
                      {{ categoriaTexto(p.categoria) }}
                    </span>
                    <span class="col-span-6 text-sm text-texto-suave cifras lg:col-span-2 lg:text-right lg:text-base lg:text-texto">
                      {{ p.cantidad }} {{ p.cantidad === 1 ? 'und.' : 'unds.' }}
                    </span>
                    <span class="col-span-6 text-right font-display text-base font-bold whitespace-nowrap text-texto cifras lg:col-span-2">
                      {{ soles(p.importe) }}
                    </span>
                  </li>
                }
              </ul>
            </div>
          }
        } @else {
          <div aria-busy="true" data-testid="cargando-ventas-dia" class="flex flex-col gap-3">
            <p class="sr-only">Cargando ventas del día</p>
            <div class="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-hidden="true">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <div class="shimmer h-24 rounded-2xl bg-esqueleto"></div>
              }
            </div>
          </div>
        }
      </section>
    }

    <!-- 2. GANANCIA DEL MES (HU-25, RN-12) -->
    @if (pestana() === 'ganancia') {
      <section aria-label="Ganancia del mes" class="flex flex-col gap-4" data-testid="panel-ganancia-mes">
        <div class="inline-flex flex-wrap items-end gap-3 self-start rounded-xl bg-superficie p-3.5 ring-1 ring-borde">
          <div class="flex flex-col gap-1">
            <label for="reporte-mes-ganancia" class="text-sm font-semibold text-texto">
              Mes operativo (Lima)
            </label>
            <input
              id="reporte-mes-ganancia"
              type="month"
              class="min-h-toque rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco cifras"
              data-testid="input-mes-ganancia"
              [value]="mesGanancia()"
              (change)="cambiarMesGanancia($event)"
            />
          </div>
          @if (mesGanancia() !== mesActualLima()) {
            <button
              appBoton
              type="button"
              variante="fantasma"
              (click)="mesGanancia.set(mesActualLima())"
            >
              Mes actual ({{ mesActualLima() }})
            </button>
          }
        </div>

        @if (gananciaRes.error(); as err) {
          <div
            role="alert"
            class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
            data-testid="error-ganancia-mes"
          >
            <p class="font-semibold text-tinta-peligro">{{ mensaje(err) }}</p>
            <button appBoton type="button" variante="secundario" (click)="gananciaRes.reload()">
              <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
              Reintentar
            </button>
          </div>
        } @else if (gananciaData(); as g) {
          <dl class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="kpis-ganancia-mes">
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Ventas del mes</dt>
              <dd class="font-display text-2xl font-bold text-texto cifras">{{ soles(g.ventas) }}</dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Gastos diarios</dt>
              <dd class="font-display text-2xl font-bold text-texto cifras">
                {{ soles(g.gastosDiarios) }}
              </dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie p-4 ring-1 ring-borde">
              <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Gastos fijos</dt>
              <dd class="font-display text-2xl font-bold text-texto cifras">
                {{ soles(g.gastosFijos) }}
              </dd>
            </div>
            <div
              class="flex flex-col gap-1 rounded-xl p-4 ring-2"
              [class]="
                g.ganancia >= 0
                  ? 'bg-tinte-exito ring-trazo-exito'
                  : 'bg-tinte-peligro ring-trazo-peligro'
              "
              data-testid="kpi-ganancia-neta"
            >
              <dt
                class="text-xs font-bold tracking-wide uppercase"
                [class]="g.ganancia >= 0 ? 'text-tinta-exito' : 'text-tinta-peligro'"
              >
                Ganancia neta
              </dt>
              <dd
                class="font-display text-2xl font-extrabold cifras"
                [class]="g.ganancia >= 0 ? 'text-tinta-exito' : 'text-tinta-peligro'"
              >
                {{ soles(g.ganancia) }}
              </dd>
            </div>
          </dl>

          @if (g.diasConVentasSinGasto.length > 0) {
            <section
              role="alert"
              class="flex flex-col gap-3 rounded-2xl bg-tinte-atencion p-4 ring-1 ring-trazo-atencion"
              data-testid="alerta-dias-sin-gasto"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="flex items-start gap-2.5">
                  <svg
                    lucideTriangleAlert
                    class="mt-0.5 size-5 shrink-0 text-tinta-atencion"
                    aria-hidden="true"
                  ></svg>
                  <div class="flex flex-col gap-0.5">
                    <h2 class="font-semibold text-tinta-atencion">
                      {{ g.diasConVentasSinGasto.length }}
                      {{
                        g.diasConVentasSinGasto.length === 1
                          ? 'día con ventas sin gasto diario registrado'
                          : 'días con ventas sin gasto diario registrado'
                      }}
                    </h2>
                    <p class="text-sm text-texto">
                      Verifica si faltó anotar compras de mercado en estas fechas para que la ganancia sea real.
                    </p>
                  </div>
                </div>
                <a appBoton variante="secundario" routerLink="/admin/gastos">Ir a Gastos</a>
              </div>

              <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                @for (dia of g.diasConVentasSinGasto; track dia.fecha) {
                  <li
                    class="flex items-center justify-between gap-2 rounded-xl bg-superficie px-3.5 py-2 text-sm ring-1 ring-borde"
                  >
                    <span class="font-semibold text-texto cifras">{{ dia.fecha }}</span>
                    <span class="text-texto-suave cifras">Ventas {{ soles(dia.ventas) }}</span>
                  </li>
                }
              </ul>
            </section>
          }
        } @else {
          <div aria-busy="true" data-testid="cargando-ganancia-mes" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <p class="sr-only">Cargando ganancia del mes</p>
            @for (n of [1, 2, 3, 4]; track n) {
              <div class="shimmer h-24 rounded-2xl bg-esqueleto" aria-hidden="true"></div>
            }
          </div>
        }
      </section>
    }

    <!-- 3. RANKING DE PLATOS (HU-26) -->
    @if (pestana() === 'ranking') {
      <section aria-label="Ranking de platos" class="flex flex-col gap-4" data-testid="panel-ranking">
        <div class="inline-flex flex-wrap items-end gap-3 self-start rounded-xl bg-superficie p-3.5 ring-1 ring-borde">
          <div class="flex flex-col gap-1">
            <label for="ranking-desde" class="text-sm font-semibold text-texto">Desde</label>
            <input
              id="ranking-desde"
              type="date"
              class="min-h-toque rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco cifras"
              data-testid="input-ranking-desde"
              [value]="rankingDesde()"
              (change)="cambiarRankingDesde($event)"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label for="ranking-hasta" class="text-sm font-semibold text-texto">Hasta</label>
            <input
              id="ranking-hasta"
              type="date"
              class="min-h-toque rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco cifras"
              data-testid="input-ranking-hasta"
              [value]="rankingHasta()"
              (change)="cambiarRankingHasta($event)"
            />
          </div>
          @if (rankingDesde() || rankingHasta()) {
            <button appBoton type="button" variante="fantasma" (click)="limpiarRango()">
              Mes en curso
            </button>
          }
        </div>

        @if (rankingRes.error(); as err) {
          <div
            role="alert"
            class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
            data-testid="error-ranking"
          >
            <p class="font-semibold text-tinta-peligro">{{ mensaje(err) }}</p>
            <button appBoton type="button" variante="secundario" (click)="rankingRes.reload()">
              <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
              Reintentar
            </button>
          </div>
        } @else if (rankingData(); as r) {
          <p class="text-sm text-texto-suave cifras" data-testid="resumen-ranking">
            Rango aplicado: <strong class="text-texto">{{ r.desde }}</strong> a
            <strong class="text-texto">{{ r.hasta }}</strong> · {{ r.totalElementos }}
            {{ r.totalElementos === 1 ? 'plato' : 'platos' }}
          </p>

          @if (r.platos.length === 0) {
            <app-estado-vacio
              titulo="Sin platos vendidos en este rango"
              descripcion="Prueba con otro rango de fechas para ver el ranking de platos."
            />
          } @else {
            <div class="overflow-hidden rounded-xl bg-superficie ring-1 ring-borde">
              <div
                class="hidden grid-cols-12 items-center gap-4 border-b border-borde bg-superficie-alta px-4 py-2.5 text-xs font-semibold tracking-wide text-texto-suave uppercase lg:grid"
                aria-hidden="true"
              >
                <span class="col-span-1">Pos.</span>
                <span class="col-span-7">Plato</span>
                <span class="col-span-2 text-right">Porciones</span>
                <span class="col-span-2 text-right">Importe</span>
              </div>
              <ol class="divide-y divide-borde" data-testid="lista-ranking">
                @for (plato of r.platos; track plato.productoId) {
                  <li class="grid grid-cols-12 items-center gap-x-3 gap-y-1.5 px-4 py-3">
                    <span
                      class="col-span-2 font-display text-base font-extrabold text-enlace cifras lg:col-span-1"
                    >
                      #{{ plato.posicion }}
                    </span>
                    <div class="col-span-10 flex min-w-0 flex-col gap-1.5 lg:col-span-7">
                      <span class="font-semibold break-words text-texto">
                        {{ plato.nombre }}
                      </span>
                      <div
                        class="flex h-2 w-full overflow-hidden rounded-full bg-superficie-alta"
                        aria-hidden="true"
                      >
                        <span class="h-full rounded-full bg-accion" [style.flex-grow]="plato.cantidad"></span>
                        @if (restanteRanking(plato.cantidad) > 0) {
                          <span [style.flex-grow]="restanteRanking(plato.cantidad)"></span>
                        }
                      </div>
                    </div>
                    <span class="col-span-6 text-sm text-texto-suave cifras lg:col-span-2 lg:text-right lg:text-base lg:text-texto">
                      {{ plato.cantidad }} {{ plato.cantidad === 1 ? 'porción' : 'porciones' }}
                    </span>
                    <span class="col-span-6 text-right font-display text-base font-bold whitespace-nowrap text-texto cifras lg:col-span-2">
                      {{ soles(plato.importe) }}
                    </span>
                  </li>
                }
              </ol>
            </div>

            @if (r.totalPaginas > 1) {
              <nav
                aria-label="Paginación del ranking"
                class="flex items-center justify-between gap-2 pt-2"
                data-testid="paginacion-ranking"
              >
                <button
                  appBoton
                  type="button"
                  variante="secundario"
                  [deshabilitado]="r.pagina <= 0"
                  (click)="irPagina(r.pagina - 1)"
                >
                  <svg lucideChevronLeft class="size-5 shrink-0" aria-hidden="true"></svg>
                  Anterior
                </button>
                <span class="text-sm font-medium text-texto-suave cifras">
                  Página {{ r.pagina + 1 }} de {{ r.totalPaginas }}
                </span>
                <button
                  appBoton
                  type="button"
                  variante="secundario"
                  [deshabilitado]="r.pagina + 1 >= r.totalPaginas"
                  (click)="irPagina(r.pagina + 1)"
                >
                  Siguiente
                  <svg lucideChevronRight class="size-5 shrink-0" aria-hidden="true"></svg>
                </button>
              </nav>
            }
          }
        } @else {
          <div aria-busy="true" data-testid="cargando-ranking" class="flex flex-col gap-2">
            <p class="sr-only">Cargando ranking de platos</p>
            @for (n of [1, 2, 3, 4]; track n) {
              <div class="shimmer h-14 rounded-xl bg-esqueleto" aria-hidden="true"></div>
            }
          </div>
        }
      </section>
    }
  `,
})
export class ReportesPage {
  private readonly hora = inject(HoraServidor);

  protected readonly pestana = signal<PestanaReporte>('ventas');
  protected readonly filtrosCategoria = FILTROS_CATEGORIA_VENTA;
  protected readonly filtroCategoria = signal<FiltroCategoriaVenta>('TODOS');

  protected readonly hoyLima = computed(() => fechaOperativaLima(this.hora.ahora()));
  protected readonly mesActualLima = computed(() => mesOperativoLima(this.hora.ahora()));

  protected readonly fechaDia = signal(fechaOperativaLima(this.hora.ahora()));
  protected readonly mesGanancia = signal(mesOperativoLima(this.hora.ahora()));
  protected readonly rankingDesde = signal('');
  protected readonly rankingHasta = signal('');
  protected readonly rankingPagina = signal(0);

  protected readonly ventasRes = httpResource(
    () => (this.pestana() === 'ventas' ? rutaVentasDia(this.fechaDia()) : undefined),
    { parse: leerVentasDia },
  );

  protected readonly gananciaRes = httpResource(
    () => (this.pestana() === 'ganancia' ? rutaGananciaMes(this.mesGanancia()) : undefined),
    { parse: leerGananciaMes },
  );

  protected readonly rankingRes = httpResource(
    () =>
      this.pestana() === 'ranking'
        ? rutaRanking(
            this.rankingDesde(),
            this.rankingHasta(),
            this.rankingPagina(),
            TAMANO_PAGINA_RANKING,
          )
        : undefined,
    { parse: leerRanking },
  );

  protected readonly ventasData = computed<VentasDia | undefined>(() =>
    this.ventasRes.hasValue() ? this.ventasRes.value() : undefined,
  );
  protected readonly gananciaData = computed<GananciaMes | undefined>(() =>
    this.gananciaRes.hasValue() ? this.gananciaRes.value() : undefined,
  );
  protected readonly rankingData = computed<RankingPlatos | undefined>(() =>
    this.rankingRes.hasValue() ? this.rankingRes.value() : undefined,
  );

  protected readonly productosFiltrados = computed<readonly ProductoVendidoDia[]>(() => {
    const lista = this.ventasData()?.porProducto ?? [];
    const cat = this.filtroCategoria();
    return cat === 'TODOS' ? lista : lista.filter((p) => p.categoria === cat);
  });

  protected readonly maxPorcionesRanking = computed<number>(() => {
    const platos = this.rankingData()?.platos ?? [];
    return platos.reduce((max, p) => (p.cantidad > max ? p.cantidad : max), 1);
  });

  protected restanteRanking(cantidad: number): number {
    return Math.max(0, this.maxPorcionesRanking() - cantidad);
  }

  protected cambiarFechaDia(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (valor) {
      this.fechaDia.set(valor);
    }
  }

  protected cambiarMesGanancia(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (valor) {
      this.mesGanancia.set(valor);
    }
  }

  protected cambiarRankingDesde(evento: Event): void {
    this.rankingDesde.set((evento.target as HTMLInputElement).value);
    this.rankingPagina.set(0);
  }

  protected cambiarRankingHasta(evento: Event): void {
    this.rankingHasta.set((evento.target as HTMLInputElement).value);
    this.rankingPagina.set(0);
  }

  protected limpiarRango(): void {
    this.rankingDesde.set('');
    this.rankingHasta.set('');
    this.rankingPagina.set(0);
  }

  protected irPagina(nueva: number): void {
    this.rankingPagina.set(Math.max(0, nueva));
  }

  protected recargarActual(): void {
    switch (this.pestana()) {
      case 'ventas':
        this.ventasRes.reload();
        break;
      case 'ganancia':
        this.gananciaRes.reload();
        break;
      case 'ranking':
        this.rankingRes.reload();
        break;
    }
  }

  protected categoriaTexto(categoria: CategoriaVenta): string {
    return etiquetaCategoriaVenta(categoria);
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }
}
