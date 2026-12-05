package pe.cevicherialourdes.avisos.domain.port.out;

import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;

/** La implementacion publica solo despues del commit (regla 10). */
public interface NotificadorAvisos {

    void publicar(AvisoPublicado evento);
}
