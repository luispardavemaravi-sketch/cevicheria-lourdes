package pe.cevicherialourdes.pedidos.domain.port.out;

import java.util.Optional;

import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;

public interface CuentaRepositorio {

    boolean existeAbiertaEnMesa(NumeroMesa mesa);

    /** ABIERTAS de cualquier dia, por antiguedad (abierta_en, id). */
    Pagina<Cuenta> abiertas(Paginacion paginacion);

    Optional<Cuenta> buscarPorId(Long id);

    /** B-02: por antiguedad (abierta_en, id); cada filtro null (o false) no filtra. */
    Pagina<Cuenta> buscar(FiltroCuentas filtro, Paginacion paginacion);

    /**
     * Guarda y sincroniza con la base en el acto. Si otra cuenta abierta gano la mesa en paralelo, el indice
     * unico de V1 lo detecta y se lanza 409 MESA_OCUPADA (RN-13).
     */
    Cuenta guardar(Cuenta cuenta);
}
