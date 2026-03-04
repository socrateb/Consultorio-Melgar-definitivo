<?php
declare(strict_types=1);

function authLogin(): void
{
    $body = jsonBody();
    $usuario = trim((string)($body['usuario'] ?? ''));
    $password = (string)($body['password'] ?? '');

    if ($usuario === '' || $password === '') {
        throw new ApiError(400, 'Faltan credenciales');
    }

    $rows = fetchAll(
        'SELECT id, usuario, hash_password, nombre_completo, rol, activo
         FROM usuarios
         WHERE usuario = ?
         LIMIT 1',
        [$usuario]
    );

    if (!$rows) {
        throw new ApiError(401, 'Credenciales invalidas');
    }

    $u = $rows[0];
    if (!(int)($u['activo'] ?? 0)) {
        throw new ApiError(403, 'Usuario inactivo');
    }

    $hash = (string)($u['hash_password'] ?? '');
    if (!password_verify($password, $hash)) {
        throw new ApiError(401, 'Credenciales invalidas');
    }

    executeStatement('UPDATE usuarios SET ultimo_login = NOW() WHERE id = ?', [(int)$u['id']]);

    $user = [
        'id' => (int)$u['id'],
        'usuario' => (string)$u['usuario'],
        'rol' => (string)$u['rol'],
        'nombre_completo' => (string)$u['nombre_completo'],
    ];

    $token = createJwt($user, envValue('JWT_SECRET', 'dev_secret_change_me'), envValue('JWT_EXPIRES', '8h'));
    jsonResponse(200, ['ok' => true, 'token' => $token, 'user' => $user]);
}
