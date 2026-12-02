import { SetMetadata, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '../usuarios/entities/usuario.entity.js';
import { AuthGuard, type RequestConUsuario } from './auth.guard.js';
import { IS_PUBLIC, Public } from './decorators.js';

class TestController {
  @Public()
  publica(this: void) {}

  privada(this: void) {}
}

@Public()
class PublicController {
  ruta(this: void) {}

  @SetMetadata(IS_PUBLIC, false)
  privada(this: void) {}
}

describe('AuthGuard', () => {
  const jwtService = new JwtService({ secret: 'clave-exclusiva-para-pruebas' });
  const guard = new AuthGuard(jwtService, new Reflector());

  function crearContexto(
    authorization?: string,
    handler = TestController.prototype.privada,
    controller:
      typeof TestController | typeof PublicController = TestController,
  ) {
    const request = { headers: { authorization } } as RequestConUsuario;
    const context = {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { request, context };
  }

  it('permite un método público sin validar el token', async () => {
    const { context, request } = crearContexto(
      'Bearer token-invalido',
      TestController.prototype.publica,
    );
    expect(await guard.canActivate(context)).toBe(true);
    expect(request.usuario).toBeUndefined();
  });

  it('permite rutas de un controlador público sin token', async () => {
    const { context } = crearContexto(
      undefined,
      PublicController.prototype.ruta,
      PublicController,
    );
    expect(await guard.canActivate(context)).toBe(true);
  });

  it('da prioridad a los metadatos del método sobre los del controlador', async () => {
    const { context } = crearContexto(
      undefined,
      PublicController.prototype.privada,
      PublicController,
    );
    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('Token no proporcionado'),
    );
  });

  it.each([undefined, 'Basic credenciales', 'Bearer', 'Bearer '])(
    'rechaza una cabecera sin token Bearer: %s',
    async (authorization) => {
      const { context } = crearContexto(authorization);
      await expect(guard.canActivate(context)).rejects.toThrow(
        new UnauthorizedException('Token no proporcionado'),
      );
    },
  );

  it('valida el JWT y guarda su payload en request.usuario', async () => {
    const payload = { sub: 7, email: 'ana@example.com', rol: Rol.USUARIO };
    const token = await jwtService.signAsync(payload);
    const { context, request } = crearContexto(`Bearer ${token}`);

    expect(await guard.canActivate(context)).toBe(true);
    expect(request.usuario).toMatchObject(payload);
  });

  it.each(['inválido', 'firma incorrecta', 'expirado'])(
    'rechaza un token %s',
    async (caso) => {
      const payload = { sub: 7, email: 'ana@example.com', rol: Rol.USUARIO };
      const token =
        caso === 'inválido'
          ? 'token-invalido'
          : await jwtService.signAsync(payload, {
              ...(caso === 'firma incorrecta' ? { secret: 'otra-clave' } : {}),
              ...(caso === 'expirado' ? { expiresIn: -1 } : {}),
            });
      const { context, request } = crearContexto(`Bearer ${token}`);

      await expect(guard.canActivate(context)).rejects.toThrow(
        new UnauthorizedException('Token inválido o expirado'),
      );
      expect(request.usuario).toBeUndefined();
    },
  );
});
