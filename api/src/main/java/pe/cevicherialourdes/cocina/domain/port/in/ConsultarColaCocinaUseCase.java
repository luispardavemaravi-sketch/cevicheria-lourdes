package pe.cevicherialourdes.cocina.domain.port.in;

import pe.cevicherialourdes.cocina.domain.model.ComandaEnCola;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** HU-14: pedidos PENDIENTE en orden de llegada a la cola, con minutos de espera. */
public interface ConsultarColaCocinaUseCase {

    Pagina<ComandaEnCola> cola(Paginacion paginacion);
}
