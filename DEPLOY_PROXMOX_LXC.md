# Documentacion de despliegue en Proxmox LXC

Este documento resume el procedimiento realizado para dejar funcionando el blog personal en dos contenedores LXC de Proxmox.

## 1. Infraestructura usada

Se usaron dos contenedores LXC Alpine dentro del nodo Proxmox local:

- Proxmox host: `192.168.100.21`
- CT Blog: `192.168.100.200`
- CT DB: `192.168.100.201`
- Gateway/DNS de laboratorio: `192.168.100.1`

La aplicacion quedo dividida asi:

- CT Blog: aplicacion Go + Caddy.
- CT DB: MariaDB.

## 2. Encendido y verificacion inicial

Primero se verifico el estado de los contenedores desde la shell de Proxmox:

```sh
pct list
```

Los contenedores aparecian detenidos, por lo que se iniciaron:

```sh
pct start ID_CT_DB
pct start ID_CT_BLOG
```

Luego se comprobo conectividad desde Windows hacia Proxmox y hacia los CT:

```powershell
ping 192.168.100.21
ping 192.168.100.200
ping 192.168.100.201
```

## 3. Instalacion de dependencias

Los contenedores deben estar encendidos para instalar paquetes.

### CT DB

En el contenedor de base de datos se instalaron MariaDB y el cliente:

```sh
apk update
apk add mariadb mariadb-client
```

Tambien se instalo `iproute2` para tener el comando `ss`:

```sh
apk add iproute2
```

### CT Blog

En el contenedor del blog se instalaron Caddy, el cliente MariaDB y herramientas de diagnostico:

```sh
apk update
apk add caddy mariadb-client
apk add netcat-openbsd
apk add iproute2
```

`netcat-openbsd` se uso para probar el puerto `3306` de MariaDB desde el CT Blog.

## 4. Habilitacion de SSH en los contenedores

Al intentar copiar archivos desde Windows con `scp`, aparecio:

```text
ssh: connect to host 192.168.100.201 port 22: Connection refused
```

Esto ocurrio porque Alpine no tenia SSH habilitado. Se instalo y arranco OpenSSH dentro de los contenedores:

```sh
apk add openssh
rc-update add sshd default
rc-service sshd start
```

Luego se edito:

```sh
nano /etc/ssh/sshd_config
```

Y se dejaron estas opciones:

```text
PermitRootLogin yes
PasswordAuthentication yes
```

Despues se reinicio SSH:

```sh
rc-service sshd restart
```

Desde PowerShell se probo:

```powershell
ssh root@192.168.100.201
ssh root@192.168.100.200
```

La primera conexion pide confirmar la clave del host. Se respondio:

```text
yes
```

## 5. Configuracion del CT DB

Desde Windows se copiaron al CT DB los archivos de configuracion:

```powershell
scp infra\mariadb-tpf-tuning.cnf root@192.168.100.201:/etc/my.cnf.d/tpf-tuning.cnf
scp infra\schema.sql root@192.168.100.201:/root/schema.sql
```

Se verifico que estuvieran dentro del contenedor:

```sh
ls -l /etc/my.cnf.d/tpf-tuning.cnf
ls -l /root/schema.sql
cat /etc/my.cnf.d/tpf-tuning.cnf
```

Luego se inicializo y arranco MariaDB:

```sh
/etc/init.d/mariadb setup
rc-update add mariadb default
rc-service mariadb start
mysql_secure_installation
```

Se cargo el schema del proyecto:

```sh
mysql -u root -p < /root/schema.sql
```

El schema crea:

- Base de datos `blog_db`.
- Tabla `datos_personales`.
- Tabla `entradas`.
- Usuario `bloguser` autorizado desde `192.168.100.200`.
- Password de laboratorio `TPFblog2026`.

## 6. Correccion de MariaDB para aceptar conexiones remotas

Desde el CT Blog se probo el puerto de MariaDB:

