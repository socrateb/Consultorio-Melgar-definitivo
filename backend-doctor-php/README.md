# Backend Doctor PHP

Backend PHP (sin framework) compatible con `frontend-doctor`:

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/health`
- `GET/POST/PUT /api/pacientes...`
- `GET/POST /api/consultas...`
- `GET/POST/PUT /api/recetas...`
- Emision de eventos realtime hacia WebSocket (`POST /emit` de `realtime-server.js`)

## 1) Configuracion

1. Copia `.env.example` a `.env`.
2. Ajusta credenciales de MariaDB y `JWT_SECRET`.

## 2) Ejecutar en puerto 3001 (recomendado)

Esto permite usar el frontend sin cambiar `VITE_API_URL` (por defecto usa `http://localhost:3001/api`):

```powershell
php -S localhost:3001 -t backend-doctor-php/public
```

## 3) Ejecutar con Apache (XAMPP)

Si lo sirves por Apache dentro de `htdocs`, apunta el frontend a la ruta real:

```env
VITE_API_URL=http://localhost/React/Proyecto%20de%20Melgar/backend-doctor-php/public/api
```

Luego reinicia Vite.

## 4) Notas

- Requiere PHP 8.1+ con `pdo_mysql`.
- El login usa `password_verify` sobre `usuarios.hash_password` (bcrypt).
- Los endpoints protegidos requieren header `Authorization: Bearer <token>`.

## 5) Realtime (sin F5 en React)

1. Inicia el relay WebSocket:

```powershell
node backend-doctor-php/realtime-server.js
```

2. Verifica `backend-doctor-php/.env`:

```env
REALTIME_ENABLED=1
REALTIME_EMIT_URL=http://127.0.0.1:3002/emit
REALTIME_SECRET=melgar-realtime-2026
```

3. En frontend usa:

```env
VITE_WS_URL=ws://127.0.0.1:3002/ws
```

Con esto, cuando PHP crea/actualiza pacientes, consultas o recetas, React recibe el evento y refresca automaticamente.

## 6) Sync Hosting <-> Local (sin F5)

Este backend ya registra cambios en `sync_changes` para:

- `pacientes`
- `consultas`
- `recetas` (+ `receta_items`)
- `usuarios`

### Variables .env necesarias

```env
SYNC_ENABLED=1
SYNC_INSTANCE_ID=local_melgar
SYNC_SHARED_KEY=CAMBIA_ESTA_CLAVE_SYNC
SYNC_REMOTE_API_URL=https://socrateb.tusoftwareos.com/melgar/backend-doctor-php/public/api
SYNC_PULL_LIMIT=200
SYNC_HTTP_TIMEOUT=12
```

En hosting usa otro `SYNC_INSTANCE_ID` (ej. `hosting_melgar`) y el mismo `SYNC_SHARED_KEY`.

### Endpoints de sync

- `GET /api/sync/snapshot` (requiere header `X-Sync-Key`)
- `GET /api/sync/changes?after_id=0&limit=200&exclude_source=...` (requiere `X-Sync-Key`)
- `POST /api/sync/pull` (usuario autenticado; ejecuta pull remoto->local)
- `POST /api/sync/setup` (admin; crea tablas de sync)

### Worker para cron/tarea programada

Se incluye script CLI:

```powershell
php backend-doctor-php/bin/sync_worker.php
```

En cPanel cron (si quieres ejecutarlo en servidor):

```bash
*/1 * * * * /usr/local/bin/php /home2/socrat11/socrateb.tusoftwareos.com/melgar/backend-doctor-php/bin/sync_worker.php >/dev/null 2>&1
```

En Windows (Task Scheduler), ejecuta cada 1 minuto:

```powershell
C:\xampp\php\php.exe C:\xampp\htdocs\React\Proyecto de Melgar\backend-doctor-php\bin\sync_worker.php
```
