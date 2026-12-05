package pe.cevicherialourdes.avisos.domain.model;

/** Evento para la pantalla de cocina ({@code /topic/avisos}); se publica despues del commit. */
public record AvisoPublicado(AvisoInsumo aviso) {
}
