<?php
declare(strict_types=1);

function usuariosList(): void
{
    $rows = fetchAll(
        'SELECT id, usuario, nombre_completo, rol, activo, ultimo_login, creado_en
         FROM usuarios
         ORDER BY creado_en DESC
         LIMIT 300'
    );
    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function usuariosCreate(array $adminUser): void
{
    authRequireAdmin($adminUser);

    $body = jsonBody();
    $usuario = requiredText($body['usuario'] ?? null);
    $password = (string)($body['password'] ?? '');
    $nombre = requiredText($body['nombre_completo'] ?? null);
    $rol = trim((string)($body['rol'] ?? 'doctor'));
    $activoRaw = $body['activo'] ?? true;
    $activo = filter_var($activoRaw, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
    if ($activo === null) {
        $activo = true;
    }

    if (!$usuario || !$nombre) {
        throw new ApiError(400, 'usuario y nombre_completo son obligatorios');
    }
    if (strlen($usuario) < 3) {
        throw new ApiError(400, 'usuario debe tener al menos 3 caracteres');
    }
    if (strlen($password) < 8) {
        throw new ApiError(400, 'password debe tener al menos 8 caracteres');
    }

    $rolesValidos = ['admin', 'doctor', 'asistente', 'solo_lectura'];
    if (!in_array($rol, $rolesValidos, true)) {
        throw new ApiError(400, 'rol invalido');
    }

    $exists = fetchAll('SELECT id FROM usuarios WHERE usuario = ? LIMIT 1', [$usuario]);
    if ($exists) {
        throw new ApiError(409, 'El usuario ya existe');
    }

    $hash = password_hash($password, PASSWORD_BCRYPT);
    if ($hash === false) {
        throw new ApiError(500, 'No se pudo generar hash de password');
    }

    executeStatement(
        'INSERT INTO usuarios (usuario, hash_password, nombre_completo, rol, activo)
         VALUES (?,?,?,?,?)',
        [
            $usuario,
            $hash,
            $nombre,
            $rol,
            $activo ? 1 : 0,
        ]
    );

    $id = (int)db()->lastInsertId();
    syncLogEntityChange('usuario', $id);
    emitRealtimeEvent('usuario.created', [
        'id' => $id,
        'usuario' => $usuario,
        'rol' => $rol,
        'activo' => $activo ? 1 : 0,
    ]);
    jsonResponse(201, ['ok' => true, 'id' => $id]);
}

function usuariosUpdate(int $id, array $adminUser): void
{
    authRequireAdmin($adminUser);

    $exists = fetchAll('SELECT id FROM usuarios WHERE id = ? LIMIT 1', [$id]);
    if (!$exists) {
        throw new ApiError(404, 'Usuario no existe');
    }

    $body = jsonBody();
    $usuario = requiredText($body['usuario'] ?? null);
    $nombre = requiredText($body['nombre_completo'] ?? null);
    $rol = trim((string)($body['rol'] ?? 'doctor'));
    $password = (string)($body['password'] ?? '');
    $activoRaw = $body['activo'] ?? true;
    $activo = filter_var($activoRaw, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
    if ($activo === null) {
        $activo = true;
    }

    if (!$usuario || !$nombre) {
        throw new ApiError(400, 'usuario y nombre_completo son obligatorios');
    }
    if (strlen($usuario) < 3) {
        throw new ApiError(400, 'usuario debe tener al menos 3 caracteres');
    }

    $rolesValidos = ['admin', 'doctor', 'asistente', 'solo_lectura'];
    if (!in_array($rol, $rolesValidos, true)) {
        throw new ApiError(400, 'rol invalido');
    }

    $dupe = fetchAll(
        'SELECT id FROM usuarios WHERE usuario = ? AND id <> ? LIMIT 1',
        [$usuario, $id]
    );
    if ($dupe) {
        throw new ApiError(409, 'El usuario ya existe');
    }

    $params = [
        $usuario,
        $nombre,
        $rol,
        $activo ? 1 : 0,
    ];

    $sql = 'UPDATE usuarios
            SET usuario = ?, nombre_completo = ?, rol = ?, activo = ?';

    $password = trim($password);
    if ($password !== '') {
        if (strlen($password) < 8) {
            throw new ApiError(400, 'password debe tener al menos 8 caracteres');
        }
        $hash = password_hash($password, PASSWORD_BCRYPT);
        if ($hash === false) {
            throw new ApiError(500, 'No se pudo generar hash de password');
        }
        $sql .= ', hash_password = ?';
        $params[] = $hash;
    }

    $sql .= ' WHERE id = ?';
    $params[] = $id;

    executeStatement($sql, $params);

    syncLogEntityChange('usuario', $id);
    emitRealtimeEvent('usuario.updated', [
        'id' => $id,
        'usuario' => $usuario,
        'rol' => $rol,
        'activo' => $activo ? 1 : 0,
    ]);

    jsonResponse(200, ['ok' => true]);
}

function usuariosDelete(int $id, array $adminUser): void
{
    authRequireAdmin($adminUser);

    $adminId = (int)($adminUser['id'] ?? 0);
    if ($adminId === $id) {
        throw new ApiError(400, 'No puedes eliminar tu propio usuario');
    }

    $rows = fetchAll(
        'SELECT id, usuario
         FROM usuarios
         WHERE id = ?
         LIMIT 1',
        [$id]
    );
    if (!$rows) {
        throw new ApiError(404, 'Usuario no existe');
    }

    $consultasCountRows = fetchAll(
        'SELECT COUNT(*) AS total
         FROM consultas
         WHERE doctor_id = ?',
        [$id]
    );
    $recetasCountRows = fetchAll(
        'SELECT COUNT(*) AS total
         FROM recetas
         WHERE doctor_id = ?',
        [$id]
    );

    $consultasCount = (int)($consultasCountRows[0]['total'] ?? 0);
    $recetasCount = (int)($recetasCountRows[0]['total'] ?? 0);
    if ($consultasCount > 0 || $recetasCount > 0) {
        throw new ApiError(
            409,
            'No se puede eliminar el usuario porque tiene historial clinico asociado. Puedes inactivarlo.'
        );
    }

    executeStatement('DELETE FROM usuarios WHERE id = ?', [$id]);

    syncLogEntityChange('usuario', $id);
    emitRealtimeEvent('usuario.deleted', [
        'id' => $id,
        'usuario' => (string)($rows[0]['usuario'] ?? ''),
    ]);

    jsonResponse(200, ['ok' => true]);
}
