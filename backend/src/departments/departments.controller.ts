import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { AddDepartmentUsersDto } from './dto/add-users.dto';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { DepartmentsService } from './departments.service';

@ApiTags('departments')
@Controller('departments')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Danh sách đơn vị' })
  findAll() {
    return this.departments.findAll();
  }

  @Get(':id')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Chi tiết đơn vị' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.departments.findOne(id);
  }

  @Post()
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Tạo đơn vị' })
  create(@Body() dto: CreateDepartmentDto) {
    return this.departments.create(dto);
  }

  @Patch(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Cập nhật đơn vị' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDepartmentDto) {
    return this.departments.update(id, dto);
  }

  @Delete(':id')
  @Permissions('departments:delete')
  @ApiOperation({ summary: 'Xóa đơn vị' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.departments.remove(id);
  }

  @Post(':id/users')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Gán nhiều user vào đơn vị (set users.department_id)' })
  addUsers(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddDepartmentUsersDto) {
    return this.departments.addUsers(id, dto.userIds);
  }
}
