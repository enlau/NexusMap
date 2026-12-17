<?php

declare(strict_types=1);

namespace App\Models;

use App\Policies\MindMapPolicy;
use Database\Factories\MindMapFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UsePolicy;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['title', 'description'])]
#[UsePolicy(MindMapPolicy::class)]
class MindMap extends Model
{
    /** @use HasFactory<MindMapFactory> */
    use HasFactory, HasUuids;

    /** @var array<string, mixed> */
    protected $attributes = ['revision' => 1];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<Node, $this> */
    public function nodes(): HasMany
    {
        return $this->hasMany(Node::class);
    }

    /** @return HasOne<Node, $this> */
    public function root(): HasOne
    {
        return $this->hasOne(Node::class)->whereNull('parent_id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['revision' => 'integer'];
    }
}
