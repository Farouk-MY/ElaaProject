import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AUTH_COOKIE_NAME } from '../common/constants/auth.constants.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { QueryReservationsDto } from './dto/query-reservations.dto.js';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto.js';
import { ReservationsService } from './reservations.service.js';

@ApiTags('Reservations')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @Roles(Role.CUSTOMER)
  @ApiCreatedResponse({ description: 'Reservation created and pickup code generated' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateReservationDto) {
    return this.reservationsService.createReservation(user, dto);
  }

  @Get('my')
  @Roles(Role.CUSTOMER)
  @ApiOkResponse({ description: 'List of reservations for the authenticated customer' })
  listMyReservations(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryReservationsDto,
  ) {
    return this.reservationsService.listCustomerReservations(user, query);
  }

  @Get('partner')
  @Roles(Role.PARTNER)
  @ApiOkResponse({ description: 'List of customer reservations for the authenticated partner business' })
  listPartnerReservations(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryReservationsDto,
  ) {
    return this.reservationsService.listPartnerReservations(user, query);
  }

  @Patch(':id/status')
  @ApiOkResponse({
    description: 'Reservation status updated (CANCELLED by owning customer, PICKED_UP by owning partner)',
  })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateReservationStatusDto,
  ) {
    return this.reservationsService.updateReservationStatus(user, id, dto);
  }
}
