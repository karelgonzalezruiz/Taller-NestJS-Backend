import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { LoginDto } from './login.dto.js';

export class RegistroDto extends LoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nombre: string;
}
