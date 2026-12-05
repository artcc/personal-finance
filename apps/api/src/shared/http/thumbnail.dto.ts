import { ApiPropertyOptional } from '@nestjs/swagger';
import { maxThumbnailLength } from '../application/thumbnail.js';

export class ThumbnailDto {
  @ApiPropertyOptional({
    type: String,
    format: 'byte',
    maxLength: maxThumbnailLength,
    nullable: true,
    description:
      'Base64 PNG thumbnail, up to 96 × 96 pixels. Omit to keep the current image; null removes it.',
  })
  image?: string | null | undefined;
}