```sh
nc -vz 192.168.100.201 3306
```

Primero devolvia:

```text
Connection refused
```

En el CT DB se encontro que MariaDB estaba iniciado pero no escuchaba por TCP. Se reviso:

```sh
rc-service mariadb status
ss -lntp | grep 3306
grep -R "skip-networking\|bind-address\|port" /etc/my.cnf /etc/my.cnf.d/*
```

El problema era:

```text
/etc/my.cnf.d/mariadb-server.cnf:skip-networking
```

Esa opcion desactiva el puerto TCP. Se comento la linea:

```sh
cp /etc/my.cnf.d/mariadb-server.cnf /etc/my.cnf.d/mariadb-server.cnf.bak
sed -i 's/^skip-networking/#skip-networking/' /etc/my.cnf.d/mariadb-server.cnf
rc-service mariadb restart
```

Despues el puerto quedo disponible:

```sh
nc -vz 192.168.100.201 3306
```

Resultado esperado:

```text
succeeded
```

## 7. Correccion de permisos del usuario MariaDB

Al probar la conexion desde el CT Blog aparecio:

```text
Host '192.168.100.200' is not allowed to connect to this MariaDB server
```

En el CT DB se entro como root:

```sh
mysql -u root -p
```

Y se confirmo/creo el usuario remoto:

```sql
CREATE USER IF NOT EXISTS 'bloguser'@'192.168.100.200' IDENTIFIED BY 'TPFblog2026';
ALTER USER 'bloguser'@'192.168.100.200' IDENTIFIED BY 'TPFblog2026';
GRANT SELECT, INSERT, UPDATE, DELETE ON blog_db.* TO 'bloguser'@'192.168.100.200';
FLUSH PRIVILEGES;
```

Tambien se verifico que existiera la base. Cuando aparecio:

```text
Unknown database 'blog_db'
```

se ejecuto nuevamente:

```sh
mysql -u root -p < /root/schema.sql
```

Finalmente, desde el CT Blog la conexion funciono:

```sh
mysql -h 192.168.100.201 -u bloguser -p blog_db
```

Password:

```text
TPFblog2026
```

## 8. Configuracion del CT Blog

Desde Windows se copiaron los archivos de infraestructura al CT Blog:

```powershell
scp infra\Caddyfile root@192.168.100.200:/etc/caddy/Caddyfile
scp infra\openrc-blog root@192.168.100.200:/etc/init.d/blog
ssh root@192.168.100.200 "chmod +x /etc/init.d/blog"
```

Se compilo y subio la aplicacion:

```powershell
.\build.ps1 -Deploy
```

El script realiza:

- Descarga/ordena dependencias Go.
- Compila binario Linux/amd64.
- Sube el binario a `/var/www/blog/blog`.
- Sube `templates/`.
- Sube `static/`.

Se verifico dentro del CT Blog:

```sh
ls -l /var/www/blog/
ls -l /var/www/blog/blog
ls -l /var/www/blog/templates/
ls -l /var/www/blog/static/
```

## 9. Correccion del template HTML

El servicio `blog` inicialmente quedaba en estado `crashed`.

El log mostraba:

```text
template: index.html:178: missing value for range
```

La causa era que en `index.html` habia un comentario HTML con:

```text
{{range}}
```

Go Templates interpreta acciones aunque esten dentro de comentarios HTML. Se corrigio el comentario y se volvio a desplegar:

```powershell
.\build.ps1 -Deploy
```

Luego el servicio arranco correctamente:

```sh
rc-service blog restart
rc-service blog status
```

## 10. Arranque de servicios del CT Blog

Se habilitaron los servicios al inicio:

```sh
rc-update add blog default
rc-update add caddy default
```

Y se arrancaron:

```sh
rc-service blog start
rc-service caddy start
```

Se verificaron:

```sh
rc-service blog status
rc-service caddy status
```

