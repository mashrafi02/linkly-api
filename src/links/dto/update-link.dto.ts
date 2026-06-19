import {
  IsUrl,
  IsString,
  IsOptional,
  IsBoolean,
  IsDateString,
  IsInt,
  Min,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateLinkDto {
  @IsUrl()
  @IsOptional()
  originalUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsDateString()
  @IsOptional()
  expiresAt?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  clickLimit?: number;

  @IsString()
  @IsOptional()
  @MinLength(4)
  password?: string;

  @IsBoolean()
  @IsOptional()
  removePassword?: boolean;
}