package pe.cevicherialourdes.caja.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo que caja necesita de una cuenta para cobrarla. {@code version} es la que se leyo: la cuenta se marca pagada
 * solo si no cambio desde entonces (regla 11).
 *
 * @param mesa    null en para llevar
 * @param cliente null en mesa
 */
public record CuentaPorCobrar(Long id, Integer mesa, String cliente, Dinero total, Long version) {

    public CuentaPorCobrar {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(total, "total");
    }
}
