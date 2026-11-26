import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Actor, CurrentActor, InviteDto, Paged, ParseObjectIdPipe, Role, Roles } from '../common';
import { CreateInviteDto, ListInvitesQueryDto, UpdateInviteDto } from './invites.dto';
import { InvitesService } from './invites.service';

@Controller('invites')
@Roles(Role.MANAGER)
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  list(@Query() query: ListInvitesQueryDto): Promise<Paged<InviteDto>> {
    return this.invites.list(query);
  }

  @Post()
  @HttpCode(201)
  create(@CurrentActor() actor: Actor, @Body() dto: CreateInviteDto): Promise<InviteDto> {
    return this.invites.create(actor, dto.email, dto.role);
  }

  @Patch(':id')
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateInviteDto,
  ): Promise<InviteDto> {
    return this.invites.changeRole(id, dto.role);
  }

  @Delete(':id')
  @HttpCode(204)
  cancel(@Param('id', ParseObjectIdPipe) id: string): Promise<void> {
    return this.invites.cancel(id);
  }
}
