package pe.cevicherialourdes.pedidos.application.usecase;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarMesasUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;

@Service
public class ConsultarMesasService implements ConsultarMesasUseCase {

    private final TableroMesas tablero;

    public ConsultarMesasService(TableroMesas tablero) {
        this.tablero = tablero;
    }

    /** Sin paginar: son 14 filas fijas (tabla {@code mesa}, RN-13), no un listado que crezca. */
    @Override
    @Transactional(readOnly = true)
    public List<SituacionMesa> mesas() {
        return tablero.todas();
    }
}
