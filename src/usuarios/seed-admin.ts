import bcrypt from 'bcryptjs';
import type { DataSource } from 'typeorm';
import { Rol, Usuario } from './entities/usuario.entity.js';

export async function seedAdmin(ds: DataSource): Promise<void> {
  await ds.getRepository(Usuario).upsert(
    {
      nombre: 'Administrador',
      email: 'admin@album.com',
      password: await bcrypt.hash('Admin12345', 10),
      rol: Rol.ADMIN,
    },
    ['email'],
  );
}
