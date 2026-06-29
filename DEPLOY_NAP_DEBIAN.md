# Despliegue NAP con Debian 12

Esta guia es para el entorno NAP usando contenedores Debian 12. El laboratorio local Alpine queda documentado aparte en `DEPLOY_PROXMOX_LXC.md`.

## 1. Red NAP

CT Blog actual:

```text
Hostname: 44189119A
IP: 172.16.90.221/24
Gateway: 172.16.90.1
DNS: use host settings
```

Para el reverse proxy externo de la NAP, informar:

```text
Backend HTTP: 172.16.90.221:80
```

La app Go no se expone directamente. Caddy escucha en `:80` y reenvia a `127.0.0.1:8000`.

## 2. Dependencias CT Blog

En el CT Blog Debian:

```sh
apt update
apt install -y caddy mariadb-client openssh-server iproute2 netcat-openbsd
systemctl enable --now ssh
systemctl enable --now caddy
mkdir -p /var/www/blog /etc/blog /var/log/caddy
chown -R caddy:caddy /var/log/caddy
```

Verificacion:

```sh
systemctl status ssh
systemctl status caddy
ss -lntp
```

## 3. Dependencias CT DB

En el CT DB Debian:

```sh
apt update
apt install -y mariadb-server mariadb-client openssh-server iproute2
systemctl enable --now ssh
systemctl enable --now mariadb
```

## 4. Configurar MariaDB en CT DB

Copiar `infra/mariadb-tpf-tuning.nap.cnf` al CT DB:

```sh
cp /root/mariadb-tpf-tuning.nap.cnf /etc/mysql/mariadb.conf.d/99-tpf-tuning.cnf
systemctl restart mariadb
```

Inicializar schema y grant:

```sh
mariadb < /root/schema.sql
mariadb blog_db < /root/grant-nap.sql
```

Si MariaDB pide password de root:

```sh
mariadb -u root -p < /root/schema.sql
mariadb -u root -p blog_db < /root/grant-nap.sql
```

`grant-nap.sql` autoriza al CT Blog `172.16.90.221`. Si la NAP asigna otra IP al CT Blog, actualizar ese archivo antes de correrlo.

Verificar escucha:

```sh
ss -lntp | grep ':3306'
```

## 5. Configurar CT Blog

Editar `infra/blog.env.nap` en la maquina de desarrollo y reemplazar:

```text
<NAP_DB_IP>
```

por la IP real del CT DB en la NAP.

Copiar configs al CT Blog:

```sh
cp /root/Caddyfile.nap /etc/caddy/Caddyfile
cp /root/blog.service.nap /etc/systemd/system/blog.service
mkdir -p /etc/blog
cp /root/blog.env.nap /etc/blog/blog.env
systemctl daemon-reload
systemctl enable blog
systemctl restart caddy
```

## 6. Build y deploy

Desde Windows, si existe acceso SSH directo al CT Blog:

```powershell
cd I:\TPF-Virtualizacion
.\build.ps1 -Deploy -Env nap -BlogIP 172.16.90.221
```

Si la PC no tiene ruta directa a `172.16.90.221:22`, el deploy automatico no puede usar `scp`. En ese caso hay que copiar los archivos desde una maquina puente/bastion dentro de la NAP o por el mecanismo que indique el profesor/admin.

Archivos que deben quedar en el CT Blog:

```text
/var/www/blog/blog
/var/www/blog/templates/
/var/www/blog/static/
/etc/caddy/Caddyfile
/etc/systemd/system/blog.service
/etc/blog/blog.env
```

Arranque:

```sh
systemctl daemon-reload
systemctl enable --now blog
systemctl restart caddy
```

## 7. Verificacion

En CT Blog:

```sh
systemctl status blog
systemctl status caddy
ss -lntp
wget -qO- http://127.0.0.1:8000/api/page-data
wget -qO- http://127.0.0.1/ | head -20
```

Desde la NAP/reverse proxy:

```text
http://<dominio-o-url-asignada-por-la-NAP>/
```
