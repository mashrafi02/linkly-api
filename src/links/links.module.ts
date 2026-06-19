import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Link } from './link.entity';
import { LinksController } from './links.controller';
import { LinksService } from './links.service';
import { RedisModule } from 'src/redis/redis.module';

@Module({
  imports: [TypeOrmModule.forFeature([Link]), RedisModule],
  controllers: [LinksController],
  providers: [LinksService],
  exports: [LinksService, TypeOrmModule],
})
export class LinksModule {}
