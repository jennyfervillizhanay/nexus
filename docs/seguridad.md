# Seguridad y permisos

El alcance es una aplicación local de demostración profesional. No se declara certificación ni preparación completa para producción.

## Acceso

La instalación genera una contraseña aleatoria de 14 caracteres utilizando un generador criptográfico. Se conserva únicamente como credencial legible en `.local/access.json` (modo 0600, directorio 0700). PostgreSQL guarda Argon2id. Reiniciar o volver a ejecutar la semilla no cambia la contraseña.

Las sesiones se guardan en el servidor durante ocho horas. La cookie es HttpOnly y SameSite=Strict, limitada a `/api`. En HTTP local no se activa `Secure`; un despliegue HTTPS debe establecer `COOKIE_SECURE=true`. Cerrar sesión elimina la sesión del servidor; cambiar contraseña invalida las otras sesiones. El script local de restablecimiento invalida todas las sesiones del usuario.

Toda modificación exige el origen exacto de `WEB_ORIGIN`. Las operaciones autenticadas exigen además `X-CSRF-Token`, cuyo valor se obtiene al iniciar sesión o consultar `/api/auth/me`. Se limitan a diez los intentos fallidos de login por dirección durante diez minutos. Ese limitador vive en memoria: se reinicia con el proceso y no sustituye un limitador distribuido para producción.

## Roles

| Rol | Lectura | Ejecutar / cancelar / probar conexión | Editar y publicar | Usuarios y espacio |
|---|---|---|---|---|
| Administrador | Sí | Sí | Sí | Sí |
| Editor | Sí | Sí | Sí | No |
| Operador | Sí | Sí | No | No |
| Consulta | Sí | No | No | No |

Todos pueden gestionar su perfil y preferencias. La API valida cada permiso. Las operaciones de lectura se filtran por el espacio del usuario; un identificador de otro espacio devuelve 404. La gestión de usuarios se limita al espacio actual.

## Datos y secretos

Las configuraciones de adaptadores se cifran con AES-256-GCM y una clave privada en `.local/key`. La API no devuelve el contenido cifrado ni sus secretos. Los errores inesperados de infraestructura usan un mensaje genérico. El historial conserva sólo los mensajes de diagnóstico necesarios; los resultados de sincronización sí contienen los datos sintéticos autorizados del espacio.

Los archivos se reciben en memoria con límites explícitos; no se usan rutas suministradas por el usuario para escribir en el sistema. Las consultas son parametrizadas; los destinos y columnas están permitidos expresamente. No existe consola SQL, ejecución de terminal, `eval` o motor de expresiones arbitrarias. Los detalles de límites se describen en `motor-y-sincronizacion.md`.

Los servicios sólo se publican en loopback. PostgreSQL y Redis no están expuestos a interfaces públicas. Redis no tiene contraseña en la configuración local y depende del aislamiento local: no usar esta configuración en una máquina multiusuario no confiable ni en una red compartida.

## Antes de producción

Añadir HTTPS, proxy y cabeceras CSP ajustadas para los recursos de la UI, rate limiting distribuido, almacenamiento/rotación de secretos, copias de seguridad y restauración probadas, políticas de retención, gestión de membresías de varios espacios, monitorización y una revisión independiente de seguridad. Las sesiones expiradas permanecen hasta una limpieza de mantenimiento; no conceden acceso después de su vencimiento.
