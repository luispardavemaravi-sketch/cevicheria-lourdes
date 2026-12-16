import type { MensajePorTopico, Topico } from './contrato-ws';

const ESTADO_MESA = { LIBRE: 'libre', OCUPADA: 'ocupada', PEDIDO_LISTO: 'pedido listo' } as const;

const PEDIDO_LISTO = {
  PEDIDO_LISTO: 'pedido listo',
  PEDIDO_LISTO_DESHECHO: 'pedido listo deshecho',
  PEDIDO_ENTREGADO: 'pedido entregado',
  PEDIDO_ANULADO: 'pedido anulado',
} as const;

function destino(m: { mesa?: number; cliente?: string }): string {
  if (m.mesa !== undefined && m.mesa !== null) {
    return `Mesa ${m.mesa}`;
  }
  return m.cliente ? `Para llevar de ${m.cliente}` : 'Para llevar';
}

/**
 * Frase corta para la region aria-live del panel (regla 11: comandas y avisos nuevos se anuncian). Sin montos ni
 * datos de mas: lo que diria un companero en voz alta.
 */
export function anunciar<T extends Topico>(topico: T, mensaje: MensajePorTopico[T]): string {
  const m = mensaje as MensajePorTopico[Topico];
  switch (topico) {
    case '/topic/mesas': {
      const mesa = m as MensajePorTopico['/topic/mesas'];
      return `Mesa ${mesa.mesa}: ${ESTADO_MESA[mesa.estado]}`;
    }
    case '/topic/pedidos-listos': {
      const aviso = m as MensajePorTopico['/topic/pedidos-listos'];
      return `${destino(aviso)}: ${PEDIDO_LISTO[aviso.tipo]}`;
    }
    case '/topic/avisos': {
      const aviso = m as MensajePorTopico['/topic/avisos'];
      const urgente = aviso.prioridad === 'URGENTE' ? ' urgente' : '';
      return `Insumo ${aviso.insumo}${urgente}: ${aviso.estado.toLowerCase()}`;
    }
    default: {
      const cocina = m as MensajePorTopico['/topic/cocina'];
      if (!('tipo' in cocina) || cocina.tipo === undefined) {
        return `Nueva comanda: ${destino(cocina)}`;
      }
      switch (cocina.tipo) {
        case 'PEDIDO_ANULADO':
          return `${destino(cocina)}: pedido anulado`;
        case 'ITEM_ANULADO':
          return `${destino(cocina)}: plato anulado`;
        case 'PRODUCTO_AGOTADO':
          return `${cocina.nombre}: agotado`;
        case 'MESA_CAMBIADA':
          return `Mesa ${cocina.mesaOrigen} cambió a Mesa ${cocina.mesaDestino}`;
        default:
          return `${cocina.nombre}: disponible`;
      }
    }
  }
}
