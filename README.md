# Blog Personal - TPF Virtualizacion e Infraestructura

Blog personal desarrollado como Trabajo Practico Final sobre dos contenedores LXC de Proxmox.

## Estado Actual

- CT Blog: Go + Caddy + frontend React/Tailwind, IP `192.168.100.200`.
- CT DB: MariaDB, IP `192.168.100.201`.
- Host Proxmox de prueba: `192.168.100.21`.
- Gateway/DNS de laboratorio: `192.168.100.1`.
- Runtime en LXC: solo Go, Caddy y MariaDB. Node.js se usa solo en la maquina de desarrollo para construir el frontend.

Tambien existe una variante NAP con Debian 12:

- CT Blog NAP actual: `172.16.90.221`.
- Sistema de servicios: `systemd`.
- Caddy escucha en `:80`; el reverse proxy de la NAP debe apuntar a `172.16.90.221:80`.
- La configuracion NAP esta en `infra/*.nap` y la guia operativa en `DEPLOY_NAP_DEBIAN.md`.

## Frontend

El primer frontend usaba Pico.css por CDN. Luego se reemplazo por una app React construida con Vite, Tailwind y componentes locales estilo shadcn/ui.

La decision fue experimental, pero el resultado quedo razonable para el entorno:

```text
blog/static/app/index.css    20.79 KB
blog/static/app/index.js    182.88 KB
blog/static/app/fonts/      fuentes self-hosted
```

El peso total de JS/CSS sin comprimir ronda los `205 KB`; ademas se self-hostean fuentes en `blog/static/app/fonts/`. El contenedor no ejecuta Node.js; Caddy sirve los assets estaticos generados.

Cambios visuales aplicados:

- Cards estilo dashboard para perfil, formulario y entradas.
- Botones proporcionados con iconos.
- Formulario de nueva entrada en barra lateral.
- Entradas del blog ocupando el espacio principal.
- El visor embebido de PDF fue eliminado; ahora hay una tarjeta compacta con boton para abrir el informe.

## Estructura

