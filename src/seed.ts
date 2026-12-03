import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module.js';
import { Album } from './albumes/entities/album.entity.js';
import { Etiqueta } from './fotos/entities/etiqueta.entity.js';
import { Foto } from './fotos/entities/foto.entity.js';
import { Usuario } from './usuarios/entities/usuario.entity.js';
import { seedAdmin } from './usuarios/seed-admin.js';

const app = await NestFactory.createApplicationContext(AppModule);
const ds = app.get(DataSource);

await ds.query(
  'TRUNCATE foto_etiquetas, fotos, etiquetas, albumes RESTART IDENTITY CASCADE',
);

const albumes = await ds
  .getRepository(Album)
  .save(['Viajes', 'Guayaquil', 'Naturaleza'].map((nombre) => ({ nombre })));

const etiquetas = await ds.getRepository(Etiqueta).save(
  ['playa', 'ciudad', 'noche', 'cielo', 'montaña', 'río'].map((texto) => ({
    texto,
  })),
);

await seedAdmin(ds);
const autor = await ds
  .getRepository(Usuario)
  .findOneByOrFail({ email: 'admin@album.com' });

const azar = <T>(lista: T[]) => lista[Math.floor(Math.random() * lista.length)];

for (let i = 1; i <= 20; i++) {
  await ds.getRepository(Foto).save({
    titulo: `Foto ${i}`,
    calificacion: Math.round(Math.random() * 50) / 10,
    ruta: `https://picsum.photos/id/${i * 10}/600/400`,
    album: azar(albumes),
    autor,
    etiquetas: [...new Set([azar(etiquetas), azar(etiquetas)])],
  });
}
console.log(
  '✓ 3 álbumes, 6 etiquetas, el administrador y 20 fotos de su autoría preparados',
);
await app.close();
