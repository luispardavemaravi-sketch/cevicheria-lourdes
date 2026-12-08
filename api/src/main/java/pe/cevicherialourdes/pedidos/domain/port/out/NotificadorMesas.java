package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;

/** /topic/mesas (MOZO, ADMIN). El adaptador publica despues del commit (regla 10). */
public interface NotificadorMesas {

    void estadoCambiado(MesaEstadoCambiado evento);
}
