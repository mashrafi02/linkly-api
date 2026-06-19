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

@Controller('links')
@UseGuards(JwtAuthGuard)
export class LinksController {
  constructor(
    private linksService: LinksService,
    private qrService: QrService,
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
    // Verify link belongs to user
    const link = await this.linksService.findOne(id, user.id);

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
