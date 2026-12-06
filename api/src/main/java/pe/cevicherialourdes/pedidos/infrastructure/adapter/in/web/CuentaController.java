package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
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
@RequestMapping("/api/v1/cuentas")
@Tag(name = "Pedidos")
public class CuentaController {

    private final RegistrarPedidoUseCase registrar;
    private final PedidoWebMapper mapper;

    public CuentaController(RegistrarPedidoUseCase registrar, PedidoWebMapper mapper) {
        this.registrar = registrar;
        this.mapper = mapper;
    }

    @PostMapping("/{id}/pedidos")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Agregar items a una cuenta de mesa abierta (nuevo pedido, misma cuenta) [HU-10]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Solo cuentas de MESA abiertas (RN-18); el total de la "
                    + "cuenta se acumula y los precios se congelan (RN-02). Si trae platos se publica la comanda en "
                    + "/topic/cocina despues del commit; si solo trae bebidas nace ENTREGADO (RN-17). Cada item admite "
                    + "nota y sinAcompanamientos (HU-09).")
    @ApiResponse(responseCode = "201", description = "Pedido agregado; totalCuenta ya incluye este pedido")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "404", description = "CUENTA_NO_ENCONTRADA")
    @ApiResponse(responseCode = "409", description = "CUENTA_PAGADA, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "CUENTA_NO_ES_DE_MESA, PRODUCTO_NO_ENCONTRADO, "
            + "PRODUCTO_NO_DISPONIBLE, PRODUCTO_AGOTADO, PRESENTACION_REQUERIDA, PRESENTACION_NO_VALIDA, PRESENTACION_NO_APLICA, "
            + "CANTIDAD_INVALIDA, ACOMPANAMIENTO_NO_PERTENECE, ACOMPANAMIENTO_DUPLICADO, NOTA_INVALIDA")
    public PedidoRegistradoResponse agregarPedido(@PathVariable Long id,
                                                  @Valid @RequestBody NuevoPedidoRequest request,
                                                  @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        var registrado = registrar.agregarACuenta(id, Long.valueOf(usuario.getSubject()),
                mapper.aLineas(request.items()));
        return mapper.aResponse(registrado);
    }

    @PostMapping("/{id}/taper")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Agregar taper a una cuenta de mesa abierta [HU-13]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). RN-05: el taper (S/ 1.00, precio de la carta) solo se "
                    + "cobra en cuentas de MESA; en PARA_LLEVAR -> 422 TAPER_SOLO_EN_MESA (ya va incluido). Se "
                    + "registra como un pedido aparte que nace ENTREGADO y no va a cocina (RN-06, RN-17); el total "
                    + "de la cuenta lo incluye.")
    @ApiResponse(responseCode = "201", description = "Taper agregado; totalCuenta ya lo incluye")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (cantidad ausente o fuera de 1-99), "
            + "CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "404", description = "CUENTA_NO_ENCONTRADA")
    @ApiResponse(responseCode = "409", description = "CUENTA_PAGADA, CUENTA_ANULADA, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "TAPER_SOLO_EN_MESA, TAPER_NO_DISPONIBLE, "
            + "PRODUCTO_NO_DISPONIBLE, PRODUCTO_AGOTADO, CANTIDAD_INVALIDA")
    public PedidoRegistradoResponse agregarTaper(@PathVariable Long id, @Valid @RequestBody AgregarTaperRequest request,
                                                 @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return mapper.aResponse(registrar.agregarTaper(id, Long.valueOf(usuario.getSubject()), request.cantidad()));
    }
}
