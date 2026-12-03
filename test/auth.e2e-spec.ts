import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Album } from '../src/albumes/entities/album.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { configureApp } from '../src/configure-app.js';
import { Etiqueta } from '../src/fotos/entities/etiqueta.entity.js';
import { Foto } from '../src/fotos/entities/foto.entity.js';
import { FotosModule } from '../src/fotos/fotos.module.js';
import { Rol, Usuario } from '../src/usuarios/entities/usuario.entity.js';
import { seedAdmin } from '../src/usuarios/seed-admin.js';

describe('Autenticación y roles con PostgreSQL', () => {
  const schema = `sesion6_auth_${randomUUID().replaceAll('-', '')}`;
  const connection = {
    type: 'postgres' as const,
    host: process.env.TEST_DB_HOST ?? 'localhost',
    port: Number(process.env.TEST_DB_PORT ?? 5432),
    username: process.env.TEST_DB_USER ?? 'postgres',
    password: process.env.TEST_DB_PASSWORD ?? '1234',
    database: process.env.TEST_DB_NAME ?? 'album',
  };
  const admin = new DataSource(connection);
  let app: INestApplication | undefined;
  let ds: DataSource;
  let schemaCreado = false;

  beforeAll(async () => {
    await admin.initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    schemaCreado = true;
    const module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          ...connection,
          schema,
          entities: [Usuario, Foto, Album, Etiqueta],
          synchronize: true,
          retryAttempts: 0,
        }),
        AuthModule,
        FotosModule,
      ],
    })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          JWT_SECRET: 'clave-exclusiva-para-pruebas-e2e',
          JWT_EXPIRES_IN: '1h',
        }),
      )
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    await seedAdmin(ds);
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      if (admin.isInitialized) {
        try {
          if (schemaCreado && /^sesion6_auth_[a-f0-9]{32}$/.test(schema)) {
            await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
          }
        } finally {
          await admin.destroy();
        }
      }
    }
  });

  const api = () => request(app!.getHttpServer());

  it('prepara un administrador con bcrypt y permite repetir el seed sin duplicados', async () => {
    await seedAdmin(ds);
    const usuarios = ds.getRepository(Usuario);
    const adminUsuario = await usuarios.findOneOrFail({
      where: { email: 'admin@album.com' },
      select: { email: true, password: true, rol: true },
    });
    expect(adminUsuario.rol).toBe(Rol.ADMIN);
    expect(bcrypt.getRounds(adminUsuario.password)).toBe(10);
    expect(await bcrypt.compare('Admin12345', adminUsuario.password)).toBe(
      true,
    );
    expect(await usuarios.countBy({ email: 'admin@album.com' })).toBe(1);
  });

  it('comprueba el flujo de la diapositiva: 401, 201, 409, 200, 403 y 204', async () => {
    const datos = {
      nombre: 'Ana',
      email: 'ana@album.test',
      password: 'Secreta123',
    };
    const foto = {
      titulo: 'Prueba de permisos',
      calificacion: 4,
      ruta: 'https://example.com/foto.jpg',
    };

    const sinToken = await api().post('/api/fotos').send(foto).expect(401);
    expect(sinToken.body.message).toBe('Token no proporcionado');

    const registro = await api()
      .post('/api/auth/registro')
      .send(datos)
      .expect(201);
    expect(registro.body).toMatchObject({
      nombre: datos.nombre,
      email: datos.email,
      rol: Rol.USUARIO,
    });
    expect(registro.body).not.toHaveProperty('password');

    const duplicado = await api()
      .post('/api/auth/registro')
      .send(datos)
      .expect(409);
    expect(duplicado.body.message).toBe('El registro ya existe');

    const login = await api()
      .post('/api/auth/login')
      .send({ email: datos.email, password: datos.password })
      .expect(200);
    const tokenUsuario = login.body.access_token as string;
    expect(app!.get(JwtService).verify(tokenUsuario)).toMatchObject({
      sub: registro.body.id,
      email: datos.email,
      rol: Rol.USUARIO,
    });

    const perfil = await api()
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(200);
    expect(perfil.body.id).toBe(registro.body.id);
    expect(perfil.body).not.toHaveProperty('password');

    const creada = await api()
      .post('/api/fotos')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .send(foto)
      .expect(201);
    const rutaFoto = `/api/fotos/${creada.body.id}`;

    const sinPermiso = await api()
      .delete(rutaFoto)
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(403);
    expect(sinPermiso.body.message).toBe('No tienes permiso para esta acción');
    await api().get(rutaFoto).expect(200);

    const loginAdmin = await api()
      .post('/api/auth/login')
      .send({ email: 'admin@album.com', password: 'Admin12345' })
      .expect(200);
    const eliminada = await api()
      .delete(rutaFoto)
      .set('Authorization', `Bearer ${loginAdmin.body.access_token}`)
      .expect(204);
    expect(eliminada.text).toBe('');
    await api().get(rutaFoto).expect(404);
  });

  it('asigna el autor al crear y solo permite editar al autor o a un admin', async () => {
    const iniciarSesion = async (nombre: string, email: string) => {
      const password = 'Secreta123';
      const registro = await api()
        .post('/api/auth/registro')
        .send({ nombre, email, password })
        .expect(201);
      const login = await api()
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return {
        id: registro.body.id as number,
        token: `Bearer ${login.body.access_token}`,
      };
    };
    const autora = await iniciarSesion('Carla', 'carla@album.test');
    const otro = await iniciarSesion('Beto', 'beto@album.test');
    const loginAdmin = await api()
      .post('/api/auth/login')
      .send({ email: 'admin@album.com', password: 'Admin12345' })
      .expect(200);
    const tokenAdmin = `Bearer ${loginAdmin.body.access_token}`;

    const creada = await api()
      .post('/api/fotos')
      .set('Authorization', autora.token)
      .send({
        titulo: 'Foto de Carla',
        calificacion: 3,
        ruta: 'https://example.com/carla.jpg',
      })
      .expect(201);
    expect(creada.body.autor).toEqual({ id: autora.id, nombre: 'Carla' });
    const rutaFoto = `/api/fotos/${creada.body.id}`;

    const publica = await api().get(rutaFoto).expect(200);
    expect(publica.body.autor).toEqual({ id: autora.id, nombre: 'Carla' });

    const ajena = await api()
      .patch(rutaFoto)
      .set('Authorization', otro.token)
      .send({ titulo: 'Intento ajeno' })
      .expect(403);
    expect(ajena.body.message).toBe(
      'Solo el autor de la foto o un administrador puede editarla',
    );
    const sinCambios = await api().get(rutaFoto).expect(200);
    expect(sinCambios.body.titulo).toBe('Foto de Carla');

    await api()
      .patch(rutaFoto)
      .set('Authorization', otro.token)
      .send({ etiquetas: ['no_debe_crearse'] })
      .expect(403);
    expect(
      await ds.getRepository(Etiqueta).countBy({ texto: 'no_debe_crearse' }),
    ).toBe(0);

    const propia = await api()
      .patch(rutaFoto)
      .set('Authorization', autora.token)
      .send({ titulo: 'Editada por su autora' })
      .expect(200);
    expect(propia.body.titulo).toBe('Editada por su autora');

    const porAdmin = await api()
      .patch(rutaFoto)
      .set('Authorization', tokenAdmin)
      .send({ calificacion: 5 })
      .expect(200);
    expect(porAdmin.body).toMatchObject({
      titulo: 'Editada por su autora',
      calificacion: 5,
      autor: { id: autora.id, nombre: 'Carla' },
    });

    await api()
      .post('/api/fotos')
      .set('Authorization', otro.token)
      .send({
        titulo: 'Suplantación',
        calificacion: 1,
        ruta: 'https://example.com/otra.jpg',
        autor: { id: autora.id },
      })
      .expect(400);
  });
});
