<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/bootstrap.php';
require_once __DIR__ . '/../src/routes.php';

try {
    setupCors();
    routeRequest();
} catch (ApiError $e) {
    jsonResponse($e->status, ['ok' => false, 'error' => $e->getMessage()]);
} catch (Throwable $e) {
    $isDev = strtolower(envValue('APP_ENV', 'production')) === 'development';
    jsonResponse(500, [
        'ok' => false,
        'error' => $isDev ? $e->getMessage() : 'Error interno del servidor',
    ]);
}
