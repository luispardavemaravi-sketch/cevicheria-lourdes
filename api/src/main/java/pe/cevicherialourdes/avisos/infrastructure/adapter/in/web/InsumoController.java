package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import pe.cevicherialourdes.avisos.domain.model.InsumoSolicitado;
import pe.cevicherialourdes.avisos.domain.port.in.GestionarInsumosUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

@RestController
@RequestMapping("/api/v1/insumos")
@Tag(name = "Avisos de insumo")
public class InsumoController {

    private final GestionarInsumosUseCase insumos;

    public InsumoController(GestionarInsumosUseCase insumos) {
        this.insumos = insumos;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated() and (!#incluirInactivos or hasRole('ADMIN'))")
    @Operation(summary = "Listar insumos avisables, por orden [HU-30]",
            description = "Rol: autenticado (MOZO los usa para avisar, HU-28). Sin parametros devuelve solo los "
                    + "activos. incluirInactivos=true es solo para ADMIN: con otro rol responde 403.")
    @ApiResponse(responseCode = "200", description = "Pagina de insumos ordenados por orden")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (incluirInactivos=true sin ser ADMIN)")
    public PaginaResponse<InsumoResponse> listar(
            @Parameter(description = "true = incluye los desactivados (solo ADMIN)")
            @RequestParam(defaultValue = "false") boolean incluirInactivos,
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "100") int size) {
        return PaginaResponse.de(insumos.listar(incluirInactivos, new Paginacion(page, size)), InsumoResponse::de);
    }

    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reemplazar la lista completa de insumos: crear, renombrar, reordenar, desactivar [HU-30]",
            description = "Rol: ADMIN. Se envia la lista entera en el orden deseado; el orden es la posicion (1..n). "
                    + "Con id se actualiza; sin id se crea. Deben venir TODOS los existentes (nunca se borra: para "
                    + "quitar uno, activo=false). Desactivar un insumo con un aviso pendiente no cambia ese aviso.")
    @ApiResponse(responseCode = "200", description = "Lista guardada, en orden")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "409", description = "INSUMO_DUPLICADO")
    @ApiResponse(responseCode = "422", description = "INSUMOS_INCOMPLETOS, INSUMO_NO_ENCONTRADO, INSUMO_REPETIDO, "
            + "INSUMO_NOMBRE_INVALIDO, DEMASIADOS_INSUMOS")
    public List<InsumoResponse> reemplazar(
            @RequestBody @NotEmpty @Size(max = 100) List<@Valid @NotNull InsumoRequest> insumos) {
        return this.insumos.reemplazar(insumos.stream()
                        .map(i -> new InsumoSolicitado(i.id(), i.nombre(), i.activo())).toList())
                .stream().map(InsumoResponse::de).toList();
    }
}
