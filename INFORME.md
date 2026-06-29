# Trabajo Práctico Final — Virtualización

**Implementación de un Blog Personal sobre Contenedores LXC en Proxmox**

| | |
|---|---|
| **Universidad** | Universidad Tecnológica Nacional — Facultad Regional Tucumán |
| **Carrera** | Ingeniería en Sistemas de Información |
| **Materia** | Virtualización |
| **Docente** | Luis Maria Carriles |
| **Estudiante** | Felipe Rocha |
| **DNI** | 44189119 |
| **Legajo** | 52655 |
| **Modalidad** | Individual |
| **Fecha** | Junio de 2026 |

---

## 1. Introducción

El presente informe documenta el Trabajo Práctico Final de la materia Virtualización. La
consigna estableció implementar un servicio de blog personal sobre infraestructura de
contenedores en Proxmox, mostrando datos personales del alumno, una imagen de perfil,
publicaciones actualizables y el informe final en PDF disponible desde el propio sitio.

La solución cumple esos requerimientos y separa la aplicación de la base de datos en dos
contenedores LXC independientes. A diferencia de otras implementaciones del mismo trabajo,
se optó deliberadamente por un **backend compilado en Go** servido como un único binario,
con **Caddy** como servidor web y proxy inverso, y un frontend **React** construido con Vite.
Esta decisión persigue un consumo de recursos mínimo, acorde a la fuerte restricción de
hardware de los contenedores (128 MB de RAM, 1 CPU, 8 GB de disco), evitando ejecutar
ningún runtime interpretado del lado del servidor.

Como funcionalidad adicional por decisión propia, se incorporó un **panel de administración
protegido por autenticación**, que permite publicar y eliminar entradas y cambiar la foto de
perfil sin acceder por consola al servidor.

## 2. Contexto

La virtualización permite ejecutar múltiples entornos aislados sobre una misma infraestructura
física. En este trabajo se utilizó Proxmox VE como plataforma de administración de
contenedores LXC, lo que permitió crear servicios independientes con recursos acotados de
CPU, memoria, disco y red.

El caso de uso elegido fue un blog personal. Aunque funcionalmente es una aplicación simple,
resulta adecuada para aplicar los conceptos centrales de la materia: creación de contenedores,
direccionamiento IP, instalación y configuración de servicios, exposición mediante proxy
inverso, comunicación entre contenedores y despliegue de una aplicación web completa.

## 3. Objetivos

### 3.1. Objetivo General

Implementar un blog personal funcional sobre contenedores LXC administrados con Proxmox,
separando la aplicación web de la base de datos y publicando el servicio mediante un proxy
inverso.

### 3.2. Objetivos Específicos

- Crear y configurar dos contenedores LXC: uno para la aplicación y otro para la base de datos.
- Instalar y configurar MariaDB como motor de persistencia.
- Desarrollar un backend en Go que exponga la API del blog y sirva la aplicación.
- Construir un frontend con React, Vite y Tailwind CSS para la interfaz de usuario.
- Configurar Caddy como servidor web y proxy inverso hacia el backend.
- Implementar autenticación para las operaciones administrativas (publicar, borrar, cambiar foto).
- Publicar el informe del trabajo práctico en formato PDF desde el propio sitio.
- Optimizar la implementación para operar dentro de la restricción de 128 MB de RAM.

## 4. Marco Teórico

### 4.1. Virtualización y Contenedores LXC

La virtualización consiste en abstraer los recursos físicos para ejecutar sistemas aislados sobre
un mismo host. A diferencia de una máquina virtual completa, un contenedor LXC comparte el
kernel del sistema anfitrión pero mantiene su propio espacio de procesos, red, sistema de
archivos y configuración. Esto los hace livianos y adecuados para servicios pequeños. En este
trabajo se asignaron recursos limitados a cada contenedor (128 MB de RAM, 1 CPU y 8 GB de
disco), lo que exigió una implementación simple y eficiente.

