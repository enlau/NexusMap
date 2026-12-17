<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\NodeController;
use App\Http\Controllers\Api\V1\NodeParentController;
use App\Http\Controllers\Api\V1\NodePositionController;
use App\Http\Middleware\EnsureStatefulSession;
use Illuminate\Support\Facades\Route;

Route::prefix('mind-maps/{map}')->whereUuid('map')->name('mind-maps.')
    ->middleware([EnsureStatefulSession::class, 'auth:sanctum'])->group(function (): void {
        Route::post('nodes', [NodeController::class, 'store'])->name('nodes.store');
        Route::patch('nodes/{node}', [NodeController::class, 'update'])->whereUuid('node')->name('nodes.update');
        Route::delete('nodes/{node}', [NodeController::class, 'destroy'])->whereUuid('node')->name('nodes.destroy');
        Route::patch('nodes/{node}/parent', [NodeParentController::class, 'update'])->whereUuid('node')->name('nodes.parent.update');
        Route::patch('node-positions', [NodePositionController::class, 'update'])->name('node-positions.update');
    });
