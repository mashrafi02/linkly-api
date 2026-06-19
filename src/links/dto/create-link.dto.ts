import {
  IsUrl,
  IsString,
  IsOptional,
  IsDateString,
  IsInt,
  Min,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateLinkDto {
  @IsUrl()
  originalUrl: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'Slug can only contain letters, numbers, hyphens, and underscores',
  })
  customSlug?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsString()
  @IsOptional()
  @MinLength(6)
  password?: string;

  @IsDateString()
  @IsOptional()
  expiresAt?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  clickLimit?: number;
}
