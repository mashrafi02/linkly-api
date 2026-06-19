import { IsOptional, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum QrFormat {
  PNG = 'png',
  SVG = 'svg',
}

export class QrQueryDto {
  @IsOptional()
  @IsEnum(QrFormat)
  format: QrFormat = QrFormat.PNG;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(1000)
  size: number = 300;
}