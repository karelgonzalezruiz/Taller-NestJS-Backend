import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from '../usuarios/entities/usuario.entity.js';
import type { RequestConUsuario } from './auth.guard.js';
import { ROLES } from './decorators.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[]>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true; // La ruta no exige rol.

    const { usuario } = context.switchToHttp().getRequest<RequestConUsuario>();
    if (!usuario || !roles.includes(usuario.rol)) {
      throw new ForbiddenException('No tienes permiso para esta acción');
    }
    return true;
  }
}
