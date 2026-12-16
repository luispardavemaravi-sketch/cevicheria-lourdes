package pe.cevicherialourdes.caja.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.ModalidadCobro;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-19 / HU-20. 409 CAJA_NO_ABIERTA (RN-11), 404 CUENTA_NO_ENCONTRADA, 409 CUENTA_PAGADA (RN-09), 409
 * CONFLICTO_CONCURRENTE (otro cobro a la vez, regla 11), 422 EFECTIVO_INSUFICIENTE / RECIBIDO_REQUERIDO /
 * RECIBIDO_SOLO_EFECTIVO / NRO_OPERACION_SOLO_YAPE / NRO_OPERACION_INVALIDO / MONTO_MIXTO_INVALIDO /
 * SUMA_PAGOS_NO_COINCIDE / MONTO_SOLO_EN_MIXTO.
 */
public interface CobrarCuentaUseCase {

    /**
     * Cobro simple (EFECTIVO o YAPE) o MIXTO (EFECTIVO + YAPE, RN-07 y RN-08).
     */
    CobroRegistrado cobrar(Long cuentaId, ModalidadCobro modalidad, Dinero recibido, String nroOperacion,
                           Dinero montoEfectivo, Dinero montoYape, Long cobradoPor);

    /** Atajo compatible para cobros simples (EFECTIVO o YAPE). */
    default CobroRegistrado cobrar(Long cuentaId, MetodoPago metodo, Dinero recibido, String nroOperacion,
                                   Long cobradoPor) {
        return cobrar(cuentaId, ModalidadCobro.valueOf(metodo.name()), recibido, nroOperacion, null, null, cobradoPor);
    }

    record CobroRegistrado(List<Pago> pagos, ModalidadCobro modalidad, CuentaPorCobrar cuenta) {

        public CobroRegistrado(Pago pago, CuentaPorCobrar cuenta) {
            this(List.of(pago), ModalidadCobro.valueOf(pago.getMetodo().name()), cuenta);
        }

        /** Primer pago registrado (el unico en cobro simple; la parte en efectivo en MIXTO). */
        public Pago pago() {
            return pagos.getFirst();
        }

        /** 0.00 en YAPE puro; vuelto del efectivo en EFECTIVO o MIXTO. */
        public Dinero vuelto() {
            return pagos.stream()
                    .filter(p -> p.getMetodo() == MetodoPago.EFECTIVO && p.getVuelto() != null)
                    .map(Pago::getVuelto)
                    .findFirst()
                    .orElse(Dinero.CERO);
        }
    }
}
