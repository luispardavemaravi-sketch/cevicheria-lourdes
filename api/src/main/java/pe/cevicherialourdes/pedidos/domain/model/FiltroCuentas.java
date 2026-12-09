package pe.cevicherialourdes.pedidos.domain.model;

/** B-02. Cada filtro null (o false) no filtra. {@code conPedidoListo}: con al menos un pedido LISTO por llevar. */
public record FiltroCuentas(EstadoCuenta estado, TipoCuenta tipo, boolean conPedidoListo) {
}
