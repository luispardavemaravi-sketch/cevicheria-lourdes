package pe.cevicherialourdes.cocina.domain.port.out;

import java.time.Instant;

import pe.cevicherialourdes.cocina.domain.model.PorcionesPlato;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * Modelo de lectura de porciones. Cuenta lo que llego a cocina en [desde, hasta): de mesa al pedirse, para llevar
 * al pagarse (RN-03). Sin lineas anuladas (RN-10), ni pedidos ANULADO, ni cuentas ANULADA (RN-20), ni bebidas o
 * taper (RN-06).
 */
public interface PorcionesCocina {

    /** Por plato, con mas pendientes primero y luego por nombre. */
    Pagina<PorcionesPlato> porPlato(Instant desde, Instant hasta, Paginacion paginacion);

    /** Totales de todos los platos (no solo de la pagina). */
    Totales totales(Instant desde, Instant hasta);

    record Totales(long vendidas, long pendientes) {
    }
}
