package pe.cevicherialourdes.carta.domain.port.out;

import pe.cevicherialourdes.carta.domain.model.DisponibilidadCambiada;

/** La implementacion publica en /topic/cocina solo despues del commit (regla 10). */
public interface NotificadorCarta {

    void disponibilidadCambiada(DisponibilidadCambiada evento);
}
