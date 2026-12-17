<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\MapSnapshotController;
use App\Http\Controllers\Api\V1\MindMapController;
use App\Http\Middleware\EnsureStatefulSession;
use Illuminate\Support\Facades\Route;

Route::middleware([EnsureStatefulSession::class, 'auth:sanctum'])->group(function (): void {
    Route::patch('mind-maps/{map}/snapshot', MapSnapshotController::class)->whereUuid('map')->name('mind-maps.snapshot');
    Route::apiResource('mind-maps', MindMapController::class)
        ->except('update')
        ->parameters(['mind-maps' => 'map'])
        ->whereUuid('map');
    Route::patch('mind-maps/{map}', [MindMapController::class, 'update'])->whereUuid('map')->name('mind-maps.update');
});