## 11. Diagnostico de Caddy

La app Go respondia correctamente en:

```sh
wget -qO- http://127.0.0.1:8000/ | head -20
```

Pero al principio Caddy no respondia en:

```sh
wget -qO- http://127.0.0.1/ | head -20
```

Se valido la configuracion:

```sh
caddy validate --config /etc/caddy/Caddyfile
```

Tambien se probo Caddy manualmente:

```sh
caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
```

Con Caddy corriendo, `http://127.0.0.1/` devolvio el HTML del blog.

Luego se dejo funcionando como servicio:

```sh
mkdir -p /var/log/caddy
chown -R caddy:caddy /var/log/caddy
rc-service caddy restart
rc-service caddy status
```

## 12. Verificacion final

Desde el CT Blog:

```sh
wget -qO- http://127.0.0.1:8000/ | head -20
wget -qO- http://127.0.0.1/ | head -20
ss -lntp
```

Desde Windows o navegador:

```text
http://192.168.100.200/
```

La URL final quedo funcionando correctamente.

## 13. Reinicio de contenedores

Desde la shell de Proxmox se reiniciaron o se pueden reiniciar con:

```sh
pct list
pct reboot ID_CT_DB
pct reboot ID_CT_BLOG
```

Luego se verifica que los servicios queden activos:

En CT DB:

```sh
rc-update show | grep mariadb
rc-service mariadb status
```

En CT Blog:

```sh
rc-update show | grep blog
rc-update show | grep caddy
rc-service blog status
rc-service caddy status
```

Finalmente se vuelve a probar:

```text
http://192.168.100.200/
```

## 14. Estado final

El despliegue quedo funcionando con:

- MariaDB en `192.168.100.201:3306`.
- Usuario MariaDB `bloguser`.
- Base `blog_db`.
- Blog Go escuchando internamente en `127.0.0.1:8000`.
- Caddy publicando el sitio en `192.168.100.200:80`.
- Servicios configurados para iniciar automaticamente con OpenRC.

## 15. Experimentacion de frontend

Luego del despliegue inicial se probo cambiar el frontend original basado en Pico.css por una interfaz React/Tailwind inspirada en shadcn/ui.

El cambio se hizo sin modificar la arquitectura de runtime de los contenedores:

- Node.js y npm se usan solo en la maquina de desarrollo.
- El CT Blog no ejecuta Node.js.
- Vite genera archivos estaticos en `blog/static/app/`.
- Go sigue sirviendo la pagina principal y Caddy sigue exponiendo el puerto 80.

Se agrego una API JSON en Go:

```text
GET /api/page-data
```

Esa ruta entrega al frontend:

- Datos personales.
- Entradas del blog.
- Mensaje flash, si existe.

El template `blog/templates/index.html` quedo como un HTML minimo que carga:

```html
<link rel="stylesheet" href="/static/app/index.css">
<script type="module" src="/static/app/index.js"></script>
```

El build final medido fue:

```text
index.css    20.79 KB
index.js    182.88 KB
fonts/      fuentes self-hosted
```

El peso total de JS/CSS sin comprimir ronda los `205 KB`; ademas se generan fuentes self-hosted en `blog/static/app/fonts/`. `npm audit` quedo sin vulnerabilidades luego de actualizar Vite.

Durante el deploy aparecio un problema: el frontend se copiaba, pero el binario Go no se podia sobrescribir mientras el servicio estaba ejecutandose:

```text
scp.exe: dest open "/var/www/blog/blog": Failure
```

Se corrigio `build.ps1` para detener `blog`, subir el binario como `blog.new`, moverlo a `/var/www/blog/blog`, dar permisos y volver a iniciar el servicio.

Tambien se elimino el visor embebido del PDF porque ocupaba demasiado espacio y no era visualmente prolijo. El informe quedo como una tarjeta compacta en la barra lateral con un boton para abrir el PDF en una pestaña nueva.
