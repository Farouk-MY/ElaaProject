import { ApiPropertyOptional } from '@nestjs/swagger';
import { ReservationStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

export class QueryReservationsDto {
  @ApiPropertyOptional({ enum: ReservationStatus })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() !== '' ? value.trim().toUpperCase() : undefined,
  )
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(ReservationStatus)
  status?: ReservationStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined,
  )
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('4')
  offerId?: string;

  @ApiPropertyOptional({ description: 'Search by pickup code or customer name/email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined,
  )
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(80)
  search?: string;
}
