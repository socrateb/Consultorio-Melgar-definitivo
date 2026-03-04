<?php
declare(strict_types=1);

function routeRequest(): void
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $path = getApiPath();

    if ($method === 'OPTIONS') {
        http_response_code(204);
        exit;
    }

    if ($method === 'GET' && $path === '/health') {
        jsonResponse(200, ['ok' => true]);
    }

    if ($method === 'POST' && $path === '/auth/login') {
        authLogin();
    }

    if (startsWith($path, '/sync')) {
        routeSync($method, $path);
    }

    if ($method === 'GET' && $path === '/auth/me') {
        $user = authRequired();
        jsonResponse(200, ['ok' => true, 'user' => $user]);
    }

    if (startsWith($path, '/pacientes')) {
        $user = authRequired();
        routePacientes($method, $path, $user);
    }

    if (startsWith($path, '/consultas')) {
        $user = authRequired();
        routeConsultas($method, $path, $user);
    }

    if (startsWith($path, '/recetas')) {
        $user = authRequired();
        routeRecetas($method, $path, $user);
    }

    if (startsWith($path, '/informes')) {
        $user = authRequired();
        routeInformes($method, $path, $user);
    }

    if (startsWith($path, '/usuarios')) {
        $user = authRequired();
        routeUsuarios($method, $path, $user);
    }

    throw new ApiError(404, 'Ruta no encontrada');
}

function routePacientes(string $method, string $path, array $user): void
{
    if ($method === 'GET' && $path === '/pacientes/stats') {
        pacientesStats();
    }
    if ($method === 'GET' && $path === '/pacientes') {
        pacientesList($user);
    }
    if ($method === 'POST' && $path === '/pacientes') {
        pacientesCreate();
    }

    if (preg_match('#^/pacientes/(\d+)$#', $path, $m)) {
        $id = (int)$m[1];
        if ($method === 'GET') {
            pacientesGet($id);
        }
        if ($method === 'PUT') {
            pacientesUpdate($id);
        }
    }

    throw new ApiError(404, 'Ruta pacientes no encontrada');
}

function routeConsultas(string $method, string $path, array $user): void
{
    if ($method === 'GET' && $path === '/consultas/stats/monthly') {
        consultasStatsMonthly($user);
    }
    if ($method === 'GET' && $path === '/consultas/stats/weekly') {
        consultasStatsWeekly($user);
    }
    if ($method === 'GET' && $path === '/consultas/recent') {
        consultasRecent($user);
    }
    if ($method === 'GET' && $path === '/consultas/stats') {
        consultasStats($user);
    }
    if ($method === 'GET' && $path === '/consultas') {
        consultasList($user);
    }
    if ($method === 'POST' && $path === '/consultas') {
        consultasCreate($user);
    }

    if (preg_match('#^/consultas/(\d+)$#', $path, $m) && $method === 'GET') {
        consultasGet((int)$m[1], $user);
    }

    if (preg_match('#^/consultas/(\d+)/cerrar$#', $path, $m) && $method === 'POST') {
        consultasCerrar((int)$m[1], $user);
    }

    throw new ApiError(404, 'Ruta consultas no encontrada');
}

function routeRecetas(string $method, string $path, array $user): void
{
    if ($method === 'GET' && $path === '/recetas/medicamentos') {
        recetasMedicamentos();
    }
    if ($method === 'GET' && $path === '/recetas/recent') {
        recetasRecent($user);
    }
    if ($method === 'GET' && $path === '/recetas/stats') {
        recetasStats($user);
    }
    if ($method === 'GET' && $path === '/recetas') {
        recetasList($user);
    }
    if ($method === 'POST' && $path === '/recetas') {
        recetasCreate($user);
    }

    if (preg_match('#^/recetas/(\d+)$#', $path, $m) && $method === 'GET') {
        recetasGet((int)$m[1], $user);
    }
    if (preg_match('#^/recetas/(\d+)$#', $path, $m) && $method === 'PUT') {
        recetasUpdate((int)$m[1], $user);
    }
    if (preg_match('#^/recetas/(\d+)/anular$#', $path, $m) && $method === 'POST') {
        recetasAnular((int)$m[1], $user);
    }

    throw new ApiError(404, 'Ruta recetas no encontrada');
}

function routeUsuarios(string $method, string $path, array $user): void
{
    authRequireAdmin($user);

    if ($method === 'GET' && $path === '/usuarios') {
        usuariosList();
    }
    if ($method === 'POST' && $path === '/usuarios') {
        usuariosCreate($user);
    }
    if (preg_match('#^/usuarios/(\d+)$#', $path, $m) && $method === 'PUT') {
        usuariosUpdate((int)$m[1], $user);
    }
    if (preg_match('#^/usuarios/(\d+)$#', $path, $m) && $method === 'DELETE') {
        usuariosDelete((int)$m[1], $user);
    }

    throw new ApiError(404, 'Ruta usuarios no encontrada');
}

function routeInformes(string $method, string $path, array $user): void
{
    if ($method === 'GET' && $path === '/informes') {
        informesList($user);
    }

    if (preg_match('#^/informes/(\d+)$#', $path, $m) && $method === 'GET') {
        informesGet((int)$m[1], $user);
    }

    if ($method === 'POST' && $path === '/informes') {
        informesCreate($user);
    }

    throw new ApiError(404, 'Ruta informes no encontrada');
}

function routeSync(string $method, string $path): void
{
    if ($method === 'GET' && $path === '/sync/changes') {
        syncChangesController();
    }

    if ($method === 'GET' && $path === '/sync/snapshot') {
        syncSnapshotController();
    }

    if ($method === 'POST' && $path === '/sync/pull') {
        $user = authRequired();
        syncPullController($user);
    }

    if ($method === 'POST' && $path === '/sync/setup') {
        $user = authRequired();
        syncSetupController($user);
    }

    throw new ApiError(404, 'Ruta sync no encontrada');
}
