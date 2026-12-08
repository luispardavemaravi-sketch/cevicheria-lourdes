package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-11: una mesa con su cuenta ABIERTA, si tiene (RN-13: como mucho una).
 *
 * @param cuentaId       null si la mesa esta libre
 * @param total          total de la cuenta abierta; null si esta libre
 * @param abiertaEn      cuando se abrio la cuenta; null si esta libre
 * @param pedidosListos  pedidos LISTO de la cuenta que aun no se entregan; 0 si esta libre
 */
public record SituacionMesa(NumeroMesa mesa, Long cuentaId, Dinero total, Instant abiertaEn, int pedidosListos) {

    public SituacionMesa {
        Objects.requireNonNull(mesa, "mesa");
        if (pedidosListos < 0) {
            throw new IllegalArgumentException("pedidosListos no puede ser negativo");
        }
        if (cuentaId == null && (total != null || abiertaEn != null || pedidosListos > 0)) {
            throw new IllegalArgumentException("Una mesa libre no tiene cuenta, total ni pedidos");
        }
        if (cuentaId != null) {
            Objects.requireNonNull(total, "total");
            Objects.requireNonNull(abiertaEn, "abiertaEn");
        }
    }

    public static SituacionMesa libre(NumeroMesa mesa) {
        return new SituacionMesa(mesa, null, null, null, 0);
    }

    public static SituacionMesa ocupada(NumeroMesa mesa, Long cuentaId, Dinero total, Instant abiertaEn,
                                        int pedidosListos) {
        return new SituacionMesa(mesa, Objects.requireNonNull(cuentaId, "cuentaId"), total, abiertaEn, pedidosListos);
    }

    /** PEDIDO_LISTO pesa mas que OCUPADA: es lo que el mozo tiene que atender primero. */
    public EstadoMesa estado() {
        if (cuentaId == null) {
            return EstadoMesa.LIBRE;
        }
        return pedidosListos > 0 ? EstadoMesa.PEDIDO_LISTO : EstadoMesa.OCUPADA;
    }
}
