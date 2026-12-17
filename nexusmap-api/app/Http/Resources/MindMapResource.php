<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\MindMap;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin MindMap */
final class MindMapResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'revision' => $this->revision,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'nodes' => NodeResource::collection($this->whenLoaded('nodes')),
        ];
    }
}
