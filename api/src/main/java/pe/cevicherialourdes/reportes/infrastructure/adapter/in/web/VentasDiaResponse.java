package pe.cevicherialourdes.reportes.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import pe.cevicherialourdes.reportes.domain.model.VentaProducto;
import pe.cevicherialourdes.reportes.domain.model.Ventas;
import pe.cevicherialourdes.reportes.domain.model.VentasDelDia;

/**
 * HU-24. {@code porMetodo}: EFECTIVO y YAPE siempre presentes. {@code porProducto}: platos, bebidas y taper; la suma
 * de sus importes es {@code total}.
 */
public record VentasDiaResponse(LocalDate fecha, BigDecimal total, Map<String, BigDecimal> porMetodo,
                                Cuentas cuentas, Pedidos pedidos, List<Producto> porProducto) {

    public record Cuentas(long mesa, long paraLlevar) {
    }

    public record Pedidos(long mesa, long paraLlevar) {
    }

    public record Producto(Long productoId, Long presentacionId, String descripcion, String categoria, long cantidad,
                           BigDecimal importe) {

        static Producto de(VentaProducto v) {
            return new Producto(v.productoId(), v.presentacionId(), v.descripcion(), v.categoria(), v.cantidad(),
                    v.importe().monto());
        }
    }

    static VentasDiaResponse de(VentasDelDia d) {
        Ventas v = d.ventas();
        Map<String, BigDecimal> porMetodo = new LinkedHashMap<>();
        v.porMetodo().forEach((metodo, monto) -> porMetodo.put(metodo.name(), monto.monto()));
        return new VentasDiaResponse(d.fecha(), v.total().monto(), porMetodo,
                new Cuentas(v.cuentasMesa(), v.cuentasParaLlevar()), new Pedidos(v.pedidosMesa(), v.pedidosParaLlevar()),
                v.porProducto().stream().map(Producto::de).toList());
    }
}
