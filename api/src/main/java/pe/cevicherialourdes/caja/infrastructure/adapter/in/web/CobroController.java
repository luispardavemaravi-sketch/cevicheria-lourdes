package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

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

import pe.cevicherialourdes.caja.domain.port.in.CobrarCuentaUseCase;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@RestController
@RequestMapping("/api/v1/cuentas")
@Tag(name = "Caja")
public class CobroController {

    private final CobrarCuentaUseCase cobrar;

    public CobroController(CobrarCuentaUseCase cobrar) {
        this.cobrar = cobrar;
    }

    @PostMapping("/{id}/pagos")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Cobrar una cuenta en efectivo, Yape o mixto [HU-19, HU-20]",
            description = "Rol: ADMIN. Cobra el total de la cuenta (lo calcula el backend). EFECTIVO: 'recibido' "
                    + ">= total y el backend calcula el vuelto (RN-08). YAPE: 'nroOperacion' opcional. MIXTO (RN-07): "
                    + "persiste 2 pagos (EFECTIVO + YAPE) cuya suma debe igualar el total, con 'recibido' >= "
                    + "montoEfectivo y 'nroOperacion' opcional. Exige caja abierta hoy (RN-11) e Idempotency-Key. "
                    + "La cuenta queda PAGADA e inmutable (RN-09): en mesa se libera (/topic/mesas); en para llevar "
                    + "el pedido entra a la cola de cocina (/topic/cocina, RN-03) despues del commit.")
    @ApiResponse(responseCode = "201", description = "Cobro registrado (1 pago en simple, 2 en MIXTO)")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "CUENTA_NO_ENCONTRADA")
    @ApiResponse(responseCode = "409", description = "CAJA_NO_ABIERTA, CUENTA_PAGADA, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "EFECTIVO_INSUFICIENTE, RECIBIDO_REQUERIDO, "
            + "RECIBIDO_SOLO_EFECTIVO, NRO_OPERACION_SOLO_YAPE, NRO_OPERACION_INVALIDO, CUENTA_SIN_CONSUMO, "
            + "MONTO_MIXTO_INVALIDO, SUMA_PAGOS_NO_COINCIDE, MONTO_SOLO_EN_MIXTO")
    public CobroResponse cobrar(@PathVariable Long id, @Valid @RequestBody CobrarCuentaRequest request,
                                @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return CobroResponse.de(cobrar.cobrar(id, request.metodo(),
                request.recibido() == null ? null : Dinero.de(request.recibido()), request.nroOperacion(),
                request.montoEfectivo() == null ? null : Dinero.de(request.montoEfectivo()),
                request.montoYape() == null ? null : Dinero.de(request.montoYape()),
                Long.valueOf(usuario.getSubject())));
    }
}
