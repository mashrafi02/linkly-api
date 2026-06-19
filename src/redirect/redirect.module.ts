import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Link } from '../links/link.entity';
import { RedirectController } from './redirect.controller';
import { RedirectService } from './rederect.service';

@Module({
  imports: [TypeOrmModule.forFeature([Link])],
  controllers: [RedirectController],
  providers: [RedirectService],
  exports: [RedirectService],
})
export class RedirectModule {}