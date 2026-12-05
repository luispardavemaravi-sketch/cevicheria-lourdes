package pe.cevicherialourdes.avisos.domain.model;

/** HU-30: un elemento de la lista que envia ADMIN. {@code id} null = insumo nuevo. */
public record InsumoSolicitado(Long id, String nombre, boolean activo) {
}
