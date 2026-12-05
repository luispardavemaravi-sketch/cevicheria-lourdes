package pe.cevicherialourdes.caja.domain.port.out;

import java.time.LocalDate;
import java.util.Optional;

import pe.cevicherialourdes.caja.domain.model.Caja;

public interface CajaRepositorio {

    Optional<Caja> buscarPorFecha(LocalDate fecha);

    /**
     * Para cobrar (HU-19): bloqueo compartido de la fila hasta el commit. Varios cobros a la vez no se esperan
     * entre si, pero el cierre (que pide bloqueo exclusivo) espera a que terminen, y un cobro que llega durante el
     * cierre espera y ve la caja ya CERRADA. Asi ningun pago queda fuera del arqueo.
     */
    Optional<Caja> buscarPorFechaParaCobrar(LocalDate fecha);

    /** Para cerrar (HU-21): bloqueo exclusivo de la fila hasta el commit. */
    Optional<Caja> buscarParaCerrar(Long id);

    /**
     * Inserta una caja nueva.
     *
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException 409 CAJA_YA_ABIERTA si otra
     *         solicitud abrio la del mismo dia al mismo tiempo (indice unico por fecha)
     */
    Caja guardarNueva(Caja caja);

    /** Guarda el arqueo de una caja leida con {@link #buscarParaCerrar}. */
    Caja guardarCierre(Caja caja);
}
