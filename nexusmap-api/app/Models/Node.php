<?php

declare(strict_types=1);

namespace App\Models;

use App\Policies\NodePolicy;
use Database\Factories\NodeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UsePolicy;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['title', 'content', 'x', 'y', 'sort_order', 'style'])]
#[UsePolicy(NodePolicy::class)]
class Node extends Model
{
    /** @use HasFactory<NodeFactory> */
    use HasFactory, HasUuids;

    /** @var array<string, mixed> */
    protected $attributes = [
        'x' => 0,
        'y' => 0,
        'sort_order' => 0,
        'style' => '{}',
    ];

    /** @return BelongsTo<MindMap, $this> */
    public function mindMap(): BelongsTo
    {
        return $this->belongsTo(MindMap::class);
    }

    /** @return BelongsTo<Node, $this> */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    /** @return HasMany<Node, $this> */
    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'x' => 'decimal:3',
            'y' => 'decimal:3',
            'sort_order' => 'integer',
            'style' => 'object',
        ];
    }
}
