import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { configureApp } from '../configure-app.js';
import { Rol, Usuario } from '../usuarios/entities/usuario.entity.js';
import { AuthModule } from './auth.module.js';

describe('AuthController', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  const datos = {
    nombre: 'Ana',
    email: 'ana@example.com',
    password: 'clave-de-prueba',
  };
  const perfil = {
    id: 7,
    nombre: datos.nombre,
    email: datos.email,
    rol: Rol.USUARIO,
  };
  const repository = {
    create: vi.fn(),
    save: vi.fn(),
    findOne: vi.fn(),
    findOneBy: vi.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(getRepositoryToken(Usuario))
      .useValue(repository)
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          JWT_SECRET: 'clave-exclusiva-para-pruebas',
          JWT_EXPIRES_IN: '1h',
        }),
      )
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    jwtService = module.get(JwtService);
  });

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('registra sin token y devuelve 201 sin contraseña', async () => {
    repository.create.mockImplementation((usuario) => usuario);
    repository.save.mockImplementation(async (usuario) => ({
      ...perfil,
      password: usuario.password,
    }));
    await request(app.getHttpServer())
      .post('/api/auth/registro')
      .send(datos)
      .expect(201, perfil);
    const saved = repository.save.mock.calls[0][0] as Usuario;
    expect(await bcrypt.compare(datos.password, saved.password)).toBe(true);
  });

  it('inicia sesión sin token previo y devuelve 200 con un JWT válido', async () => {
    repository.findOne.mockResolvedValue({
      ...perfil,
      password: await bcrypt.hash(datos.password, 10),
    });
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: datos.email, password: datos.password })
      .expect(200);
    expect(jwtService.verify(body.access_token)).toMatchObject({
      sub: perfil.id,
      email: perfil.email,
      rol: perfil.rol,
    });
  });

  it('rechaza las credenciales incorrectas con 401', async () => {
    repository.findOne.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: datos.email, password: datos.password })
      .expect(401);
  });

  it('exige autenticación para consultar el perfil', async () => {
    await request(app.getHttpServer()).get('/api/auth/perfil').expect(401);
    expect(repository.findOneBy).not.toHaveBeenCalled();
  });

  it('consulta el perfil usando el id del token', async () => {
    repository.findOneBy.mockResolvedValue(perfil);
    const token = await jwtService.signAsync({
      sub: perfil.id,
      email: perfil.email,
      rol: perfil.rol,
    });
    await request(app.getHttpServer())
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .expect(200, perfil);
    expect(repository.findOneBy).toHaveBeenCalledWith({ id: perfil.id });
  });

  it.each(['registro', 'login'])(
    'valida los datos de %s antes de llamar al servicio',
    async (ruta) => {
      await request(app.getHttpServer())
        .post(`/api/auth/${ruta}`)
        .send({ email: 'correo-invalido', password: '' })
        .expect(400);
      expect(repository.save).not.toHaveBeenCalled();
      expect(repository.findOne).not.toHaveBeenCalled();
    },
  );
});
