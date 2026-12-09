package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import pe.cevicherialourdes.avisos.domain.port.in.AtenderAvisoUseCase;
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase;
import pe.cevicherialourdes.avisos.domain.port.in.ListarAvisosUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

@RestController
@RequestMapping("/api/v1/avisos")
@Tag(name = "Avisos de insumo")
public class AvisoController {

    private final EnviarAvisoUseCase enviar;
    private final AtenderAvisoUseCase atender;
    private final ListarAvisosUseCase listar;

    public AvisoController(EnviarAvisoUseCase enviar, AtenderAvisoUseCase atender, ListarAvisosUseCase listar) {
        this.enviar = enviar;
        this.atender = atender;
        this.listar = listar;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('MOZO', 'COCINA')")
    @Operation(summary = "Listar avisos de insumo [B-04]",
            description = "Rol: MOZO o COCINA (ADMIN hereda ambos, RN-16). Ordenado del mas reciente al mas "
                    + "antiguo; maximo 100 por pagina. Con activos=true (por defecto) devuelve solo PENDIENTE y "
                    + "PREPARANDO; con activos=false incluye tambien los LISTO.")
    @ApiResponse(responseCode = "200", description = "Pagina de avisos")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO")
    public PaginaResponse<AvisoResponse> listar(
            @Parameter(description = "true = solo PENDIENTE y PREPARANDO; false = incluye LISTO")
            @RequestParam(defaultValue = "true") boolean activos,
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "50") int size) {
        return PaginaResponse.de(listar.listar(activos, new Paginacion(page, size)), AvisoResponse::de);
    }

    @PostMapping
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Avisar a cocina que falta un insumo [HU-28]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Prioridad NORMAL o URGENTE. Se publica en /topic/avisos "
                    + "despues del commit. Si ya hay un aviso del mismo insumo que no esta LISTO: con MAYOR prioridad "
                    + "se escala ese aviso (200, se republica, RN-19); con igual o menor, 409 (RN-15).")
    @ApiResponse(responseCode = "201", description = "Aviso creado en estado PENDIENTE")
    @ApiResponse(responseCode = "200", description = "RN-19: se escalo la prioridad del aviso existente")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "409", description = "AVISO_YA_PENDIENTE, CONFLICTO_CONCURRENTE")
    @ApiResponse(responseCode = "422", description = "INSUMO_NO_ENCONTRADO, INSUMO_INACTIVO")
    public ResponseEntity<AvisoResponse> enviar(@Valid @RequestBody EnviarAvisoRequest request,
                                                @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        var enviado = enviar.enviar(request.insumoId(), Long.valueOf(usuario.getSubject()), request.prioridad());
        return ResponseEntity.status(enviado.escalado() ? HttpStatus.OK : HttpStatus.CREATED)
                .body(AvisoResponse.de(enviado.aviso()));
    }

    @PatchMapping("/{id}/estado")
    @PreAuthorize("hasRole('COCINA')")
    @Operation(summary = "Atender un aviso: PENDIENTE -> PREPARANDO -> LISTO [HU-29]",
            description = "Rol: COCINA (ADMIN tambien, RN-16). "
                    + "Avanza un paso por vez (no se salta PREPARANDO ni se retrocede). El cambio se "
                    + "publica en /topic/avisos despues del commit. Al quedar LISTO, el insumo admite un aviso nuevo "
                    + "(RN-15). Si dos pantallas lo cambian a la vez, gana una y la otra recibe 409.")
    @ApiResponse(responseCode = "200", description = "Aviso con su nuevo estado")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo COCINA o ADMIN)")
    @ApiResponse(responseCode = "404", description = "AVISO_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "AVISO_TRANSICION_INVALIDA, CONFLICTO_CONCURRENTE")
    public AvisoResponse cambiarEstado(@PathVariable Long id, @Valid @RequestBody CambioEstadoAvisoRequest request) {
        return AvisoResponse.de(atender.avanzar(id, request.estado()));
    }
}
