package pe.cevicherialourdes.carta.application.usecase;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.carta.domain.model.DisponibilidadCambiada;
import pe.cevicherialourdes.carta.domain.model.Producto;
import pe.cevicherialourdes.carta.domain.port.in.CambiarDisponibilidadUseCase;
import pe.cevicherialourdes.carta.domain.port.out.NotificadorCarta;
import pe.cevicherialourdes.carta.domain.port.out.ProductoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

/** Marcar lo que ya esta asi responde 200 sin guardar ni publicar (idempotente). */
@Service
public class CambiarDisponibilidadService implements CambiarDisponibilidadUseCase {

    private static final Logger log = LoggerFactory.getLogger(CambiarDisponibilidadService.class);

    private final ProductoRepositorio productos;
    private final NotificadorCarta notificador;
    private final Clock clock;

    public CambiarDisponibilidadService(ProductoRepositorio productos, NotificadorCarta notificador, Clock clock) {
        this.productos = productos;
        this.notificador = notificador;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Producto cambiar(Long productoId, boolean disponible) {
        Producto producto = productos.buscarPorId(productoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("PRODUCTO_NO_ENCONTRADO",
                        "El producto " + productoId + " no existe"));
        if (!producto.cambiarDisponibilidad(disponible)) {
            return producto;
        }
        Producto guardado = productos.guardar(producto);
        notificador.disponibilidadCambiada(new DisponibilidadCambiada(guardado.getId(), guardado.getNombre(),
                disponible, clock.instant()));
        log.info("Producto {} marcado {}", productoId, disponible ? "disponible" : "agotado");
        return guardado;
    }
}
