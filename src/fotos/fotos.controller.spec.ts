import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module.js';
import { configureApp } from '../configure-app.js';
import { Rol, Usuario } from '../usuarios/entities/usuario.entity.js';
import { FotosController } from './fotos.controller.js';
import { FotosService } from './fotos.service.js';

describe('Permisos de FotosController', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  const foto = {
    id: 1,
    titulo: 'Playa',
    calificacion: 4,
    ruta: 'https://example.com/playa.jpg',
  };
  const fotosService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AuthModule],
      controllers: [FotosController],
      providers: [{ provide: FotosService, useValue: fotosService }],
    })
      .overrideProvider(getRepositoryToken(Usuario))
      .useValue({})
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

  it('permite listar fotos sin token', async () => {
    const listado = { data: [foto], total: 1, page: 1, limit: 10 };
    fotosService.findAll.mockResolvedValue(listado);
    await request(app.getHttpServer()).get('/api/fotos').expect(200, listado);
  });

  it('permite consultar una foto sin token', async () => {
    fotosService.findOne.mockResolvedValue(foto);
    await request(app.getHttpServer()).get('/api/fotos/1').expect(200, foto);
    expect(fotosService.findOne).toHaveBeenCalledWith(1);
  });

  it.each([
    ['post', '/api/fotos', 'create'],
    ['patch', '/api/fotos/1', 'update'],
    ['delete', '/api/fotos/1', 'remove'],
  ] as const)('exige sesión para %s %s', async (method, path, operation) => {
    await request(app.getHttpServer())[method](path).expect(401);
    expect(fotosService[operation]).not.toHaveBeenCalled();
  });

  it.each([
    ['post', '/api/fotos', 'create', 201],
    ['patch', '/api/fotos/1', 'update', 200],
  ] as const)(
    'permite %s %s a un usuario autenticado',
    async (method, path, operation, status) => {
      const token = await jwtService.signAsync({
        sub: 7,
        email: 'ana@example.com',
        rol: Rol.USUARIO,
      });
      fotosService[operation].mockResolvedValue(foto);
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', `Bearer ${token}`)
        .send({
          titulo: foto.titulo,
          calificacion: foto.calificacion,
          ruta: foto.ruta,
        })
        .expect(status, foto);
      expect(fotosService[operation]).toHaveBeenCalledOnce();
    },
  );

  it('crea la foto con el id del token como autor', async () => {
    const token = await jwtService.signAsync({
      sub: 7,
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });
    const datos = {
      titulo: foto.titulo,
      calificacion: foto.calificacion,
      ruta: foto.ruta,
    };
    fotosService.create.mockResolvedValue(foto);
    await request(app.getHttpServer())
      .post('/api/fotos')
      .set('Authorization', `Bearer ${token}`)
      .send(datos)
      .expect(201);
    expect(fotosService.create).toHaveBeenCalledWith(datos, 7);
  });

  it('rechaza un autor enviado en el cuerpo con 400', async () => {
    const token = await jwtService.signAsync({
      sub: 7,
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });
    await request(app.getHttpServer())
      .post('/api/fotos')
      .set('Authorization', `Bearer ${token}`)
      .send({
        titulo: foto.titulo,
        calificacion: foto.calificacion,
        ruta: foto.ruta,
        autor: { id: 1 },
      })
      .expect(400);
    expect(fotosService.create).not.toHaveBeenCalled();
  });

  it('entrega el usuario del token al servicio al editar', async () => {
    const usuario = { sub: 7, email: 'ana@example.com', rol: Rol.USUARIO };
    const token = await jwtService.signAsync(usuario);
    fotosService.update.mockResolvedValue(foto);
    await request(app.getHttpServer())
      .patch('/api/fotos/1')
      .set('Authorization', `Bearer ${token}`)
      .send({ calificacion: 2 })
      .expect(200);
    expect(fotosService.update).toHaveBeenCalledWith(
      1,
      { calificacion: 2 },
      expect.objectContaining(usuario),
    );
  });

  it('rechaza la eliminación por un usuario sin rol admin con 403', async () => {
    const token = await jwtService.signAsync({
      sub: 7,
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });
    await request(app.getHttpServer())
      .delete('/api/fotos/1')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(fotosService.remove).not.toHaveBeenCalled();
  });

  it('permite eliminar a un administrador y devuelve 204 sin cuerpo', async () => {
    const token = await jwtService.signAsync({
      sub: 1,
      email: 'admin@example.com',
      rol: Rol.ADMIN,
    });
    fotosService.remove.mockResolvedValue(undefined);
    const response = await request(app.getHttpServer())
      .delete('/api/fotos/1')
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
    expect(response.text).toBe('');
    expect(fotosService.remove).toHaveBeenCalledWith(1);
  });
});
