import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, ILike, In, Repository } from 'typeorm';
import type { FindOptionsRelations } from 'typeorm';
import type { JwtPayload } from '../auth/auth.guard.js';
import { Rol } from '../usuarios/entities/usuario.entity.js';
import { Foto } from './entities/foto.entity.js';
import { Etiqueta } from './entities/etiqueta.entity.js';
import type { CreateFotoDto } from './dto/create-foto.dto.js';
import type { UpdateFotoDto } from './dto/update-foto.dto.js';
import type { QueryFotosDto } from './dto/query-fotos.dto.js';

const RELACIONES: FindOptionsRelations<Foto> = {
  album: true,
  etiquetas: true,
  autor: true,
};

// Las consultas de fotos son públicas: del autor solo se muestran el id y el nombre.
function conAutorPublico(foto: Foto): Foto {
  if (foto.autor) {
    const { id, nombre } = foto.autor;
    foto.autor = { id, nombre } as Foto['autor'];
  }
  return foto;
}

@Injectable()
export class FotosService {
  constructor(
    @InjectRepository(Foto)
    private readonly fotosRepo: Repository<Foto>,
    @InjectRepository(Etiqueta)
    private readonly etiquetasRepo: Repository<Etiqueta>,
  ) {}

  async findAll({ min, max, q, page, limit, etiqueta, orden }: QueryFotosDto) {
    if (min > max) {
      throw new BadRequestException('min no puede ser mayor que max');
    }

    const busqueda = q?.trim();
    const textoEtiqueta = etiqueta?.trim();
    const [data, total] = await this.fotosRepo.findAndCount({
      where: {
        calificacion: Between(min, max),
        ...(busqueda ? { titulo: ILike(`%${busqueda}%`) } : {}),
        ...(textoEtiqueta ? { etiquetas: { texto: textoEtiqueta } } : {}),
      },
      order: orden
        ? { calificacion: orden === 'asc' ? 'ASC' : 'DESC', id: 'ASC' }
        : { id: 'ASC' },
      relations: RELACIONES,
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data: data.map(conAutorPublico), total, page, limit };
  }

  async findOne(id: number, fotosRepo = this.fotosRepo): Promise<Foto> {
    const foto = await fotosRepo.findOne({
      where: { id },
      relations: RELACIONES,
    });
    if (!foto) throw new NotFoundException(`Foto ${id} no encontrada`);
    return conAutorPublico(foto);
  }

  create(
    { albumId, etiquetas, ...datos }: CreateFotoDto,
    autorId: number,
  ): Promise<Foto> {
    return this.fotosRepo.manager.transaction(async (manager) => {
      const fotosRepo = manager.getRepository(Foto);
      const foto = fotosRepo.create({
        ...datos,
        album: albumId == null ? null : { id: albumId },
        autor: { id: autorId },
        etiquetas: await this.buscarOCrearEtiquetas(
          etiquetas,
          manager.getRepository(Etiqueta),
        ),
      });
      const guardada = await fotosRepo.save(foto);
      return this.findOne(guardada.id, fotosRepo);
    });
  }

  update(
    id: number,
    { albumId, etiquetas, ...datos }: UpdateFotoDto,
    usuario: JwtPayload,
  ): Promise<Foto> {
    return this.fotosRepo.manager.transaction(async (manager) => {
      const fotosRepo = manager.getRepository(Foto);
      const foto = await this.findOne(id, fotosRepo);
      const esAutor = foto.autor?.id === usuario.sub;
      if (!esAutor && usuario.rol !== Rol.ADMIN) {
        throw new ForbiddenException(
          'Solo el autor de la foto o un administrador puede editarla',
        );
      }
      Object.assign(foto, datos);
      if (albumId !== undefined) {
        foto.album =
          albumId === null ? null : ({ id: albumId } as Foto['album']);
      }
      if (etiquetas !== undefined) {
        foto.etiquetas = await this.buscarOCrearEtiquetas(
          etiquetas,
          manager.getRepository(Etiqueta),
        );
      }
      await fotosRepo.save(foto);
      return this.findOne(id, fotosRepo);
    });
  }

  private async buscarOCrearEtiquetas(
    textos: string[] = [],
    etiquetasRepo = this.etiquetasRepo,
  ): Promise<Etiqueta[]> {
    const limpios = [
      ...new Set(textos.map((texto) => texto.trim().toLowerCase())),
    ].sort();
    if (limpios.length === 0) return [];

    // La restricción única también evita duplicados entre peticiones simultáneas.
    await etiquetasRepo
      .createQueryBuilder()
      .insert()
      .values(limpios.map((texto) => ({ texto })))
      .orIgnore()
      .execute();
    return etiquetasRepo.find({
      where: { texto: In(limpios) },
      order: { id: 'ASC' },
    });
  }

  async remove(id: number): Promise<void> {
    const foto = await this.findOne(id); // lanza 404 si no existe
    await this.fotosRepo.remove(foto);
  }
}
