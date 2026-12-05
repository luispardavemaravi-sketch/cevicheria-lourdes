package pe.cevicherialourdes.avisos.application.usecase;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.InsumoSolicitado;
import pe.cevicherialourdes.avisos.domain.model.ListaDeInsumos;
import pe.cevicherialourdes.avisos.domain.port.in.GestionarInsumosUseCase;
import pe.cevicherialourdes.avisos.domain.port.out.InsumoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class GestionarInsumosService implements GestionarInsumosUseCase {

    private static final Logger log = LoggerFactory.getLogger(GestionarInsumosService.class);

    private final InsumoRepositorio insumos;

    public GestionarInsumosService(InsumoRepositorio insumos) {
        this.insumos = insumos;
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<Insumo> listar(boolean incluirInactivos, Paginacion paginacion) {
        return insumos.listar(incluirInactivos, paginacion);
    }

    @Override
    @Transactional
    public List<Insumo> reemplazar(List<InsumoSolicitado> solicitados) {
        List<Insumo> nuevos = ListaDeInsumos.reemplazar(insumos.todos(), solicitados);
        List<Insumo> guardados = insumos.guardarTodos(nuevos);
        log.info("Lista de insumos actualizada: {} insumos, {} activos", guardados.size(),
                guardados.stream().filter(Insumo::isActivo).count());
        return guardados;
    }
}
