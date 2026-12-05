package pe.cevicherialourdes.caja.domain.port.out;

import java.time.LocalDate;
import java.util.Optional;

import pe.cevicherialourdes.caja.domain.model.Caja;

public interface CajaRepositorio {

    Optional<Caja> buscarPorFecha(LocalDate fecha);

    /**
     * Inserta una caja nueva.
     *
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException 409 CAJA_YA_ABIERTA si otra
     *         solicitud abrio la del mismo dia al mismo tiempo (indice unico por fecha)
     */
    Caja guardarNueva(Caja caja);
}
