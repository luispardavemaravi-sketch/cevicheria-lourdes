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

import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarMesaUseCase;

@RestController
@RequestMapping("/api/v1/cuentas")
@Tag(name = "Cuentas")
public class CambioMesaController {

    private final CambiarMesaUseCase cambiarMesa;

    public CambioMesaController(CambiarMesaUseCase cambiarMesa) {
        this.cambiarMesa = cambiarMesa;
    }

    @PatchMapping("/{id}/mesa")
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Cambiar una cuenta abierta a otra mesa libre [HU-34]",
            description = "Rol: MOZO (ADMIN hereda, RN-16). Solo cuentas de MESA en estado ABIERTA. Libera la mesa "
                    + "de origen y ocupa la mesa de destino publicando en /topic/mesas (y en /topic/cocina si hay "
                    + "comandas PENDIENTE) despues del commit.")
    @ApiResponse(responseCode = "200", description = "Cuenta trasladada de mesa")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (mesaDestino fuera de 1..14)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (requiere MOZO o ADMIN)")
    @ApiResponse(responseCode = "404", description = "CUENTA_NO_ENCONTRADA")
    @ApiResponse(responseCode = "409", description = "MESA_OCUPADA, CUENTA_PAGADA, CUENTA_ANULADA, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "CUENTA_NO_ES_DE_MESA, MESA_DESTINO_IGUAL")
    public CuentaMesaCambiadaResponse cambiarMesa(@PathVariable Long id,
                                                  @Valid @RequestBody CambiarMesaRequest request) {
        return CuentaMesaCambiadaResponse.de(cambiarMesa.cambiar(id, new NumeroMesa(request.mesaDestino())));
    }
}
