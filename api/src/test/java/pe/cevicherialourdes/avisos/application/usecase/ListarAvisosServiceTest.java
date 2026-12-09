package pe.cevicherialourdes.avisos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@ExtendWith(MockitoExtension.class)
class ListarAvisosServiceTest {

    @Mock AvisoRepositorio avisos;
    @InjectMocks ListarAvisosService servicio;

    @Test
    void delegaAlRepositorioConFiltroYPaginacion() {
        var aviso = AvisoInsumo.reconstituir(70L, 4L, "Cebolla", 2L, Prioridad.URGENTE, EstadoAviso.PENDIENTE,
                Instant.parse("2026-12-08T15:00:00Z"), null, null);
        var paginacion = new Paginacion(0, 50);
        var esperada = new Pagina<>(List.of(aviso), 0, 50, 1);
        when(avisos.buscar(true, paginacion)).thenReturn(esperada);

        var resultado = servicio.listar(true, paginacion);

        assertThat(resultado).isSameAs(esperada);
        verify(avisos).buscar(true, paginacion);
    }
}
