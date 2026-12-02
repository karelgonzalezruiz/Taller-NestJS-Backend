import { SetMetadata } from '@nestjs/common';
import { Rol } from '../usuarios/entities/usuario.entity.js';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

// @Public(): la ruta no requiere token.
export const Public = () => SetMetadata(IS_PUBLIC, true);

// @Roles(Rol.ADMIN): solo esos roles pueden entrar.
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);
