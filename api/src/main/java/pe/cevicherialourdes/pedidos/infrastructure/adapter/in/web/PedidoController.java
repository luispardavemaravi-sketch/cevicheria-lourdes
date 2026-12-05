package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase;

@RestController
@RequestMapping("/api/v1/pedidos")
@Tag(name = "Pedidos")
public class PedidoController {

    private final RegistrarPedidoUseCase registrar;
    private final PedidoWebMapper mapper;

    public PedidoController(RegistrarPedidoUseCase registrar, PedidoWebMapper mapper) {
        this.registrar = registrar;
        this.mapper = mapper;
    }

    @PostMapping("/mesa")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Pedido de mesa: abre la cuenta y envia la comanda a cocina [HU-07]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Abre la cuenta si la mesa esta libre (RN-13) y congela "
                    + "los precios (RN-02). Si el pedido trae platos se publica la comanda en /topic/cocina despues "
                    + "del commit; si solo trae bebidas o taper nace ENTREGADO y no va a cocina (RN-06, RN-17).")
    @ApiResponse(responseCode = "201", description = "Cuenta abierta con su primer pedido")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "404", description = "PRODUCTO_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "MESA_OCUPADA")
    @ApiResponse(responseCode = "422", description = "PRODUCTO_NO_DISPONIBLE, PRESENTACION_REQUERIDA, "
            + "PRESENTACION_NO_VALIDA, PRESENTACION_NO_APLICA, CANTIDAD_INVALIDA, MESA_INVALIDA")
    public PedidoRegistradoResponse enMesa(@Valid @RequestBody PedidoMesaRequest request,
                                           @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        var registrado = registrar.enMesa(request.mesa(), Long.valueOf(usuario.getSubject()),
                mapper.aLineas(request.items()));
        return mapper.aResponse(registrado);
    }
}
