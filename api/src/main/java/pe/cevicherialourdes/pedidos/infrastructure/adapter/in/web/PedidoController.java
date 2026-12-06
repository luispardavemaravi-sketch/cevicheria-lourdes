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
                    + "del commit; si solo trae bebidas o taper nace ENTREGADO y no va a cocina (RN-06, RN-17). Cada item admite "
                    + "nota (max. 80) y sinAcompanamientos (ids del plato, HU-09); no cambian el precio (RN-01).")
    @ApiResponse(responseCode = "201", description = "Cuenta abierta con su primer pedido")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "409", description = "MESA_OCUPADA")
    @ApiResponse(responseCode = "422", description = "PRODUCTO_NO_ENCONTRADO, PRODUCTO_NO_DISPONIBLE, PRODUCTO_AGOTADO, PRESENTACION_REQUERIDA, "
            + "PRESENTACION_NO_VALIDA, PRESENTACION_NO_APLICA, CANTIDAD_INVALIDA, MESA_INVALIDA, "
            + "ACOMPANAMIENTO_NO_PERTENECE, ACOMPANAMIENTO_DUPLICADO, NOTA_INVALIDA")
    public PedidoRegistradoResponse enMesa(@Valid @RequestBody PedidoMesaRequest request,
                                           @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        var registrado = registrar.enMesa(request.mesa(), Long.valueOf(usuario.getSubject()),
                mapper.aLineas(request.items()));
        return mapper.aResponse(registrado);
    }

    @PostMapping("/para-llevar")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Pedido para llevar: queda pendiente de pago y NO va a cocina [HU-08]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Abre una cuenta PARA_LLEVAR a nombre del cliente "
                    + "(obligatorio, maximo 30) y congela los precios (RN-02). Para llevar se cobra antes de cocinar "
                    + "(RN-03): no se publica comanda; eso ocurrira al pagar (HU-19). El taper no se cobra aparte "
                    + "(RN-05). Si solo trae bebidas, el pedido nace ENTREGADO (RN-17).")
    @ApiResponse(responseCode = "201", description = "Cuenta para llevar abierta, pendiente de pago")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "422", description = "TAPER_SOLO_EN_MESA, CLIENTE_INVALIDO, PRODUCTO_NO_ENCONTRADO, "
            + "PRODUCTO_NO_DISPONIBLE, PRODUCTO_AGOTADO, PRESENTACION_REQUERIDA, PRESENTACION_NO_VALIDA, PRESENTACION_NO_APLICA, "
            + "CANTIDAD_INVALIDA, ACOMPANAMIENTO_NO_PERTENECE, ACOMPANAMIENTO_DUPLICADO, NOTA_INVALIDA")
    public PedidoRegistradoResponse paraLlevar(@Valid @RequestBody PedidoParaLlevarRequest request,
                                               @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        var registrado = registrar.paraLlevar(request.cliente(), Long.valueOf(usuario.getSubject()),
                mapper.aLineas(request.items()));
        return mapper.aResponse(registrado);
    }
}
