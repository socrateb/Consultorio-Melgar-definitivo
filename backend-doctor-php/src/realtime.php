<?php
declare(strict_types=1);

function realtimeEnabled(): bool
{
    $value = strtolower(trim(envValue('REALTIME_ENABLED', '1')));
    return in_array($value, ['1', 'true', 'yes', 'on'], true);
}

function emitRealtimeEvent(string $type, array $payload = []): void
{
    if (!realtimeEnabled()) {
        return;
    }

    $emitUrl = trim(envValue('REALTIME_EMIT_URL', 'http://127.0.0.1:3002/emit'));
    if ($emitUrl === '') {
        return;
    }

    $secret = envValue('REALTIME_SECRET', '');
    $body = json_encode(
        [
            'type' => $type,
            'payload' => $payload,
            'timestamp' => gmdate('c'),
            'source' => 'backend-doctor-php',
        ],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );

    if ($body === false) {
        return;
    }

    $headers = "Content-Type: application/json\r\n";
    if ($secret !== '') {
        $headers .= 'X-Realtime-Secret: ' . $secret . "\r\n";
    }

    $context = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => $headers,
            'content' => $body,
            'timeout' => 0.75,
            'ignore_errors' => true,
        ],
    ]);

    try {
        @file_get_contents($emitUrl, false, $context);
    } catch (Throwable $e) {
        unset($e);
    }
}
