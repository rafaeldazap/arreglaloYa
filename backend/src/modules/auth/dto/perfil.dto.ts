import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Datos que cualquier usuario puede cambiar de su propia cuenta (el correo y el rol no se cambian)
export class ActualizarPerfilDto {
  @ApiPropertyOptional({ example: 'María López Rojas' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'El nombre debe tener al menos 3 caracteres' })
  @MaxLength(120)
  nombreCompleto?: string;

  @ApiPropertyOptional({ example: '70712345' })
  @IsOptional()
  @Matches(/^[0-9+\s-]{7,20}$/, { message: 'El teléfono solo puede tener números, espacios, + o - (7 a 20 caracteres)' })
  telefono?: string;
}

export class CambiarPasswordDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(1, { message: 'Escribe tu contraseña actual' })
  passwordActual: string;

  @ApiProperty({ example: 'NuevaClave2026' })
  @IsString()
  @MinLength(6, { message: 'La nueva contraseña debe tener al menos 6 caracteres' })
  @MaxLength(72, { message: 'La nueva contraseña no debe exceder 72 caracteres' })
  passwordNueva: string;
}
