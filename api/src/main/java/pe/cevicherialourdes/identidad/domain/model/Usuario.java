package pe.cevicherialourdes.identidad.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * Persona que usa el sistema. Concentra la politica de bloqueo de HU-01:
 * 5 PIN fallidos seguidos bloquean el acceso 5 minutos.
 */
public class Usuario {

    public static final int MAX_INTENTOS_FALLIDOS = 5;
    public static final Duration DURACION_BLOQUEO = Duration.ofMinutes(5);
    private static final Pattern USERNAME = Pattern.compile("[a-z0-9._-]{3,30}");
    private static final int NOMBRE_MAX = 60;

    private final Long id;
    private final String nombre;
    private final String username;
    private String pinHash;
    private Rol rol;
    private boolean activo;
    private int intentosFallidos;
    private Instant bloqueadoHasta;
    /** Issue #10: va en el claim "ver" del JWT; si cambia, los tokens anteriores dejan de servir. */
    private long versionCredenciales;

    private Usuario(Long id, String nombre, String username, String pinHash, Rol rol, boolean activo,
                    int intentosFallidos, Instant bloqueadoHasta, long versionCredenciales) {
        this.id = id;
        this.nombre = nombre;
        this.username = username;
        this.pinHash = Objects.requireNonNull(pinHash, "pinHash");
        this.rol = Objects.requireNonNull(rol, "rol");
        this.activo = activo;
        this.intentosFallidos = intentosFallidos;
        this.bloqueadoHasta = bloqueadoHasta;
        if (versionCredenciales < 0) {
            throw new IllegalArgumentException("versionCredenciales negativa");
        }
        this.versionCredenciales = versionCredenciales;
    }

    public static Usuario nuevo(String nombre, String username, String pinHash, Rol rol) {
        return new Usuario(null, validarNombre(nombre), normalizarUsername(username), pinHash, rol, true, 0, null, 0);
    }

    /** Solo para adaptadores de persistencia: rehidrata un usuario ya validado. */
    public static Usuario reconstituir(Long id, String nombre, String username, String pinHash, Rol rol,
                                       boolean activo, int intentosFallidos, Instant bloqueadoHasta,
                                       long versionCredenciales) {
        return new Usuario(Objects.requireNonNull(id, "id"), nombre, username, pinHash, rol, activo,
                intentosFallidos, bloqueadoHasta, versionCredenciales);
    }

    /** Version de credenciales 0. */
    public static Usuario reconstituir(Long id, String nombre, String username, String pinHash, Rol rol,
                                       boolean activo, int intentosFallidos, Instant bloqueadoHasta) {
        return reconstituir(id, nombre, username, pinHash, rol, activo, intentosFallidos, bloqueadoHasta, 0);
    }

    public boolean esAdminActivo() {
        return activo && rol == Rol.ADMIN;
    }

    /**
     * HU-02: aplica los cambios pedidos (null = no cambia). Nunca deja el sistema sin ADMIN activo: si este es el
     * unico y se lo desactiva o se le quita el rol, 409 ULTIMO_ADMIN sin cambiar nada.
     * Desactivar, cambiar PIN o cambiar rol incrementan la version de credenciales (los tokens anteriores mueren);
     * reactivar no (los tokens viejos ya murieron al desactivar). Cambiar el PIN tambien levanta el bloqueo.
     *
     * @param nuevoPinHash  ya cifrado; null = no cambia
     * @param adminsActivos cuantos ADMIN activos hay ahora (incluido este, si lo es)
     * @return si revoco los tokens anteriores
     */
    public boolean actualizar(Boolean nuevoActivo, String nuevoPinHash, Rol nuevoRol, long adminsActivos) {
        boolean dejaDeSerAdmin = esAdminActivo()
                && (Boolean.FALSE.equals(nuevoActivo) || (nuevoRol != null && nuevoRol != Rol.ADMIN));
        if (dejaDeSerAdmin && adminsActivos <= 1) {
            throw new ConflictoNegocioException("ULTIMO_ADMIN",
                    "Es el unico ADMIN activo: no se puede desactivar ni quitarle el rol");
        }
        boolean revoca = false;
        if (nuevoRol != null && nuevoRol != rol) {
            rol = nuevoRol;
            revoca = true;
        }
        if (nuevoPinHash != null) {
            pinHash = nuevoPinHash;
            registrarAccesoExitoso();
            revoca = true;
        }
        if (nuevoActivo != null && nuevoActivo != activo) {
            activo = nuevoActivo;
            revoca |= !nuevoActivo;
        }
        if (revoca) {
            versionCredenciales++;
        }
        return revoca;
    }

    /** Issue #10: el token con version {@code version} sigue valiendo. */
    public boolean credencialesVigentes(long version) {
        return activo && versionCredenciales == version;
    }

    /** Forma canonica para buscar: "Mama" y "mama " son el mismo usuario. No valida (un login nunca da 422). */
    public static String claveDeBusqueda(String username) {
        return username == null ? "" : username.strip().toLowerCase(Locale.ROOT);
    }

    public static String normalizarUsername(String username) {
        String normalizado = claveDeBusqueda(username);
        if (!USERNAME.matcher(normalizado).matches()) {
            throw new ReglaNegocioException("USERNAME_INVALIDO",
                    "El usuario debe tener de 3 a 30 caracteres: letras, numeros, punto, guion o guion bajo");
        }
        return normalizado;
    }

    private static String validarNombre(String nombre) {
        if (nombre == null || nombre.isBlank() || nombre.strip().length() > NOMBRE_MAX) {
            throw new ReglaNegocioException("NOMBRE_INVALIDO", "El nombre es obligatorio (maximo 60 caracteres)");
        }
        return nombre.strip();
    }

    public boolean estaBloqueado(Instant ahora) {
        return bloqueadoHasta != null && ahora.isBefore(bloqueadoHasta);
    }

    public long minutosRestantesDeBloqueo(Instant ahora) {
        if (!estaBloqueado(ahora)) {
            return 0;
        }
        long segundos = Duration.between(ahora, bloqueadoHasta).toSeconds();
        return (segundos + 59) / 60;
    }

    public void registrarFallo(Instant ahora) {
        if (estaBloqueado(ahora)) {
            throw new IllegalStateException("No se cuentan intentos mientras el usuario esta bloqueado");
        }
        if (bloqueadoHasta != null) {
            bloqueadoHasta = null;      // el bloqueo anterior ya vencio: se empieza de cero
            intentosFallidos = 0;
        }
        intentosFallidos++;
        if (intentosFallidos >= MAX_INTENTOS_FALLIDOS) {
            bloqueadoHasta = ahora.plus(DURACION_BLOQUEO);
            intentosFallidos = 0;
        }
    }

    public void registrarAccesoExitoso() {
        intentosFallidos = 0;
        bloqueadoHasta = null;
    }

    public Long getId() {
        return id;
    }

    public String getNombre() {
        return nombre;
    }

    public String getUsername() {
        return username;
    }

    public String getPinHash() {
        return pinHash;
    }

    public Rol getRol() {
        return rol;
    }

    public boolean isActivo() {
        return activo;
    }

    public int getIntentosFallidos() {
        return intentosFallidos;
    }

    public Instant getBloqueadoHasta() {
        return bloqueadoHasta;
    }

    public long getVersionCredenciales() {
        return versionCredenciales;
    }
}
