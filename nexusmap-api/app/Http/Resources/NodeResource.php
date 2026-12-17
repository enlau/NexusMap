<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Node;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Node */
final class NodeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'mind_map_id' => $this->mind_map_id,
            'parent_id' => $this->parent_id,
            'title' => $this->title,
            'content' => $this->content,
            'x' => (float) $this->x,
            'y' => (float) $this->y,
            'sort_order' => $this->sort_order,
            'style' => $this->style,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
