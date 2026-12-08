package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class ConsultarMesasServiceTest {

    private final TableroMesas tablero = mock(TableroMesas.class);
    private final ConsultarMesasService service = new ConsultarMesasService(tablero);

    @Test
    void devuelveLoQueLeeElTablero_conSuEstado() {
        when(tablero.todas()).thenReturn(List.of(
                SituacionMesa.libre(new NumeroMesa(1)),
                SituacionMesa.ocupada(new NumeroMesa(2), 7L, Dinero.de("20.00"), Instant.EPOCH, 0),
                SituacionMesa.ocupada(new NumeroMesa(3), 8L, Dinero.de("45.50"), Instant.EPOCH, 2)));

        List<SituacionMesa> mesas = service.mesas();

        assertThat(mesas).extracting(SituacionMesa::estado)
                .containsExactly(EstadoMesa.LIBRE, EstadoMesa.OCUPADA, EstadoMesa.PEDIDO_LISTO);
        verify(tablero).todas();
    }
}
