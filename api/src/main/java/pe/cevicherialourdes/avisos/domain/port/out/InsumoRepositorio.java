package pe.cevicherialourdes.avisos.domain.port.out;

import java.util.Optional;

import pe.cevicherialourdes.avisos.domain.model.Insumo;

public interface InsumoRepositorio {

    Optional<Insumo> buscarPorId(Long id);
}
