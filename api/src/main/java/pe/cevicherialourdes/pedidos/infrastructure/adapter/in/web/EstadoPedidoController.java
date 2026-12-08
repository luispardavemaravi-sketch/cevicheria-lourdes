package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarEstadoPedidoUseCase;

@RestController
@RequestMapping("/api/v1/pedidos")
@Tag(name = "Pedidos")
public class EstadoPedidoController {

    private final CambiarEstadoPedidoUseCase cambiar;

    public EstadoPedidoController(CambiarEstadoPedidoUseCase cambiar) {
        this.cambiar = cambiar;
    }

    @PatchMapping("/{id}/estado")
    @PreAuthorize("#request.accion() == T(pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web.AccionPedido)"
            + ".MARCAR_ENTREGADO ? hasRole('MOZO') : hasRole('COCINA')")
    @Operation(summary = "Marcar un pedido LISTO, deshacerlo en 10 s o marcarlo ENTREGADO [HU-15, HU-16]",
            description = "Rol: COCINA o MOZO segun la accion (ADMIN puede todas, RN-16): MARCAR_LISTO y "
                    + "DESHACER_LISTO, COCINA; MARCAR_ENTREGADO, MOZO. MARCAR_LISTO solo desde PENDIENTE. DESHACER_LISTO vuelve a "
                    + "PENDIENTE si no pasaron 10 s desde listoEn, medidos con la hora del backend; la respuesta trae "
                    + "deshacerHasta. MARCAR_ENTREGADO solo desde LISTO. Despues del commit: PEDIDO_LISTO, "
                    + "PEDIDO_LISTO_DESHECHO o PEDIDO_ENTREGADO en /topic/pedidos-listos y, si la mesa cambia de "
                    + "estado, MESA_ESTADO_CAMBIADO en /topic/mesas. Si dos personas cambian el mismo pedido a la "
                    + "vez, gana una y la otra recibe 409.")
    @ApiResponse(responseCode = "200", description = "Nuevo estado del pedido")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (LISTO y DESHACER: COCINA o ADMIN; "
            + "ENTREGADO: MOZO o ADMIN)")
    @ApiResponse(responseCode = "404", description = "PEDIDO_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "PEDIDO_NO_PENDIENTE, PEDIDO_NO_LISTO, DESHACER_EXPIRADO, "
            + "PARA_LLEVAR_SIN_PAGAR, CONFLICTO_CONCURRENTE")
    public EstadoPedidoResponse cambiarEstado(@PathVariable Long id,
                                              @Valid @RequestBody CambioEstadoPedidoRequest request) {
        var pedido = switch (request.accion()) {
            case MARCAR_LISTO -> cambiar.marcarListo(id);
            case DESHACER_LISTO -> cambiar.deshacerListo(id);
            case MARCAR_ENTREGADO -> cambiar.marcarEntregado(id);
        };
        return EstadoPedidoResponse.de(pedido);
    }
}
