import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import {
  Actor,
  AllowCallers,
  AssignableUserDto,
  CurrentActor,
  InternalUserDto,
  Paged,
  ParseObjectIdPipe,
  Role,
  Roles,
  ServiceName,
  UserDto,
} from '../common';
import {
  AssignableQueryDto,
  ChangeRoleDto,
  ChangeStatusDto,
  InternalUsersQueryDto,
  ListUsersQueryDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles(Role.MANAGER)
  list(@Query() query: ListUsersQueryDto): Promise<Paged<UserDto>> {
    return this.users.list(query);
  }

  /** Active Reps and Managers, for assignee pickers and filters. */
  @Get('assignable')
  @Roles(Role.SALES_REP, Role.MANAGER)
  assignable(@Query() query: AssignableQueryDto): Promise<AssignableUserDto[]> {
    return this.users.assignable(query.q);
  }

  @Patch(':id/role')
  @Roles(Role.MANAGER)
  changeRole(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ChangeRoleDto,
  ): Promise<UserDto> {
    return this.users.changeRole(actor, id, dto.role);
  }

  @Patch(':id/status')
  @Roles(Role.MANAGER)
  changeStatus(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ChangeStatusDto,
  ): Promise<UserDto> {
    return this.users.changeStatus(actor, id, dto.status);
  }
}

/** Service-to-service routes. Never forwarded by the gateway. */
@Controller('internal/users')
export class UsersInternalController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @AllowCallers(ServiceName.LEAD)
  find(@Query() query: InternalUsersQueryDto): Promise<InternalUserDto[]> {
    return this.users.findForInternal(query.ids);
  }
}