### 4.2. Proxmox VE

Proxmox VE es una plataforma de virtualización que permite administrar máquinas virtuales y
contenedores desde una interfaz web. En este proyecto se utilizó para crear los contenedores,
asignar recursos, configurar la red y operar los servicios. Cada contenedor recibió un nombre
asociado al DNI del alumno (`44189119A` y `44189119DB`) y una dirección IP estática dentro de la
red `172.16.90.0/24` de la NAP.

### 4.3. Arquitectura Web

La aplicación se organizó en tres capas:

- **Frontend:** interfaz de usuario construida con React, Vite y Tailwind CSS, compilada a
  archivos estáticos.
- **Backend:** servidor HTTP y API JSON desarrollado en Go, que además renderiza la página
  inicial y sirve los archivos estáticos.
- **Base de datos:** persistencia en MariaDB, alojada en un contenedor separado.

El frontend consume la API mediante rutas bajo `/api`; el backend procesa la lógica de negocio
y la base de datos conserva la información persistente.

### 4.4. Proxy Inverso

Caddy se utilizó como servidor web y proxy inverso. Expone un único punto de entrada HTTP en
el puerto 80 y redirige las solicitudes hacia el binario Go, que escucha internamente en
`127.0.0.1:8000`. Esto mantiene oculto el puerto interno del backend y simplifica el acceso
desde el navegador. Caddy fue elegido por su configuración mínima y su soporte de HTTPS
automático mediante Let's Encrypt, útil para la exposición pública del sitio.

### 4.5. Go como Backend Compilado

A diferencia de los stacks interpretados (PHP, Python/FastAPI), Go compila a un único binario
estático sin dependencias de runtime. El contenedor de aplicación no necesita instalar Node.js,
Python ni intérpretes: solo ejecuta el binario y Caddy. Esto reduce el footprint de memoria y
elimina toda una capa de gestión de dependencias en producción, lo que encaja con la
restricción de 128 MB de RAM.

## 5. Desarrollo del Proyecto

### 5.1. Planificación

El desarrollo se organizó en fases: base de datos, backend, frontend, servidor web,
autenticación, publicación del informe y acceso externo. Esta división permitió validar cada
capa de manera independiente antes de integrarlas. Para acelerar las pruebas se montó primero
un entorno de laboratorio local en Proxmox y luego se preparó la configuración para el
despliegue final.

### 5.2. Infraestructura Implementada

| Contenedor | Nombre | IP | Puerto | Servicios |
|---|---|---|---|---|
| Aplicación | `44189119A` | `172.16.90.221` | 80 | Caddy, frontend React (estático), backend Go |
| Base de datos | `44189119DB` | `172.16.90.222` | 3306 | MariaDB |

*Tabla 1: Contenedores utilizados en la implementación.*

Ambos contenedores corren **Debian 12** dentro de la red `172.16.90.0/24` de la NAP, con 1 CPU,
128 MB de RAM y 8 GB de disco. El contenedor de aplicación concentra el servidor web y el
backend; el de base de datos queda aislado para mantener la persistencia separada y el backend se
conecta a él mediante la red interna (`172.16.90.222:3306`). El sitio se publica externamente en
`https://nap.frt.utn.edu.ar/44189119`.

### 5.3. Pila Tecnológica

| Componente | Tecnología |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS y componentes propios (estilo shadcn/ui) |
| Backend | Go 1.22 (servidor HTTP estándar `net/http`) |
| Driver de base de datos | `github.com/go-sql-driver/mysql` |
| Base de datos | MariaDB |
| Servidor web / proxy inverso | Caddy |
| Infraestructura | Proxmox VE con contenedores LXC (Debian 12) |
| Gestión de servicios | systemd |
| Control de versiones y despliegue | Git + GitHub |
| Autenticación | Sesión por cookie `HttpOnly` con token aleatorio |

*Tabla 2: Tecnologías utilizadas.*

### 5.4. Backend

