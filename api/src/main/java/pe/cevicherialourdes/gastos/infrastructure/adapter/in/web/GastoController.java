package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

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

import pe.cevicherialourdes.gastos.domain.port.in.RegistrarGastoUseCase;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@RestController
@RequestMapping("/api/v1/gastos")
@Tag(name = "Gastos")
public class GastoController {

    private final RegistrarGastoUseCase registrar;

    public GastoController(RegistrarGastoUseCase registrar) {
        this.registrar = registrar;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Registrar un gasto diario o fijo [HU-22, HU-23]",
            description = "Rol: ADMIN. El tipo lo decide la categoria. Diario (PESCADO_MARISCOS, POTA, VERDURAS, "
                    + "ABARROTES, BEBIDAS, OTROS): del dia operativo de Lima (RN-14). Fijo mensual (LOCAL, LUZ, AGUA, "
                    + "GAS, OTROS_FIJOS): del mes en curso en Lima, sin fecha. La fecha y el mes los pone el backend. "
                    + "Monto en soles, mayor que 0. "
                    + "Queda registrado quien lo registro (del token, nunca del cuerpo). Exige Idempotency-Key: un "
                    + "doble toque no registra el gasto dos veces.")
    @ApiResponse(responseCode = "201", description = "Gasto registrado")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (categoria o monto ausentes, monto no "
            + "positivo o con mas de 2 decimales, nota de mas de 120), CUERPO_INVALIDO (categoria desconocida), "
            + "IDEMPOTENCY_KEY_REQUERIDA, IDEMPOTENCY_KEY_INVALIDA")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "422", description = "MONTO_INVALIDO, NOTA_INVALIDA, IDEMPOTENCY_KEY_REUTILIZADA")
    public GastoResponse registrar(@Valid @RequestBody RegistrarGastoRequest request,
                                   @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return GastoResponse.de(registrar.registrar(request.categoria(), Dinero.de(request.monto()), request.nota(),
                Long.valueOf(usuario.getSubject())));
    }
}
