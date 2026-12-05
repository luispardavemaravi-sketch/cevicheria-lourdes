package pe.cevicherialourdes.cocina.infrastructure.adapter.in.web;

import java.time.Instant;
import java.util.List;

import pe.cevicherialourdes.cocina.domain.model.ComandaEnCola;

/**
 * HU-14. {@code mesa} o {@code cliente} (el otro se omite). {@code minutosEspera} se cuenta desde {@code llegoEn}:
 * al registrarse (mesa) o al pagarse (para llevar, RN-03).
 */
public record ComandaEnColaResponse(Long pedidoId, Long cuentaId, Integer mesa, String cliente, Instant llegoEn,
                                    long minutosEspera, List<ItemResponse> items) {

    /** {@code nota} se omite si no hay; {@code sin}: ["Cebolla"] = "sin cebolla". */
    public record ItemResponse(Long detalleId, String descripcion, int cantidad, String nota, List<String> sin) {
    }

    static ComandaEnColaResponse de(ComandaEnCola enCola) {
        var c = enCola.comanda();
        return new ComandaEnColaResponse(c.pedidoId(), c.cuentaId(), c.mesa(), c.cliente(), c.llegoEn(),
                enCola.minutosEspera(), c.items().stream()
                        .map(i -> new ItemResponse(i.detalleId(), i.descripcion(), i.cantidad(), i.nota(), i.sin()))
                        .toList());
    }
}
