import { Controller, Get, Req } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Rol, Usuario } from '../usuarios/entities/usuario.entity.js';
import type { JwtPayload, RequestConUsuario } from './auth.guard.js';
import { AuthModule } from './auth.module.js';
import { Public, Roles } from './decorators.js';

@Controller('prueba-auth')
class TestController {
  @Public()
  @Get('publica')
  publica() {
    return { acceso: 'publico' };
  }

  @Get('privada')
  privada(@Req() req: RequestConUsuario) {
    return req.usuario;
  }

  @Roles(Rol.ADMIN)
  @Get('admin')
  admin() {
    return { acceso: 'admin' };
  }
}

describe('AuthModule con guards globales', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  const secret = 'clave-exclusiva-para-pruebas';
  const usuario = { sub: 7, email: 'ana@example.com', rol: Rol.USUARIO };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AuthModule],
      controllers: [TestController],
    })
      .overrideProvider(getRepositoryToken(Usuario))
      .useValue({})
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({ JWT_SECRET: secret, JWT_EXPIRES_IN: '30m' }),
      )
      .compile();
    app = module.createNestApplication();
    await app.init();
    jwtService = module.get(JwtService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('permite rutas públicas sin token', async () => {
    await request(app.getHttpServer())
      .get('/prueba-auth/publica')
      .expect(200, { acceso: 'publico' });
  });

  it('protege rutas sin necesidad de UseGuards', async () => {
    await request(app.getHttpServer()).get('/prueba-auth/privada').expect(401);
  });

  it('ejecuta la autenticación antes de comprobar los roles', async () => {
    await request(app.getHttpServer()).get('/prueba-auth/admin').expect(401);
    const token = await jwtService.signAsync({ ...usuario, rol: Rol.ADMIN });
    await request(app.getHttpServer())
      .get('/prueba-auth/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(200, { acceso: 'admin' });
  });

  it('entrega el usuario autenticado a los controladores', async () => {
    const token = await jwtService.signAsync(usuario);
    const response = await request(app.getHttpServer())
      .get('/prueba-auth/privada')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body).toMatchObject(usuario);
  });

  it('rechaza al usuario con un rol insuficiente con 403', async () => {
    const token = await jwtService.signAsync(usuario);
    await request(app.getHttpServer())
      .get('/prueba-auth/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('usa el secreto y la duración configurados al firmar tokens', async () => {
    const token = await jwtService.signAsync(usuario);
    const payload = await new JwtService({ secret }).verifyAsync<
      JwtPayload & { iat: number; exp: number }
    >(token);
    expect(payload.exp - payload.iat).toBe(1800);
  });

  it('rechaza tokens firmados con un secreto distinto', async () => {
    const token = await new JwtService({ secret: 'otra-clave' }).signAsync(
      usuario,
    );
    await request(app.getHttpServer())
      .get('/prueba-auth/privada')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });
});
