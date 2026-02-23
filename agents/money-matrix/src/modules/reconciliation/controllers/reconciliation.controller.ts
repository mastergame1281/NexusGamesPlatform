import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { Request } from 'express';
import { ReconciliationBatchService } from '../services/reconciliation-batch.service';
import { DiscrepancyService } from '../services/discrepancy.service';
import { MatchingService } from '../services/matching.service';
import {
  CreateBatchDto,
  BatchFilterDto,
  DiscrepancyFilterDto,
  AssignDiscrepancyDto,
  UpdateDiscrepancyStatusDto,
  ResolveDiscrepancyDto,
  EscalateDiscrepancyDto,
  AddCommentDto,
  AddEvidenceDto,
  ManualMatchDto,
  BatchSummaryDto,
  DiscrepancyStatsDto,
} from '../dto/reconciliation.dto';

@ApiTags('Reconciliation')
@Controller('reconciliation')
@ApiBearerAuth()
export class ReconciliationController {
  constructor(
    private readonly batchService: ReconciliationBatchService,
    private readonly discrepancyService: DiscrepancyService,
    private readonly matchingService: MatchingService,
  ) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  // ===== Batch Endpoints =====

  @Post('batches')
  @ApiOperation({ summary: 'Create a new reconciliation batch' })
  @ApiResponse({ status: 201, description: 'Batch created' })
  async createBatch(
    @Body() dto: CreateBatchDto,
    @Query('initiatedBy') initiatedBy: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.batchService.createBatch({
      ...dto,
      initiatedBy,
      tenantId,
    });
  }

