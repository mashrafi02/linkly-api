import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Link } from './link.entity';
import { User } from '../users/user.entity';
import { LinksController } from './links.controller';
import { LinksService } from './links.service';
import { RedisModule } from 'src/redis/redis.module';
import { LinkCleanupService } from './link-cleanup.service';
import { QrService } from './qr.service';

@Module({
  imports: [TypeOrmModule.forFeature([Link, User]), RedisModule],
  controllers: [LinksController],
  providers: [LinksService, LinkCleanupService, QrService],
  exports: [LinksService, TypeOrmModule],
})
export class LinksModule {}
