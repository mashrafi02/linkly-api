import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Query,
  Res,
} from '@nestjs/common';
import { LinksService } from './links.service';
import { CreateLinkDto } from './dto/create-link.dto';
import { UpdateLinkDto } from './dto/update-link.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { QrService } from './qr.service';
import { QrQueryDto } from './dto/qr-query.dto';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { getPlanFeatures } from '../common/constants/plan-features';
import { getUserPlan } from '../common/helpers/get-user-plan';
import { ForbiddenException } from '@nestjs/common';

@Controller('links')
@UseGuards(JwtAuthGuard)
export class LinksController {
  constructor(
    private linksService: LinksService,
    private qrService: QrService,
    private dataSource: DataSource,
  ) {}

  @Post()
  create(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateLinkDto,
  ) {
    return this.linksService.create(user.id, dto);
  }

  @Get()
  findAll(@CurrentUser() user: { id: string }) {
    return this.linksService.findAllByUser(user.id);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.linksService.findOne(id, user.id);
  }

  @Get(':id/qr')
  async getQrCode(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
    @Query() query: QrQueryDto,
    @Res() res: Response,
  ) {
    const link = await this.linksService.findOne(id, user.id);

    // Check format access
    const plan = await getUserPlan(this.dataSource, user.id);
    const features = getPlanFeatures(plan);

    if (!features.qrFormats.includes(query.format)) {
      throw new ForbiddenException(
        `QR ${query.format.toUpperCase()} format requires a Pro plan or higher.`,
      );
    }

    const { data, contentType } = await this.qrService.generate(
      link.slug,
      query.format,
      query.size,
    );

    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `inline; filename="qr-${link.slug}.${query.format}"`,
    });

    return res.send(data);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateLinkDto,
  ) {
    return this.linksService.update(id, user.id, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.linksService.remove(id, user.id);
  }
}
