import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Click } from './click.entity';
import { Link } from 'src/links/link.entity';
import { ClickWorkerService } from './click-worker.service';

@Module({
  imports: [TypeOrmModule.forFeature([Click, Link])],
  providers: [ClickWorkerService],
  exports: [TypeOrmModule],
})
export class ClicksModule {}
