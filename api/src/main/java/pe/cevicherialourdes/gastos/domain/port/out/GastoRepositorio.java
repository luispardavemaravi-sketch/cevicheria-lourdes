package pe.cevicherialourdes.gastos.domain.port.out;

import pe.cevicherialourdes.gastos.domain.model.Gasto;

public interface GastoRepositorio {

    Gasto guardar(Gasto nuevo);
}
