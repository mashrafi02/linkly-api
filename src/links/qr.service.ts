import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';
import { QrFormat } from './dto/qr-query.dto';

@Injectable()
export class QrService {
  private baseUrl: string;

  constructor(private config: ConfigService) {
    this.baseUrl = this.config.getOrThrow<string>('BASE_URL');
  }

  async generate(
    slug: string,
    format: QrFormat,
    size: number,
  ): Promise<{ data: Buffer | string; contentType: string }> {
    const url = `${this.baseUrl}/r/${slug}`;

    if (format === QrFormat.SVG) {
      const svg = await QRCode.toString(url, {
        type: 'svg',
        width: size,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      });

      return {
        data: svg,
        contentType: 'image/svg+xml',
      };
    }

    const png = await QRCode.toBuffer(url, {
      type: 'png',
      width: size,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });

    return {
      data: png,
      contentType: 'image/png',
    };
  }
}