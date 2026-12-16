package pe.cevicherialourdes.pedidos.domain.port.in;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;

/** HU-34: trasladar una cuenta ABIERTA de MESA a otra mesa libre (1..14). */
public interface CambiarMesaUseCase {

    CuentaCambiadaDeMesa cambiar(Long cuentaId, NumeroMesa mesaDestino);

    record CuentaCambiadaDeMesa(Cuenta cuenta, int mesaOrigen, int mesaDestino) {
    }
}
