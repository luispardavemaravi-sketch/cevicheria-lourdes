package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;

public interface CuentaRepositorio {

    boolean existeAbiertaEnMesa(NumeroMesa mesa);

    /**
     * Guarda y sincroniza con la base en el acto. Si otra cuenta abierta gano la mesa en paralelo, el indice
     * unico de V1 lo detecta y se lanza 409 MESA_OCUPADA (RN-13).
     */
    Cuenta guardar(Cuenta cuenta);
}
