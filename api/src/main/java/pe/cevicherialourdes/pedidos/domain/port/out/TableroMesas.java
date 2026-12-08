package pe.cevicherialourdes.pedidos.domain.port.out;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;

/**
 * HU-11: modelo de lectura del salon. La implementacion debe resolverlo en UNA consulta (sin N+1): las mesas son
 * pocas y fijas (RN-13), pero la pantalla del mozo la refresca seguido.
 */
public interface TableroMesas {

    /** Todas las mesas del local, de la 1 a la 14, cada una con su cuenta ABIERTA si tiene. */
    List<SituacionMesa> todas();

    /** HU-16: una sola mesa, con lo ya escrito en la transaccion en curso. */
    SituacionMesa deMesa(NumeroMesa mesa);
}