```text
TPF-Virtualizacion/
|-- blog/
|   |-- frontend/            # React + Tailwind + componentes estilo shadcn
|   |-- main.go              # Servidor Go y API JSON
|   |-- go.mod
|   |-- templates/
|   |   `-- index.html       # Monta la app React
|   `-- static/
|       |-- app/             # Build estatico React/Tailwind
|       |-- foto.jpg
|       `-- informe.pdf
|-- infra/
|   |-- Caddyfile
|   |-- Caddyfile.nap
|   |-- blog.env.nap
|   |-- blog.service.nap
|   |-- schema.sql
|   |-- grant-nap.sql
|   |-- mariadb-tpf-tuning.cnf
|   |-- mariadb-tpf-tuning.nap.cnf
|   `-- openrc-blog
|-- build.ps1
|-- DEPLOY_PROXMOX_LXC.md
|-- DEPLOY_NAP_DEBIAN.md
`-- README.md
```

## Datos a Personalizar

Antes de la entrega final, editar `infra/schema.sql` y reemplazar:

- `Nombre`
- `Apellido`
- `00000000`
- `alumno@universidad.edu`
- Carrera/universidad si corresponde

La password de laboratorio para `bloguser` es `TPFblog2026`.
Si se cambia, actualizar el mismo valor en `infra/schema.sql`, `infra/openrc-blog` y el fallback de `blog/main.go`.

## Dependencias

En la maquina de desarrollo:

- Go 1.22 o superior.
- Node.js + npm.
- OpenSSH/SCP en PowerShell.

En el CT DB:

```sh
apk update
apk add mariadb mariadb-client iproute2 openssh
```

En el CT Blog:

```sh
apk update
apk add caddy mariadb-client netcat-openbsd iproute2 openssh
```

En la NAP con Debian 12:

CT Blog:

```sh
apt update
apt install -y caddy mariadb-client openssh-server iproute2 netcat-openbsd
systemctl enable --now ssh
systemctl enable --now caddy
```

CT DB:

```sh
apt update
apt install -y mariadb-server mariadb-client openssh-server iproute2
systemctl enable --now ssh
systemctl enable --now mariadb
```

## Preparar el CT DB

Crear el contenedor `{DNI}DB` con 1 CPU, 128 MB RAM y 8 GB de disco.
Configurar IP estatica `192.168.100.201/24`, gateway `192.168.100.1` y DNS `192.168.100.1`.

Copiar configuracion desde Windows:

```powershell
scp infra\mariadb-tpf-tuning.cnf root@192.168.100.201:/etc/my.cnf.d/tpf-tuning.cnf
scp infra\schema.sql root@192.168.100.201:/root/schema.sql
```

Inicializar MariaDB en el CT DB:

```sh
/etc/init.d/mariadb setup
rc-update add mariadb default
rc-service mariadb start
mysql_secure_installation
mysql -u root -p < /root/schema.sql
```

Si MariaDB no escucha en `3306`, revisar que `skip-networking` este comentado en `/etc/my.cnf.d/mariadb-server.cnf`.

## Preparar el CT Blog

Crear el contenedor `{DNI}A` con 1 CPU, 128 MB RAM y 8 GB de disco.
Configurar IP estatica `192.168.100.200/24`, gateway `192.168.100.1` y DNS `192.168.100.1`.

Copiar infraestructura:

```powershell
scp infra\Caddyfile root@192.168.100.200:/etc/caddy/Caddyfile
scp infra\openrc-blog root@192.168.100.200:/etc/init.d/blog
ssh root@192.168.100.200 "chmod +x /etc/init.d/blog"
```

Probar conexion desde CT Blog a la DB:

```sh
mysql -h 192.168.100.201 -u bloguser -p blog_db
```

Password:

```text
TPFblog2026
```

## Build y Deploy

Desde PowerShell, en la raiz del repo:

```powershell
cd I:\TPF-Virtualizacion
.\build.ps1 -Deploy
```

Para NAP Debian, si tenes SSH/ruta directa al CT Blog:

```powershell
.\build.ps1 -Deploy -Env nap -BlogIP 172.16.90.221
```

Si tu PC no llega por SSH al CT de la NAP, compilar funciona igual, pero el copiado debe hacerse desde una maquina con ruta a `172.16.90.221:22`.

El script:

1. Construye React/Tailwind con Vite.
2. Genera `blog/static/app/index.css` y `blog/static/app/index.js`.
3. Compila Go para Linux/amd64.
4. Detiene el servicio `blog` en el CT.
5. Sube el binario como `blog.new`, lo mueve a `/var/www/blog/blog` y le da permisos.
6. Sube `templates/` y `static/`.
7. Arranca nuevamente `blog`.

Si se cambia Caddy o el servicio del sistema, copiar esos archivos manualmente:

- Laboratorio Alpine: `infra/openrc-blog`.
- NAP Debian: `infra/blog.service.nap` y `infra/blog.env.nap`.

## Servicios

En el CT Blog:

```sh
rc-update add blog default
rc-update add caddy default
rc-service blog restart
rc-service caddy restart
```

En el CT DB:

```sh
rc-update add mariadb default
rc-service mariadb restart
```

## Verificacion

Desde el CT Blog:

```sh
wget -qO- http://127.0.0.1:8000/api/page-data
wget -qO- http://127.0.0.1/ | head -20
```

Desde Windows o navegador:

```text
http://192.168.100.200/
```

Assets principales:

```sh
ls -l /var/www/blog/static/app/
```

Deberian existir:

```text
index.css
index.js
fonts/
```

## Documentacion Detallada

La bitacora completa del despliegue, problemas encontrados y correcciones esta en:

```text
DEPLOY_PROXMOX_LXC.md
DEPLOY_NAP_DEBIAN.md
```
