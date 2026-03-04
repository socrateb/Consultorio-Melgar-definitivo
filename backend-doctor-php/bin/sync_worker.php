<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/bootstrap.php';

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    echo "Solo CLI\n";
    exit(1);
}

try {
    $result = syncPullFromRemote();
    echo json_encode(
        [
            'ok' => true,
            'timestamp' => gmdate('c'),
            'result' => $result,
        ],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    ) . PHP_EOL;
    exit(0);
} catch (Throwable $e) {
    fwrite(STDERR, '[sync_worker] ' . $e->getMessage() . PHP_EOL);
    exit(1);
}
