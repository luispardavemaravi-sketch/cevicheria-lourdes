package pe.cevicherialourdes.cocina.domain.model;

/** HU-14: comanda pendiente con los minutos que lleva esperando, calculados con el Clock del negocio. */
public record ComandaEnCola(ComandaPendiente comanda, long minutosEspera) {
}
