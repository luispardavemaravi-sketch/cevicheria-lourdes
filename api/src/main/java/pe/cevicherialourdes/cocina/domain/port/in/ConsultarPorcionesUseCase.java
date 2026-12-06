package pe.cevicherialourdes.cocina.domain.port.in;

import pe.cevicherialourdes.cocina.domain.model.PorcionesDelDia;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** HU-17: porciones vendidas y pendientes del dia por plato. */
public interface ConsultarPorcionesUseCase {

    /** Dia operativo de hoy en Lima (RN-14). Platos con mas pendientes primero. */
    PorcionesDelDia delDia(Paginacion paginacion);
}
