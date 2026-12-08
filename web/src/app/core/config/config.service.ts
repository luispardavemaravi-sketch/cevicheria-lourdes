import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CONFIG_POR_DEFECTO, validarConfig, type ConfigOperacion } from './config-operacion';

export type OrigenConfig = 'archivo' | 'por-defecto';

/**
 * Carga /config.json una vez, al arrancar (provideAppInitializer en app.config.ts).
 * Si falla o no es valido, la app sigue con los valores por defecto: unos umbrales de cocina
 * ligeramente distintos no justifican dejar a los mozos sin sistema.
 */
@Injectable({ providedIn: 'root' })
export class ConfigService {
  private readonly http = inject(HttpClient);
  private readonly estado = signal<{ config: ConfigOperacion; origen: OrigenConfig }>({
    config: CONFIG_POR_DEFECTO,
    origen: 'por-defecto',
  });

  readonly config = computed(() => this.estado().config);
  /** 'por-defecto' indica que /config.json no se pudo usar. */
  readonly origen = computed(() => this.estado().origen);

  async cargar(): Promise<void> {
    try {
      const json = await firstValueFrom(
        this.http.get<unknown>('/config.json', { headers: { 'Cache-Control': 'no-cache' } }),
      );
      const config = validarConfig(json);
      if (config) {
        this.estado.set({ config, origen: 'archivo' });
      }
    } catch {
      // Sin /config.json se usan los valores por defecto (ver comentario de la clase).
    }
  }
}
