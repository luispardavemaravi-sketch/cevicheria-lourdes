package pe.cevicherialourdes.carta.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.carta.domain.model.Categoria;
import pe.cevicherialourdes.carta.domain.model.DisponibilidadCambiada;
import pe.cevicherialourdes.carta.domain.model.Producto;
import pe.cevicherialourdes.carta.domain.port.out.NotificadorCarta;
import pe.cevicherialourdes.carta.domain.port.out.ProductoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class CambiarDisponibilidadServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Mock ProductoRepositorio productos;
    @Mock NotificadorCarta notificador;

    private CambiarDisponibilidadService servicio() {
        return new CambiarDisponibilidadService(productos, notificador, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private static Producto ceviche(boolean disponible, boolean activo) {
        return Producto.reconstituir(1L, "Ceviche de pescado", Categoria.PLATO, Dinero.de("15"), true, disponible,
                activo, List.of(), List.of());
    }

    @Test
    void agotar_guardaYLuegoNotifica_hu06() {
        when(productos.buscarPorId(1L)).thenReturn(Optional.of(ceviche(true, true)));
        when(productos.guardar(any())).thenAnswer(i -> i.getArgument(0));

        Producto r = servicio().cambiar(1L, false);

        assertThat(r.isDisponible()).isFalse();
        InOrder orden = Mockito.inOrder(productos, notificador);
        orden.verify(productos).guardar(any());
        orden.verify(notificador).disponibilidadCambiada(
                new DisponibilidadCambiada(1L, "Ceviche de pescado", false, AHORA));
    }

    @Test
    void sinCambio_noGuardaNiNotifica() {
        when(productos.buscarPorId(1L)).thenReturn(Optional.of(ceviche(false, true)));

        assertThat(servicio().cambiar(1L, false).isDisponible()).isFalse();
        verify(productos, never()).guardar(any());
        verifyNoInteractions(notificador);
    }

    @Test
    void inexistente_404_e_inactivo_409() {
        when(productos.buscarPorId(9L)).thenReturn(Optional.empty());
        when(productos.buscarPorId(1L)).thenReturn(Optional.of(ceviche(true, false)));

        assertThatThrownBy(() -> servicio().cambiar(9L, false))
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_NO_ENCONTRADO");
        assertThatThrownBy(() -> servicio().cambiar(1L, false))
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_INACTIVO");
        verify(productos, never()).guardar(any());
        verifyNoInteractions(notificador);
    }
}
