import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TrabajadoresService } from './trabajadores.service';
import { TrabajadoresController } from './trabajadores.controller';
import { PerfilTrabajador } from '../../entities/PerfilTrabajador';
import { Usuario } from '../../entities/Usuario';
import { HorarioAtencion } from '../../entities/HorarioAtencion';
import { SuspensionTrabajador } from '../../entities/SuspensionTrabajador';
import { Categoria, SolicitudServicio, Zona } from '../../entities';

@Module({
  imports: [TypeOrmModule.forFeature([PerfilTrabajador, Usuario, HorarioAtencion, SuspensionTrabajador, Categoria, Zona, SolicitudServicio])],
  controllers: [TrabajadoresController],
  providers: [TrabajadoresService],
  exports: [TrabajadoresService],
})
export class TrabajadoresModule {}
