package pe.cevicherialourdes.pedidos.application.usecase;

import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;

/**
 * HU-16: anuncia en {@code /topic/mesas} el estado de una mesa solo cuando cambia. Para los cambios que dependen de
 * otros pedidos de la cuenta (listo, deshacer, entregar) lee el estado antes y despues con {@link TableroMesas}
 * (dentro de la misma transaccion, ya con lo escrito); los cambios seguros (abrir, pagar, anular) se anuncian
 * directo con {@link #anunciar}.
 */
final class SeguimientoMesa {

    private final TableroMesas tablero;
    private final NotificadorMesas notificador;

    SeguimientoMesa(TableroMesas tablero, NotificadorMesas notificador) {
        this.tablero = tablero;
        this.notificador = notificador;
    }

    EstadoMesa estado(NumeroMesa mesa) {
        return tablero.deMesa(mesa).estado();
    }

    void anunciarSiCambio(NumeroMesa mesa, EstadoMesa antes) {
        EstadoMesa despues = estado(mesa);
        if (despues != antes) {
            anunciar(mesa, despues);
        }
    }

    void anunciar(NumeroMesa mesa, EstadoMesa estado) {
        notificador.estadoCambiado(new MesaEstadoCambiado(mesa.valor(), estado));
    }
}
