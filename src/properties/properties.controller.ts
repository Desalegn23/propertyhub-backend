import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Request, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { PropertiesService } from './properties.service';
import { Prisma, Role, PropertyStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

@ApiTags('properties')
@Controller('properties')
export class PropertiesController {
  constructor(
    private readonly propertiesService: PropertiesService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a property (Owner only)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        price: { type: 'number' },
        location: { type: 'string' },
        images: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
        },
      },
    },
  })
  @UseInterceptors(FilesInterceptor('images'))
  async create(
    @Body() body: any,
    @UploadedFiles() files: Array<Express.Multer.File>,
    @Request() req,
  ) {
    const images: string[] = [];
    if (files) {
      for (const file of files) {
        const result = await this.cloudinaryService.uploadImage(file);
        if (result && result.secure_url) {
          images.push(result.secure_url);
        }
      }
    }

    const createPropertyDto: Prisma.PropertyCreateInput = {
      title: body.title,
      description: body.description,
      price: Number(body.price),
      location: body.location,
      images: images,
      owner: { connect: { id: req.user.userId } },
    };
    
    // We pass the DTO without the owner connect here because the service adds it, 
    // but looking at service implementation it expects `data` and `ownerId`. 
    // Let's adjust slightly: pass 'createPropertyDto' but remove 'owner' connect relation 
    // from it before passing to service, OR update service to handle it.
    // The service handles owner connection via ownerId arg.
    // So we just pass the scalar fields here.
     
    const propertyData: any = {
        title: body.title,
        description: body.description,
        price: Number(body.price),
        location: body.location,
        images: images,
    };

    return this.propertiesService.create(propertyData, req.user.userId);
  }

  @Get()
  @ApiOperation({ summary: 'Get all published properties' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'minPrice', required: false })
  @ApiQuery({ name: 'maxPrice', required: false })
  findAll(
      @Query('search') search?: string,
      @Query('minPrice') minPrice?: string,
      @Query('maxPrice') maxPrice?: string,
  ) {
    const where: Prisma.PropertyWhereInput = {
        status: PropertyStatus.PUBLISHED,
        AND: [],
    };

    if (search) {
        (where.AND as any).push({
            OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { location: { contains: search, mode: 'insensitive' } },
            ]
        });
    }
    if (minPrice) {
        (where.AND as any).push({ price: { gte: Number(minPrice) } });
    }
    if (maxPrice) {
        (where.AND as any).push({ price: { lte: Number(maxPrice) } });
    }

    return this.propertiesService.findAll({ where });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get property details' })
  findOne(@Param('id') id: string) {
    return this.propertiesService.findOne(+id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update property' })
  update(@Param('id') id: string, @Body() updatePropertyDto: Prisma.PropertyUpdateInput, @Request() req) {
    return this.propertiesService.update(+id, updatePropertyDto, req.user.userId, req.user.role);
  }

  @Patch(':id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Publish property (transactional)' })
  publish(@Param('id') id: string, @Request() req) {
    return this.propertiesService.publish(+id, req.user.userId, req.user.role);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Soft delete property' })
  remove(@Param('id') id: string, @Request() req) {
    return this.propertiesService.remove(+id, req.user.userId, req.user.role);
  }
}
