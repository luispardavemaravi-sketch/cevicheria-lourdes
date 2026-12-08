package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularItemUseCase;

@RestController
@RequestMapping("/api/v1/pedidos")
@Tag(name = "Pedidos")
public class AnulacionItemController {

    private final AnularItemUseCase anular;

    public AnulacionItemController(AnularItemUseCase anular) {
        this.anular = anular;
    }

    @DeleteMapping("/{id}/items/{itemId}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Anular un item de un pedido [HU-12]",
            description = "Rol: ADMIN (RN-10). Anulacion logica con motivo obligatorio (max. 120) en el cuerpo: la "
                    + "linea no se borra; queda quien la anulo (del token, nunca del cuerpo), cuando y por que. Su "
                    + "importe se descuenta del total de la cuenta, que debe estar ABIERTA (RN-09). Si el pedido "
                    + "estaba en la cola y ya no le queda nada que cocinar, sale de la cola y se publica "
                    + "PEDIDO_ANULADO en /topic/cocina despues del commit; sin items queda ANULADO, y con solo "
                    + "bebidas o taper queda ENTREGADO (RN-17). Si sigue en la cola y se anulo un plato, se publica "
                    + "ITEM_ANULADO para tacharlo de la comanda. Lo ya preparado (LISTO, ENTREGADO) conserva su "
                    + "estado. Si cocina cambia el pedido a la vez, gana uno y el otro recibe 409 "
                    + "CONFLICTO_CONCURRENTE.")
    @ApiResponse(responseCode = "200", description = "Item anulado; trae el total que queda en la cuenta")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (motivo vacio o de mas de 120), "
            + "CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "PEDIDO_NO_ENCONTRADO, ITEM_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "CUENTA_PAGADA (RN-09), CUENTA_ANULADA, ITEM_YA_ANULADO, "
            + "PEDIDO_ANULADO, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "MOTIVO_REQUERIDO, MOTIVO_INVALIDO")
    public ItemAnuladoResponse anular(@PathVariable Long id, @PathVariable Long itemId,
                                      @Valid @RequestBody AnularItemRequest request,
                                      @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return ItemAnuladoResponse.de(anular.anular(id, itemId, request.motivo(), Long.valueOf(usuario.getSubject())));
    }
}
