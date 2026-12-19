import { ApiProperty } from '@nestjs/swagger';
import { ReservationStatus } from '@prisma/client';
import { IsIn } from 'class-validator';

export class UpdateReservationStatusDto {
  @ApiProperty({ enum: [ReservationStatus.CANCELLED, ReservationStatus.PICKED_UP] })
  @IsIn([ReservationStatus.CANCELLED, ReservationStatus.PICKED_UP], {
    message: 'Target status must be CANCELLED or PICKED_UP',
  })
  status: ReservationStatus;
}
