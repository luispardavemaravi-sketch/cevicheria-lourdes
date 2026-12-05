package pe.cevicherialourdes.caja.domain.port.out;

import pe.cevicherialourdes.caja.domain.model.Pago;

public interface PagoRepositorio {

    Pago guardar(Pago pago);
}
