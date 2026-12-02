import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { Rol, Usuario } from '../usuarios/entities/usuario.entity.js';
import { AuthModule } from './auth.module.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let module: TestingModule;
  let service: AuthService;
  let jwtService: JwtService;
  const repository = {
    create: vi.fn(),
    save: vi.fn(),
    findOne: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    module = await Test.createTestingModule({ imports: [AuthModule] })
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
    service = module.get(AuthService);
    jwtService = module.get(JwtService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('guarda un hash bcrypt y devuelve el usuario sin password', async () => {
    repository.create.mockImplementation((datos) => datos);
    repository.save.mockImplementation(async (datos) => ({
      id: 1,
      ...datos,
      rol: Rol.USUARIO,
    }));

    const result = await service.registro({
      nombre: 'Ana',
      email: 'ana@example.com',
      password: 'clave-de-prueba',
    });

    const saved = repository.save.mock.calls[0][0] as Usuario;
    expect(bcrypt.getRounds(saved.password)).toBe(10);
    expect(await bcrypt.compare('clave-de-prueba', saved.password)).toBe(true);
    expect(result).toEqual({
      id: 1,
      nombre: 'Ana',
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });
  });

  it('emite un JWT firmado con el id, email y rol del usuario', async () => {
    repository.findOne.mockResolvedValue({
      id: 7,
      email: 'ana@example.com',
      rol: Rol.ADMIN,
      password: await bcrypt.hash('clave-de-prueba', 10),
    });

    const result = await service.login({
      email: 'ana@example.com',
      password: 'clave-de-prueba',
    });

    expect(jwtService.verify(result.access_token)).toEqual({
      sub: 7,
      email: 'ana@example.com',
      rol: Rol.ADMIN,
      iat: expect.any(Number),
      exp: expect.any(Number),
    });
    expect(repository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'ana@example.com' },
        select: expect.objectContaining({ password: true }),
      }),
    );
  });

  it.each(['usuario inexistente', 'password incorrecto'])(
    'rechaza el login con %s sin emitir tokens',
    async (caso) => {
      repository.findOne.mockResolvedValue(
        caso === 'usuario inexistente'
          ? null
          : {
              id: 1,
              email: 'ana@example.com',
              rol: Rol.USUARIO,
              password: await bcrypt.hash('otra-clave', 10),
            },
      );
      const sign = vi.spyOn(jwtService, 'signAsync');

      await expect(
        service.login({
          email: 'ana@example.com',
          password: 'clave-de-prueba',
        }),
      ).rejects.toThrow(new UnauthorizedException('Credenciales incorrectas'));
      expect(sign).not.toHaveBeenCalled();
    },
  );
});
