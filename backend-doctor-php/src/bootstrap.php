<?php
declare(strict_types=1);

require_once __DIR__ . '/env.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/jwt.php';
require_once __DIR__ . '/utils.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/realtime.php';
require_once __DIR__ . '/sync.php';

require_once __DIR__ . '/controllers/auth.php';
require_once __DIR__ . '/controllers/pacientes.php';
require_once __DIR__ . '/controllers/consultas.php';
require_once __DIR__ . '/controllers/recetas.php';
require_once __DIR__ . '/controllers/informes.php';
require_once __DIR__ . '/controllers/usuarios.php';
require_once __DIR__ . '/controllers/sync.php';

loadEnv(__DIR__ . '/../.env');
