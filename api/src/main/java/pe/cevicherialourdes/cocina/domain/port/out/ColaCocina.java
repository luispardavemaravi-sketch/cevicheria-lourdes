package pe.cevicherialourdes.cocina.domain.port.out;

import pe.cevicherialourdes.cocina.domain.model.ComandaPendiente;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** Modelo de lectura de la cola. Las implementaciones no deben hacer N+1: consultas fijas por pagina. */
public interface ColaCocina {

    /**
     * Pedidos PENDIENTE que ya estan en cocina: los de mesa siempre; los para llevar solo si su cuenta esta
     * PAGADA (RN-03). Ordenados por llegada a la cola y luego por id.
     */
    Pagina<ComandaPendiente> pendientes(Paginacion paginacion);
}
