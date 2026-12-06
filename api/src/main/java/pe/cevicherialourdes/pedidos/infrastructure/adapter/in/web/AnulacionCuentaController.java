package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import pe.cevicherialourdes.pedidos.domain.port.in.AnularCuentaUseCase;

@RestController
@RequestMapping("/api/v1/cuentas")
@Tag(name = "Pedidos")
public class AnulacionCuentaController {

    private final AnularCuentaUseCase anular;

    public AnulacionCuentaController(AnularCuentaUseCase anular) {
        this.anular = anular;
    }

    @PostMapping("/{id}/anulacion")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Anular una cuenta abierta [HU-31]",
            description = "Rol: ADMIN. RN-20: solo cuentas ABIERTA, con motivo obligatorio (max. 200). Queda "
                    + "ANULADA, inmutable y fuera de las ventas (RN-09). Si es de mesa, la mesa se libera y se "
                    + "publica en /topic/mesas despues del commit. Sus pedidos PENDIENTE salen de la cola de "
                    + "cocina; lo ya preparado no se revierte. Queda registrado quien la anulo (del token, nunca "
                    + "del cuerpo) y cuando.")
    @ApiResponse(responseCode = "200", description = "Cuenta anulada")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (motivo vacio o de mas de 200), "
            + "CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "CUENTA_NO_ENCONTRADA")
    @ApiResponse(responseCode = "409", description = "CUENTA_PAGADA (RN-09), CUENTA_ANULADA, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "MOTIVO_REQUERIDO, MOTIVO_INVALIDO")
    public CuentaAnuladaResponse anular(@PathVariable Long id, @Valid @RequestBody AnularCuentaRequest request,
                                        @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return CuentaAnuladaResponse.de(anular.anular(id, request.motivo(), Long.valueOf(usuario.getSubject())));
    }
}
