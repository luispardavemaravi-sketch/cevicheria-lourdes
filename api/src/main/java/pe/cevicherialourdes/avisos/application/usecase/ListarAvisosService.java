package pe.cevicherialourdes.avisos.application.usecase;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.port.in.ListarAvisosUseCase;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class ListarAvisosService implements ListarAvisosUseCase {

    private final AvisoRepositorio avisos;

    public ListarAvisosService(AvisoRepositorio avisos) {
        this.avisos = avisos;
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<AvisoInsumo> listar(boolean soloActivos, Paginacion paginacion) {
        return avisos.buscar(soloActivos, paginacion);
    }
}
