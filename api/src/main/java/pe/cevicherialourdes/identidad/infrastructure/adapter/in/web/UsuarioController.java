package pe.cevicherialourdes.identidad.infrastructure.adapter.in.web;

import java.net.URI;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase.CambiosUsuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase.NuevoUsuario;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

@RestController
@RequestMapping("/api/v1/usuarios")
@Tag(name = "Usuarios")
public class UsuarioController {

    private final GestionarUsuariosUseCase usuarios;

    public UsuarioController(GestionarUsuariosUseCase usuarios) {
        this.usuarios = usuarios;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Listar usuarios [HU-02]",
            description = "Rol: ADMIN. Activos e inactivos, por nombre; maximo 100 por pagina.")
    @ApiResponse(responseCode = "200", description = "Pagina de usuarios")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    public PaginaResponse<UsuarioResponse> listar(
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "50") int size) {
        return PaginaResponse.de(usuarios.listar(new Paginacion(page, size)), UsuarioResponse::de);
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Crear usuario [HU-02]",
            description = "Rol: ADMIN. El username se guarda en minusculas. 409 USUARIO_DUPLICADO; "
                    + "422 USERNAME_INVALIDO, NOMBRE_INVALIDO.")
    @ApiResponse(responseCode = "201", description = "Usuario creado; Location apunta a /usuarios/{id}")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "409", description = "USUARIO_DUPLICADO")
    @ApiResponse(responseCode = "422", description = "USERNAME_INVALIDO, NOMBRE_INVALIDO")
    public ResponseEntity<UsuarioResponse> crear(@Valid @RequestBody CrearUsuarioRequest request) {
        Usuario creado = usuarios.crear(new NuevoUsuario(request.nombre(), request.username(), request.pin(),
                request.rol()));
        URI ubicacion = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")
                .buildAndExpand(creado.getId()).toUri();
        return ResponseEntity.created(ubicacion).body(UsuarioResponse.de(creado));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Desactivar, reactivar, cambiar PIN o rol [HU-02]",
            description = "Rol: ADMIN. Desactivar, cambiar PIN o cambiar rol revocan al instante los tokens del "
                    + "usuario (401 en su siguiente request o CONNECT). Nunca deja el sistema sin ADMIN activo: "
                    + "409 ULTIMO_ADMIN.")
    @ApiResponse(responseCode = "200", description = "Usuario actualizado")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA, CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "USUARIO_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "ULTIMO_ADMIN")
    public UsuarioResponse actualizar(@PathVariable Long id, @Valid @RequestBody ActualizarUsuarioRequest request) {
        return UsuarioResponse.de(usuarios.actualizar(id,
                new CambiosUsuario(request.activo(), request.pin(), request.rol())));
    }
}
