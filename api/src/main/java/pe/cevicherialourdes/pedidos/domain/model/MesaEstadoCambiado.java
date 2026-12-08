package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Objects;

/**
 * Evento (HU-16): la mesa paso a otro estado (HU-11). Unico evento de {@code /topic/mesas}: al abrir la cuenta
 * (OCUPADA), al quedar un pedido listo (PEDIDO_LISTO), al entregarlo o deshacer el listo (OCUPADA o PEDIDO_LISTO) y al
 * pagar o anular la cuenta (LIBRE). Lleva el estado resultante; se publica solo si cambio.
 */
public record MesaEstadoCambiado(int mesa, EstadoMesa estado) {

    public MesaEstadoCambiado {
        new NumeroMesa(mesa);
        Objects.requireNonNull(estado, "estado");
    }
}
