<?php
declare(strict_types=1);

function syncSetupController(array $user): void
{
    authRequireAdmin($user);
    syncEnsureSchema();
    jsonResponse(200, ['ok' => true]);
}

function syncChangesController(): void
{
    if (!syncRequestHasValidKey()) {
        $user = authRequired();
        authRequireAdmin($user);
    }

    $afterId = (int)($_GET['after_id'] ?? 0);
    if ($afterId < 0) {
        $afterId = 0;
    }
    $limit = (int)($_GET['limit'] ?? syncPullLimit());
    $excludeSource = trim((string)($_GET['exclude_source'] ?? ''));

    $rows = syncListChanges($afterId, $limit, $excludeSource);
    $lastId = $afterId;
    if ($rows) {
        $last = $rows[count($rows) - 1];
        $lastId = (int)($last['id'] ?? $afterId);
    }

    jsonResponse(200, [
        'ok' => true,
        'data' => $rows,
        'last_id' => $lastId,
    ]);
}

function syncSnapshotController(): void
{
    if (!syncRequestHasValidKey()) {
        $user = authRequired();
        authRequireAdmin($user);
    }

    $snapshot = syncBuildSnapshot();
    jsonResponse(200, [
        'ok' => true,
        'data' => $snapshot,
        'last_change_id' => syncLastChangeId(),
    ]);
}

function syncPullController(array $user): void
{
    unset($user);

    $result = syncPullFromRemote();
    if (($result['changes_applied'] ?? 0) > 0 || ($result['snapshot_applied'] ?? false)) {
        emitRealtimeEvent('sync.pulled', $result);
    }

    jsonResponse(200, ['ok' => true, 'data' => $result]);
}
