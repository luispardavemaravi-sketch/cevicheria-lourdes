package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;

@Component
class CuentaPersistenceAdapter implements CuentaRepositorio {

    private static final Logger log = LoggerFactory.getLogger(CuentaPersistenceAdapter.class);
    static final String INDICE_MESA_ABIERTA = "ux_cuenta_mesa_abierta";

    private final CuentaJpaRepository jpa;

    CuentaPersistenceAdapter(CuentaJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public boolean existeAbiertaEnMesa(NumeroMesa mesa) {
        return jpa.existeAbiertaEnMesa((short) mesa.valor());
    }

    /**
     * saveAndFlush: el INSERT se ejecuta aqui, asi la carrera de dos mozos abriendo la misma mesa
     * (los dos pasaron el chequeo previo) se convierte en 409 MESA_OCUPADA y no en un error generico al commit.
     */
    @Override
    public Cuenta guardar(Cuenta cuenta) {
        try {
            return jpa.saveAndFlush(CuentaEntity.desde(cuenta)).aDominio();
        } catch (DataIntegrityViolationException ex) {
            String causa = String.valueOf(ex.getMostSpecificCause().getMessage());
            if (cuenta.getMesa() != null && causa.contains(INDICE_MESA_ABIERTA)) {
                log.info("Carrera al abrir la mesa {}: otra cuenta la abrio primero", cuenta.getMesa());
                throw new ConflictoNegocioException("MESA_OCUPADA",
                        "La mesa " + cuenta.getMesa() + " ya tiene una cuenta abierta");
            }
            throw ex;
        }
    }
}
