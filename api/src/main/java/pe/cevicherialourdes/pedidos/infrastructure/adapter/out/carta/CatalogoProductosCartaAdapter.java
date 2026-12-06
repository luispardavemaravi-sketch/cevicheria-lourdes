package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.carta;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.carta.domain.model.Acompanamiento;
import pe.cevicherialourdes.carta.domain.model.Categoria;
import pe.cevicherialourdes.carta.domain.model.Presentacion;
import pe.cevicherialourdes.carta.domain.model.Producto;
import pe.cevicherialourdes.carta.domain.port.in.ConsultarProductosUseCase;
import pe.cevicherialourdes.pedidos.domain.model.ProductoVendible;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.LineaSolicitada;
import pe.cevicherialourdes.pedidos.domain.port.out.CatalogoProductos;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Capa anticorrupcion: traduce el {@code Producto} de carta al {@link ProductoVendible} de pedidos.
 * El precio lo resuelve {@link Producto#precioPara} (la regla de HU-04 vive en el dominio de carta, no aqui).
 * Una sola consulta para todas las lineas.
 */
@Component
class CatalogoProductosCartaAdapter implements CatalogoProductos {

    private final ConsultarProductosUseCase carta;

    CatalogoProductosCartaAdapter(ConsultarProductosUseCase carta) {
        this.carta = carta;
    }

    @Override
    public List<Optional<ProductoVendible>> cotizar(List<LineaSolicitada> lineas) {
        Set<Long> ids = lineas.stream().map(LineaSolicitada::productoId).collect(Collectors.toSet());
        Map<Long, Producto> porId = carta.buscarPorIds(ids).stream()
                .collect(Collectors.toMap(Producto::getId, Function.identity()));
        return lineas.stream()
                .map(linea -> Optional.ofNullable(porId.get(linea.productoId())).map(p -> vendible(p, linea)))
                .toList();
    }

    @Override
    public Optional<ProductoVendible> taper() {
        return carta.buscarTaper().map(p -> vendible(p, new LineaSolicitada(p.getId(), null, 1)));
    }

    private static ProductoVendible vendible(Producto producto, LineaSolicitada linea) {
        Dinero precio = producto.precioPara(linea.presentacionId());
        return new ProductoVendible(producto.getId(), linea.presentacionId(), descripcion(producto, linea), precio,
                producto.isRequiereCocina(), producto.getCategoria() == Categoria.TAPER,
                producto.isActivo() && producto.isDisponible(),
                producto.getAcompanamientos().stream()
                        .collect(Collectors.toMap(Acompanamiento::id, Acompanamiento::nombre)));
    }

    private static String descripcion(Producto producto, LineaSolicitada linea) {
        if (linea.presentacionId() == null) {
            return producto.getNombre();
        }
        return producto.getPresentaciones().stream()
                .filter(p -> linea.presentacionId().equals(p.getId()))
                .map(Presentacion::getNombre)
                .findFirst()
                .map(nombre -> producto.getNombre() + " " + nombre)
                .orElse(producto.getNombre());
    }
}
