# Administrador de herramientas remotas

Este módulo permite administrar los botones y aplicaciones que aparecen en Gestión Administrativa sin recompilar la APK. El servidor guarda la lista y protege los cambios con una contraseña validada del lado servidor.

## Archivos
- `Code.gs`: backend, sesiones temporales, validación de HTTPS, almacenamiento y autenticación.
- `Admin.html`: pantalla web adaptable a celular y escritorio.

## Puesta en marcha única en Google Apps Script

1. Crear un proyecto nuevo en https://script.google.com/ desde la cuenta Google que será propietaria del administrador.
2. Copiar el contenido de `Code.gs` en el archivo `Código.gs`.
3. Crear un archivo HTML llamado exactamente `Admin` y copiar el contenido de `Admin.html`.
4. En `configurarClaveInicial()`, reemplazar el texto `REEMPLAZAR_POR_TU_CLAVE_UNICA_DE_14_CARACTERES_O_MAS` por una contraseña única de al menos 14 caracteres. No usar una contraseña de otros servicios.
5. Guardar, ejecutar `configurarClaveInicial` desde el editor y aceptar los permisos. Después, volver a dejar el texto de ejemplo en el código y guardar. La contraseña se conserva como hash con sal en Propiedades del script; no queda guardada en texto plano.
6. Implementar > Nueva implementación > Aplicación web. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier persona** (la pantalla exige autenticación para administrar; la lista pública solo expone nombre, descripción, icono y URL de las herramientas).
7. Copiar la URL terminada en `/exec`.

## Integración con la aplicación

La URL de implementación debe incorporarse en el menú de Gestión Administrativa para:
- abrir la pantalla de administración;
- consultar la lista pública mediante `?data=tools&callback=...` y dibujar los botones remotos.

La integración final requiere esa URL real. No pegar una URL de prueba ni publicar una URL inventada. Después de conectar el endpoint, no se necesita una nueva APK para cambiar la lista de herramientas web.

## Cuentas y recursos

Cada acceso agregado guarda el correo de la cuenta propietaria y el tipo de recurso (planilla, carpeta, documento, formulario, aplicación web u otro). Esa selección sirve para identificar y ordenar los accesos; **no cambia la sesión de Google ni concede permisos automáticamente**. Google exige que la sesión que abre el enlace tenga acceso al archivo. Para usar recursos de otra cuenta sin cambiar la sesión del navegador, hace falta una integración de servidor autorizada para esa cuenta, que es un desarrollo separado.

Para actualizar el administrador ya desplegado, reemplazá el contenido de `Code.gs` y `Admin.html` con las versiones actuales de este repositorio y publicá una nueva versión de la misma implementación web, conservando la URL `/exec`. No ejecutes `configurarClaveInicial` si la contraseña ya está configurada: se conserva en las Propiedades del script.

## Seguridad y límites

- La contraseña nunca se envía a GitHub ni se guarda en texto plano.
- Las sesiones duran 30 minutos y se validan en el servidor.
- Se limita la cantidad de intentos de acceso y se bloquea temporalmente después de seis fallos.
- Las herramientas aceptan únicamente URL HTTPS, nombres únicos y hasta 60 elementos.
- Solo se pueden añadir aplicaciones web o enlaces. Las funciones que requieran permisos o capacidades nativas nuevas pueden necesitar una actualización de APK.
- El administrador se ejecuta como propietario de Apps Script: proteger el acceso de edición al proyecto y no compartirlo con usuarios no autorizados.
- Antes de usar en producción, verificar el despliegue desde un navegador móvil y comprobar que el menú público se actualiza correctamente.
