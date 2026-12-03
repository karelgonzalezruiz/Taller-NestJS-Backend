import { createParamDecorator, SetMetadata } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Rol } from '../usuarios/entities/usuario.entity.js';
import type { JwtPayload, RequestConUsuario } from './auth.guard.js';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

// @Public(): la ruta no requiere token.
export const Public = () => SetMetadata(IS_PUBLIC, true);

// @Roles(Rol.ADMIN): solo esos roles pueden entrar.
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

// @UsuarioActual(): entrega el payload del JWT que AuthGuard guardó en request.usuario.
export const UsuarioActual = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtPayload | undefined =>
    context.switchToHttp().getRequest<RequestConUsuario>().usuario,
);
