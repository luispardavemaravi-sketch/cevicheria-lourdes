package pe.cevicherialourdes.pedidos.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;

/** HU-11: estado de las 14 mesas (LIBRE, OCUPADA, PEDIDO_LISTO), ordenadas por numero. */
public interface ConsultarMesasUseCase {

    List<SituacionMesa> mesas();
}
