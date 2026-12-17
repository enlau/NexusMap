<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\LoginUser;
use App\Actions\Auth\LogoutUser;
use App\Actions\Auth\RegisterUser;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Auth\LoginRequest;
use App\Http\Requests\Api\V1\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final class AuthController extends Controller
{
    public function register(RegisterRequest $request, RegisterUser $register): JsonResponse
    {
        $data = $request->validated();
        $user = $register->handle($data['name'], $data['email'], $data['password'], $request->session());

        return (new UserResource($user))->response()->setStatusCode(201);
    }

    public function login(LoginRequest $request, LoginUser $login): JsonResponse
    {
        $data = $request->validated();
        $user = $login->handle($data['email'], $data['password'], $request->session());

        return (new UserResource($user))->response();
    }

    public function logout(Request $request, LogoutUser $logout): Response
    {
        $logout->handle($request->session());

        return response()->noContent();
    }

    public function me(Request $request): UserResource
    {
        return new UserResource($request->user());
    }
}