  @Post('batches/:id/process')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Process batch with provider file' })
  @ApiParam({ name: 'id', description: 'Batch ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Batch processed' })
  async processBatch(
    @Param('id') id: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string },
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.batchService.processBatch(id, file.buffer, file.originalname, tenantId);
  }

  @Get('batches')
  @ApiOperation({ summary: 'Get reconciliation batches' })
  @ApiResponse({ status: 200, description: 'Batches retrieved' })
  async getBatches(@Query() filters: BatchFilterDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    const { page = 0, limit = 20, ...filterParams } = filters;
    return this.batchService.getBatches({ ...filterParams, tenantId }, page + 1, limit);
  }

  @Get('batches/summary')
  @ApiOperation({ summary: 'Get batch summary statistics' })
  @ApiResponse({ status: 200, description: 'Summary retrieved', type: BatchSummaryDto })
  async getBatchSummary(
    @Query('providerId') providerId: string | undefined,
    @Query('fromDate') fromDate: Date | undefined,
    @Query('toDate') toDate: Date | undefined,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.batchService.getBatchSummary(providerId, tenantId, fromDate, toDate);
  }

  @Get('batches/:id')
  @ApiOperation({ summary: 'Get batch by ID' })
  @ApiParam({ name: 'id', description: 'Batch ID' })
  @ApiResponse({ status: 200, description: 'Batch retrieved' })
  async getBatchById(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.batchService.getBatchById(id, tenantId);
  }

  @Get('batches/:id/records')
  @ApiOperation({ summary: 'Get records for a batch' })
  @ApiParam({ name: 'id', description: 'Batch ID' })
  @ApiResponse({ status: 200, description: 'Records retrieved' })
  async getBatchRecords(
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.batchService.getBatchRecords(id, page, limit, tenantId);
  }

  @Post('batches/:id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a failed batch' })
  @ApiParam({ name: 'id', description: 'Batch ID' })
  @ApiResponse({ status: 200, description: 'Batch reset for retry' })
  async retryBatch(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.batchService.retryBatch(id, tenantId);
  }

  // ===== Discrepancy Endpoints =====

  @Get('discrepancies')
  @ApiOperation({ summary: 'Get discrepancies' })
  @ApiResponse({ status: 200, description: 'Discrepancies retrieved' })
  async getDiscrepancies(@Query() filters: DiscrepancyFilterDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    const { page = 0, limit = 20, ...filterParams } = filters;
    return this.discrepancyService.getDiscrepancies({ ...filterParams, tenantId }, page + 1, limit);
  }

  @Get('discrepancies/stats')
  @ApiOperation({ summary: 'Get discrepancy statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved', type: DiscrepancyStatsDto })
  async getDiscrepancyStats(
    @Query('providerId') providerId: string | undefined,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.getStats(tenantId, providerId);
  }

  @Get('discrepancies/:id')
  @ApiOperation({ summary: 'Get discrepancy by ID' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Discrepancy retrieved' })
  async getDiscrepancyById(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.getById(id, tenantId);
  }

  @Post('discrepancies/:id/assign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign discrepancy to user' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Discrepancy assigned' })
  async assignDiscrepancy(
    @Param('id') id: string,
    @Body() dto: AssignDiscrepancyDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.assign(id, dto.assignTo, dto.assignedBy, tenantId);
  }

  @Put('discrepancies/:id/status')
  @ApiOperation({ summary: 'Update discrepancy status' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Status updated' })
  async updateDiscrepancyStatus(
    @Param('id') id: string,
    @Body() dto: UpdateDiscrepancyStatusDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.updateStatus(id, dto.status, dto.updatedBy, dto.notes, tenantId);
  }

  @Post('discrepancies/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve discrepancy' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Discrepancy resolved' })
  async resolveDiscrepancy(
    @Param('id') id: string,
    @Body() dto: ResolveDiscrepancyDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.resolve(id, dto, tenantId);
  }

  @Post('discrepancies/:id/escalate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Escalate discrepancy' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Discrepancy escalated' })
  async escalateDiscrepancy(
    @Param('id') id: string,
    @Body() dto: EscalateDiscrepancyDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.escalate(id, dto, tenantId);
  }

  @Post('discrepancies/:id/comment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add comment to discrepancy' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Comment added' })
  async addComment(
    @Param('id') id: string,
    @Body() dto: AddCommentDto,
    @Query('userId') userId: string,
    @Query('userName') userName: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.addComment(
      id,
      userId,
      userName,
      dto.comment,
      dto.isInternal ?? true,
      tenantId,
    );
  }

  @Post('discrepancies/:id/evidence')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add evidence to discrepancy' })
  @ApiParam({ name: 'id', description: 'Discrepancy ID' })
  @ApiResponse({ status: 200, description: 'Evidence added' })
  async addEvidence(
    @Param('id') id: string,
    @Body() dto: AddEvidenceDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.discrepancyService.addEvidence(id, dto, tenantId);
  }

  // ===== Manual Matching =====

  @Post('manual-match')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually match two records' })
  @ApiResponse({ status: 200, description: 'Records matched' })
  async manualMatch(@Body() dto: ManualMatchDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    await this.matchingService.manualMatch(
      dto.internalRecordId,
      dto.externalRecordId,
      dto.matchedBy,
      tenantId,
    );
    return { success: true, message: 'Records matched successfully' };
  }

  // ===== Reports =====

  @Get('reports/summary')
  @ApiOperation({ summary: 'Get reconciliation summary report' })
  @ApiResponse({ status: 200, description: 'Report generated' })
  async getSummaryReport(
    @Query('providerId') providerId: string | undefined,
    @Query('fromDate') fromDate: Date | undefined,
    @Query('toDate') toDate: Date | undefined,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const [batchSummary, discrepancyStats] = await Promise.all([
      this.batchService.getBatchSummary(providerId, tenantId, fromDate, toDate),
      this.discrepancyService.getStats(tenantId, providerId),
    ]);

    return {
      periodStart: fromDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      periodEnd: toDate || new Date(),
      batchSummary,
      discrepancyStats,
    };
  }

  // ===== Maintenance =====

  @Post('maintenance/update-aging')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update aging for all open discrepancies' })
  @ApiResponse({ status: 200, description: 'Aging updated' })
  async updateAging(@Req() req: Request) {
    const tenantId = this.getTenantId(req);
    const updated = await this.discrepancyService.updateAging(tenantId);
    return { updated };
  }
}
