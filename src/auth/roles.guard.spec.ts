import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Rol } from '../usuarios/entities/usuario.entity.js';
import type { JwtPayload } from './auth.guard.js';
import { Roles } from './decorators.js';
import { RolesGuard } from './roles.guard.js';

class TestController {
  sinRoles(this: void) {}

  @Roles(Rol.ADMIN)
  administracion(this: void) {}

  @Roles(Rol.ADMIN, Rol.USUARIO)
  compartida(this: void) {}

  @Roles()
  sinRolesPermitidos(this: void) {}
}

@Roles(Rol.ADMIN)
class AdminController {
  ruta(this: void) {}

  @Roles(Rol.USUARIO)
  usuarios(this: void) {}
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  function crearContexto(
    rol?: Rol,
    handler = TestController.prototype.administracion,
    controller: typeof TestController | typeof AdminController = TestController,
  ) {
    const usuario: JwtPayload | undefined = rol
      ? { sub: 1, email: 'ana@example.com', rol }
      : undefined;
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({ usuario }) }),
    } as unknown as ExecutionContext;
  }

  it('permite rutas sin metadatos de roles aunque no haya usuario', () => {
    expect(
      guard.canActivate(
        crearContexto(undefined, TestController.prototype.sinRoles),
      ),
    ).toBe(true);
  });

  it('permite al usuario con el rol requerido', () => {
    expect(guard.canActivate(crearContexto(Rol.ADMIN))).toBe(true);
  });

  it.each([Rol.USUARIO, undefined])(
    'devuelve 403 si el usuario no tiene el rol requerido: %s',
    (rol) => {
      expect(() => guard.canActivate(crearContexto(rol))).toThrow(
        new ForbiddenException('No tienes permiso para esta acción'),
      );
    },
  );

  it.each([Rol.ADMIN, Rol.USUARIO])(
    'acepta cualquiera de los roles permitidos: %s',
    (rol) => {
      expect(
        guard.canActivate(
          crearContexto(rol, TestController.prototype.compartida),
        ),
      ).toBe(true);
    },
  );

  it('aplica los roles definidos en el controlador', () => {
    expect(
      guard.canActivate(
        crearContexto(
          Rol.ADMIN,
          AdminController.prototype.ruta,
          AdminController,
        ),
      ),
    ).toBe(true);
    expect(() =>
      guard.canActivate(
        crearContexto(
          Rol.USUARIO,
          AdminController.prototype.ruta,
          AdminController,
        ),
      ),
    ).toThrow(ForbiddenException);
  });

  it('da prioridad a los roles del método sobre los del controlador', () => {
    expect(
      guard.canActivate(
        crearContexto(
          Rol.USUARIO,
          AdminController.prototype.usuarios,
          AdminController,
        ),
      ),
    ).toBe(true);
    expect(() =>
      guard.canActivate(
        crearContexto(
          Rol.ADMIN,
          AdminController.prototype.usuarios,
          AdminController,
        ),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rechaza el acceso cuando la lista de roles permitidos está vacía', () => {
    expect(() =>
      guard.canActivate(
        crearContexto(Rol.ADMIN, TestController.prototype.sinRolesPermitidos),
      ),
    ).toThrow(ForbiddenException);
  });
});
