package pe.cevicherialourdes.identidad.infrastructure.adapter.in.seguridad;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.identidad.domain.port.in.ConsultarCredencialesUseCase;
import pe.cevicherialourdes.shared.domain.port.out.VerificadorCredenciales;

/** Conecta el JwtDecoder (shared) con identidad, sin que shared dependa de identidad. */
@Component
class VerificadorCredencialesAdapter implements VerificadorCredenciales {

    private final ConsultarCredencialesUseCase credenciales;

    VerificadorCredencialesAdapter(ConsultarCredencialesUseCase credenciales) {
        this.credenciales = credenciales;
    }

    @Override
    public boolean vigentes(long usuarioId, long version) {
        return credenciales.vigentes(usuarioId, version);
    }
}