El backend fue desarrollado en Go con la biblioteca estándar `net/http`, sin frameworks
externos. Al iniciar, establece la conexión a MariaDB, carga las plantillas HTML y registra las
rutas. La configuración se toma íntegramente de variables de entorno, con valores por defecto
para el entorno de desarrollo:

| Variable | Propósito |
|---|---|
| `DB_DSN` | Cadena de conexión a MariaDB (usuario, contraseña, host, base) |
| `LISTEN_ADDR` | Dirección y puerto de escucha del binario (`127.0.0.1:8000`) |
| `ADMIN_USER` | Usuario del autor para el panel de administración |
| `ADMIN_PASSWORD` | Contraseña del autor para el panel de administración |

El binario se compila para `linux/amd64` con `CGO_ENABLED=0`, generando un ejecutable estático
que no requiere bibliotecas del sistema. Las estructuras de datos principales son `Perfil`
(datos personales), `Entrada` (publicaciones) y `PageData` (la respuesta combinada que consume
el frontend).

### 5.5. API

La API expone rutas públicas de lectura y rutas protegidas de administración. Las operaciones
de publicación, borrado y cambio de foto, junto con la sesión, requieren autenticación.

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/` | Renderiza la página principal (monta la app React). |
| `GET` | `/api/page-data` | Devuelve perfil, entradas y mensaje flash en JSON. |
| `GET` | `/api/session` | Indica si la sesión actual está autenticada. |
| `POST` | `/login` | Valida usuario y contraseña; entrega una cookie de sesión. |
| `POST` | `/logout` | Cierra la sesión e invalida la cookie. |
| `POST` | `/nueva-entrada` | Crea una entrada. **Requiere autenticación.** |
| `DELETE` | `/api/entradas/{id}` | Elimina una entrada. **Requiere autenticación.** |
| `POST` | `/cambiar-foto` | Actualiza la foto de perfil (máx. 2 MB). **Requiere autenticación.** |
| `GET` | `/static/*` | Sirve los archivos estáticos (build de React, foto, PDF). |

*Tabla 3: Puntos de acceso del backend.*

### 5.6. Modelo de Datos

La base de datos `blog_db` (codificación `utf8mb4`) utiliza dos tablas:

| Tabla | Propósito |
|---|---|
| `datos_personales` | Nombre, apellido, DNI, email, carrera, universidad y URL de foto. Se usa un único registro fijo (`id = 1`). |
| `entradas` | Publicaciones del blog: título, contenido y fecha de creación. |

*Tabla 4: Tablas principales de MariaDB.*

El acceso de la aplicación a la base se realiza con un usuario dedicado (`bloguser`) con permisos
acotados (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) y restringido por host a la IP del contenedor
de aplicación, siguiendo el principio de mínimo privilegio.

### 5.7. Frontend

El frontend fue construido con React, Vite y Tailwind CSS, con componentes propios de estilo
shadcn/ui (tarjetas, botones, inputs). La aplicación obtiene todos sus datos de
`/api/page-data` y renderiza:

- La ficha personal con foto, DNI, carrera, universidad y email.
- El listado de entradas, ordenadas de la más reciente a la más antigua.
- El formulario de publicación y el panel de administración (visibles solo con sesión iniciada).
- Una tarjeta con acceso al informe del trabajo práctico en PDF.

El build se genera en la máquina de desarrollo (el contenedor no ejecuta Node.js) y produce
`index.css` e `index.js`, servidos como archivos estáticos. El peso total ronda los 190 KB sin
comprimir.

### 5.8. Autenticación y Administración del Blog

Las operaciones administrativas están protegidas por un esquema de sesión propio:

- El login compara usuario y contraseña contra las variables de entorno mediante una
  **comparación en tiempo constante** (`crypto/subtle`), para no filtrar información por timing.
- Si las credenciales son válidas, se genera un **token aleatorio de 32 bytes** y se entrega en
  una cookie `HttpOnly` con `SameSite=Lax` y vigencia de 12 horas.
- Un middleware (`requireAuth`) verifica la cookie en cada operación protegida y rechaza con
  `401 No autorizado` si la sesión no es válida.
- El frontend consulta `/api/session` al cargar y muestra u oculta los controles de
  administración (publicar, borrar, cambiar foto) según corresponda.

Esto permite que cualquier visitante lea el blog, pero solo el autor pueda modificarlo, sin
necesidad de acceder por consola al servidor.

### 5.9. Servidor Web y Proxy Inverso (Caddy)

Caddy sirve los archivos estáticos desde `/var/www/blog` y reenvía el resto de las solicitudes
al binario Go:

```caddy
handle /static/* {
    root * /var/www/blog
    file_server
}
handle {
    reverse_proxy 127.0.0.1:8000
}
```

Se limita el tamaño del cuerpo de las peticiones a 2 MB (para la carga de foto) y se registran
los accesos en `/var/log/caddy/access.log`.

### 5.10. Publicación del Informe

La consigna requiere que el informe en PDF esté disponible desde el blog. El archivo se aloja en
`/var/www/blog/static/informe.pdf` y Caddy lo sirve bajo `/static/informe.pdf`. El frontend
incluye una tarjeta con un botón que abre el PDF en una pestaña nueva.

### 5.11. Despliegue y Automatización

El despliegue se apoya en un **repositorio Git alojado en GitHub** como punto intermedio entre la
máquina de desarrollo y el contenedor, evitando instalar herramientas de compilación en el
servidor. El procedimiento es:

1. **En la máquina de desarrollo:** un script de PowerShell (`build.ps1`) compila el frontend
   React/Tailwind con Vite y el binario Go para `linux/amd64` (estático, `CGO_ENABLED=0`).
2. Los artefactos resultantes —binario, plantillas y archivos estáticos— se versionan y se
   publican con `git push` al repositorio remoto.
3. **En el contenedor de aplicación (CT Blog):** se obtienen los cambios con `git pull`, de modo
   que **al servidor solo llegan el binario compilado y los assets**, nunca el código fuente ni
   herramientas de build.
4. Se reinicia el servicio para tomar la nueva versión (`systemctl restart blog`).

De esta forma el contenedor solo necesita `git` y no ejecuta Node.js ni el compilador de Go: la
separación entre la construcción (en la PC) y la ejecución (en el contenedor) se mantiene intacta.
En la NAP el servicio se gestiona con **systemd** (unidad `blog.service`), que toma las variables
de entorno desde `/etc/blog/blog.env`. El script de build admite además seleccionar el entorno de
destino mediante el parámetro `-Env`.

### 5.12. Publicación bajo un Prefijo de URL (Acceso Externo)

El acceso externo al blog se realiza a través del dominio `nap.frt.utn.edu.ar`, donde un proxy
inverso de la facultad (que además resuelve el HTTPS) reenvía las solicitudes al contenedor de
aplicación bajo el prefijo correspondiente al DNI. La URL pública del blog es:

```
https://nap.frt.utn.edu.ar/44189119
```

Como la aplicación originalmente servía todo desde la raíz (`/static/...`, `/api/...`), publicarla
bajo el prefijo `/44189119` requirió que **todas las URLs que genera el navegador** lo incluyeran;
de lo contrario los assets y las llamadas a la API se pedían a la raíz del dominio y devolvían 404
(pantalla en blanco). La solución se diseñó para funcionar sin importar si el proxy externo
conserva o elimina el prefijo al reenviar:

- **Backend (Go):** lee el prefijo desde la variable de entorno `BASE_PREFIX` (vacía en el entorno
  de pruebas, `/44189119` en la NAP) y lo inyecta en la plantilla HTML, tanto en los enlaces al
  *bundle* (`<link>`/`<script>`) como en una variable global de JavaScript (`window.__BASE_PREFIX__`).
- **Frontend (React):** lee ese valor y lo antepone a todas las llamadas `fetch`, acciones de
  formulario, enlaces al PDF y a la imagen de perfil.
- **Vite:** se configuró `base: "./"` para que las `url()` de las fuentes en el CSS queden relativas
  y resuelvan correctamente bajo el prefijo, sin necesidad de una compilación distinta por entorno.
- **Caddy:** mediante la directiva `uri strip_prefix /44189119` elimina el prefijo si el proxy
  externo lo reenvía; si el proxy ya lo quitó, la directiva no tiene efecto. Así las rutas internas
  (`/`, `/static`, `/api`) coinciden en ambos casos.

Este enfoque mantiene un único binario y un único *build* del frontend válidos para los dos
entornos, diferenciados solo por el valor de `BASE_PREFIX`.

## 6. Pruebas Realizadas

Las pruebas se enfocaron en validar cada capa y su integración:

- Acceso a la página principal y carga de las publicaciones desde la API.
- Inicio y cierre de sesión del administrador.
- Creación y eliminación de publicaciones (con y sin sesión, verificando el rechazo `401`).
- Cambio de la foto de perfil.
- Conexión del backend con MariaDB en el contenedor separado.
- Funcionamiento del proxy inverso de Caddy hacia el binario Go.
- Validación del manejo del prefijo de URL (`/44189119`): se verificó que los enlaces de los
  assets y las llamadas a la API se construyan con el prefijo correspondiente para el acceso a
  través de `https://nap.frt.utn.edu.ar/44189119`.
- Persistencia de los datos tras reiniciar los contenedores.

## 7. Resultado Final

El resultado es un blog personal desplegable sobre Proxmox, con separación entre aplicación y
base de datos. La aplicación permite leer y administrar publicaciones, mostrar los datos
personales del alumno, cambiar la foto de perfil y descargar el informe del trabajo práctico.

La arquitectura cumple con los requerimientos de la consigna:

- Datos personales del alumno.
- Imagen de perfil configurable.
- Página principal actualizable mediante entradas.
- Informe final disponible en PDF desde el blog.
- Uso de dos contenedores LXC en Proxmox.
- Base de datos MariaDB separada de la aplicación.
- Exposición web mediante proxy inverso.

## 8. Conclusión

El trabajo permitió integrar los conceptos de virtualización con el desarrollo y despliegue de
una aplicación web real. La separación en contenedores facilitó aislar responsabilidades: uno
dedicado a la aplicación y otro a la persistencia.

La elección de un backend compilado en Go, junto con Caddy como proxy inverso, resultó
especialmente apropiada para la restricción de 128 MB de RAM: el contenedor de aplicación no
ejecuta ningún intérprete y todo el servidor se reduce a un único binario estático más Caddy.
El frontend React, construido en la máquina de desarrollo, se publica como archivos estáticos,
de modo que el contenedor tampoco necesita Node.js.

Durante el desarrollo se tomaron decisiones para adecuarse al entorno: mover todo el toolchain
(Node y Go) a la máquina de desarrollo y transferir únicamente el binario y los assets; detener
el servicio antes de reemplazar el binario para evitar el error de archivo en uso; y aplicar un
ajuste de configuración de MariaDB acorde a la memoria disponible.

El principal desafío del despliegue final fue la publicación bajo el prefijo de URL
`/44189119` impuesto por el proxy de la NAP: las rutas absolutas de los assets y de la API
quedaban fuera del prefijo y devolvían 404. Se resolvió inyectando el prefijo desde el backend
(`BASE_PREFIX`) hacia el frontend y la plantilla, usando rutas relativas para las fuentes y
agregando un `strip_prefix` en Caddy, de modo que la misma compilación funciona tanto en el
entorno de pruebas como detrás del proxy de la facultad.

Por fuera de la consigna, se incorporó por decisión propia un panel de administración protegido
por autenticación, que habilita publicar, eliminar entradas y cambiar la foto de perfil
directamente desde el sitio, sin acceso por consola.
