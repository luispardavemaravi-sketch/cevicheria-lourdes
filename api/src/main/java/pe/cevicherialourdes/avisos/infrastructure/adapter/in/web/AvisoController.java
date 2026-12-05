package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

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
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase;

@RestController
@RequestMapping("/api/v1/avisos")
@Tag(name = "Avisos de insumo")
public class AvisoController {

    private final EnviarAvisoUseCase enviar;

    public AvisoController(EnviarAvisoUseCase enviar) {
        this.enviar = enviar;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Avisar a cocina que falta un insumo [HU-28]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Prioridad NORMAL o URGENTE. Se publica en /topic/avisos "
                    + "despues del commit. RN-15: si ya hay un aviso del mismo insumo que no esta LISTO, 409.")
    @ApiResponse(responseCode = "201", description = "Aviso creado en estado PENDIENTE")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "409", description = "AVISO_YA_PENDIENTE")
    @ApiResponse(responseCode = "422", description = "INSUMO_NO_ENCONTRADO, INSUMO_INACTIVO")
    public AvisoResponse enviar(@Valid @RequestBody EnviarAvisoRequest request,
                                @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return AvisoResponse.de(enviar.enviar(request.insumoId(), Long.valueOf(usuario.getSubject()),
                request.prioridad()));
    }
}
