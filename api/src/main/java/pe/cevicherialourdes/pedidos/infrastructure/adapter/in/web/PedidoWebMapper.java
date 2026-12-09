package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.util.List;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase.CuentaDetalle;
import pe.cevicherialourdes.pedidos.domain.port.in.ListarCuentasUseCase.CuentaResumen;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.LineaSolicitada;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.PedidoRegistrado;
import pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web.CuentaResumenResponse.PedidoListoResponse;
import pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web.PedidoRegistradoResponse.ItemResponse;
import pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web.PedidoRegistradoResponse.PedidoResponse;

@Mapper
public interface PedidoWebMapper {

    LineaSolicitada aLinea(ItemPedidoRequest item);

    List<LineaSolicitada> aLineas(List<ItemPedidoRequest> items);

    @Mapping(target = "cuentaId", source = "cuenta.id")
    @Mapping(target = "tipoCuenta", source = "cuenta.tipo")
    @Mapping(target = "mesa", source = "cuenta.mesa.valor")
    @Mapping(target = "cliente", source = "cuenta.clienteNombre")
    @Mapping(target = "estadoCuenta", source = "cuenta.estado")
    @Mapping(target = "totalCuenta", source = "cuenta.total.monto")
    PedidoRegistradoResponse aResponse(PedidoRegistrado registrado);

    @Mapping(target = "id", source = "cuenta.id")
    @Mapping(target = "tipo", source = "cuenta.tipo")
    @Mapping(target = "mesa", source = "cuenta.mesa.valor")
    @Mapping(target = "cliente", source = "cuenta.clienteNombre")
    @Mapping(target = "estado", source = "cuenta.estado")
    @Mapping(target = "total", source = "cuenta.total.monto")
    @Mapping(target = "abiertaEn", source = "cuenta.abiertaEn")
    @Mapping(target = "pagadaEn", source = "cuenta.pagadaEn")
    CuentaDetalleResponse aResponse(CuentaDetalle detalle);

    @Mapping(target = "id", source = "cuenta.id")
    @Mapping(target = "tipo", source = "cuenta.tipo")
    @Mapping(target = "mesa", source = "cuenta.mesa.valor")
    @Mapping(target = "cliente", source = "cuenta.clienteNombre")
    @Mapping(target = "estado", source = "cuenta.estado")
    @Mapping(target = "total", source = "cuenta.total.monto")
    @Mapping(target = "abiertaEn", source = "cuenta.abiertaEn")
    @Mapping(target = "pagadaEn", source = "cuenta.pagadaEn")
    @Mapping(target = "pedidosListos", source = "listos")
    CuentaResumenResponse aResponse(CuentaResumen resumen);

    @Mapping(target = "id", source = "pedidoId")
    PedidoListoResponse aResponse(PedidoListoDeCuenta listo);

    @Mapping(target = "subtotal", expression = "java(pedido.subtotal().monto())")
    @Mapping(target = "items", source = "detalles")
    PedidoResponse aResponse(Pedido pedido);

    @Mapping(target = "precioUnitario", source = "precioUnitario.monto")
    @Mapping(target = "importe", expression = "java(detalle.importe().monto())")
    ItemResponse aResponse(DetallePedido detalle);
}
