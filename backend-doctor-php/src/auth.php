<?php
declare(strict_types=1);

function authRequired(): array
{
    $token = bearerToken();
    if (!$token) {
        throw new ApiError(401, 'Sin token');
    }

    $payload = verifyJwt($token, envValue('JWT_SECRET', 'dev_secret_change_me'));
    if (!$payload) {
        throw new ApiError(401, 'Token invalido');
    }

    return $payload;
}

function authRequireAdmin(array $user): void
{
    $rol = (string)($user['rol'] ?? '');
    if ($rol !== 'admin' && $rol !== 'administrador') {
        throw new ApiError(403, 'Acceso solo para administradores');
    }
}

function bearerToken(): ?string
{
    $header = authHeader();
    if (!$header) {
        return null;
    }

    if (stripos($header, 'Bearer ') !== 0) {
        return null;
    }

    return trim(substr($header, 7));
}

function authHeader(): ?string
{
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if ($h !== '') {
        return $h;
    }

    if (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $key => $value) {
            if (strtolower((string)$key) === 'authorization') {
                return (string)$value;
            }
        }
    }

    return null;
}
