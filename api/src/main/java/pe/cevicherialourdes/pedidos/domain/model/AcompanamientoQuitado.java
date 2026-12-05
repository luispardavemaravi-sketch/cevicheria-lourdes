package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Objects;

/** HU-09: guarnicion que el cliente no quiere ("sin cebolla"). No cambia el precio (RN-01). */
public record AcompanamientoQuitado(Long id, String nombre) {

    public AcompanamientoQuitado {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(nombre, "nombre");
    }
}
