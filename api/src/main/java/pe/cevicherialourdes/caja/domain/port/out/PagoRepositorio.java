package pe.cevicherialourdes.caja.domain.port.out;

import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;

public interface PagoRepositorio {

    Pago guardar(Pago pago);

    /** Suma de los montos cobrados en la caja, por metodo (HU-21). */
    VentasPorMetodo ventasDeCaja(Long cajaId);
}
