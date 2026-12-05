package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;

/** La implementacion entrega la comanda a la pantalla de cocina solo despues del commit (regla 10). */
public interface NotificadorCocina {

    void comandaRegistrada(ComandaRegistrada comanda);
}
