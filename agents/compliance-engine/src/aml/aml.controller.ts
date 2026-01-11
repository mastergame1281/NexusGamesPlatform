import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiSecurity,
} from '@nestjs/swagger';
import { AmlService } from './aml.service';
import { PEPScreeningService } from './screening/pep-screening.service';
import { SanctionsScreeningService } from './screening/sanctions-screening.service';
import { SourceOfFundsService } from './sof/source-of-funds.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantId } from '../common/decorators/tenant.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/guards/jwt-auth.guard';
import {
  EvaluateTransactionDto,
  AlertFiltersDto,
  UpdateAlertStatusDto,
  AssignAlertDto,
  ScreenPlayerDto,
  UpdateScreeningStatusDto,
  RequestSOFDto,
  SubmitSOFDeclarationDto,
  AddSOFDocumentDto,
  ReviewSOFDto,
  CheckSOFRequiredDto,
} from './dto/aml.dto';

@ApiTags('AML')
@ApiBearerAuth()
@Controller('aml')
@UseGuards(RolesGuard)
export class AmlController {
  constructor(
    private readonly amlService: AmlService,
    private readonly pepScreening: PEPScreeningService,
    private readonly sanctionsScreening: SanctionsScreeningService,
    private readonly sofService: SourceOfFundsService,
  ) {}

  // ==================== Transaction Evaluation ====================

  @Post('evaluate')
  @ApiOperation({ summary: 'Evaluate a transaction against AML rules' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Evaluation results' })
  @Roles('admin', 'compliance', 'service')
  async evaluateTransaction(
    @TenantId() tenantId: string,
    @Body() dto: EvaluateTransactionDto,
  ) {
    const context = {
      playerId: dto.playerId,
      tenantId,
      jurisdiction: dto.jurisdiction,
      transaction: {
        ...dto.transaction,
        timestamp: new Date(dto.transaction.timestamp),
      },
      player: dto.player,
      history: dto.history,
    };

    return this.amlService.evaluateTransaction(tenantId, context);
  }

  // ==================== Alerts ====================

  @Get('alerts')
  @ApiOperation({ summary: 'Get AML alerts with filters' })
  @ApiResponse({ status: HttpStatus.OK, description: 'List of alerts' })
  @Roles('admin', 'compliance')
  async getAlerts(
    @TenantId() tenantId: string,
    @Query() filters: AlertFiltersDto,
  ) {
    return this.amlService.getAlerts(tenantId, filters);
  }

  @Get('alerts/statistics')
  @ApiOperation({ summary: 'Get alert statistics' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alert statistics' })
  @Roles('admin', 'compliance')
  async getAlertStatistics(@TenantId() tenantId: string) {
    return this.amlService.getAlertStatistics(tenantId);
  }

  @Get('alerts/:id')
  @ApiOperation({ summary: 'Get a single alert' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alert details' })
  @Roles('admin', 'compliance')
  async getAlert(@Param('id') id: string) {
    return this.amlService.getAlert(id);
  }

  @Put('alerts/:id/status')
  @ApiOperation({ summary: 'Update alert status' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Updated alert' })
  @Roles('admin', 'compliance')
  async updateAlertStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAlertStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.amlService.updateAlertStatus(
      id,
      dto.status,
      user.sub,
      dto.notes,
      dto.sarReferenceNumber,
    );
  }

  @Put('alerts/:id/assign')
  @ApiOperation({ summary: 'Assign alert to reviewer' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Assigned alert' })
  @Roles('admin', 'compliance')
  async assignAlert(
    @Param('id') id: string,
    @Body() dto: AssignAlertDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.amlService.assignAlert(id, dto.assignedTo, user.sub);
  }

  // ==================== Screening ====================

  @Post('screening/player')
  @ApiOperation({ summary: 'Screen player against PEP and Sanctions lists' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Screening results' })
  @Roles('admin', 'compliance', 'service')
  async screenPlayer(
    @TenantId() tenantId: string,
    @Body() dto: ScreenPlayerDto,
  ) {
    const playerData = {
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      nationality: dto.nationality,
      countryOfResidence: dto.countryOfResidence,
    };

    return this.amlService.screenPlayer(tenantId, dto.playerId, playerData);
  }

  @Post('screening/pep')
  @ApiOperation({ summary: 'Screen player against PEP lists only' })
  @ApiResponse({ status: HttpStatus.OK, description: 'PEP screening results' })
  @Roles('admin', 'compliance', 'service')
  async pepScreen(
    @TenantId() tenantId: string,
    @Body() dto: ScreenPlayerDto,
  ) {
    const playerData = {
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      nationality: dto.nationality,
      countryOfResidence: dto.countryOfResidence,
    };

    return this.pepScreening.screenPlayer(tenantId, dto.playerId, playerData);
  }

  @Post('screening/sanctions')
  @ApiOperation({ summary: 'Screen player against Sanctions lists only' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Sanctions screening results' })
  @Roles('admin', 'compliance', 'service')
  async sanctionsScreen(
    @TenantId() tenantId: string,
    @Body() dto: ScreenPlayerDto,
  ) {
    const playerData = {
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      nationality: dto.nationality,
      countryOfResidence: dto.countryOfResidence,
    };

    return this.sanctionsScreening.screenPlayer(tenantId, dto.playerId, playerData);
  }

  @Get('screening/player/:playerId')
  @ApiOperation({ summary: 'Get latest screening results for a player' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Screening results' })
  @Roles('admin', 'compliance')
  async getScreeningResults(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    const [pepResult, sanctionsResult] = await Promise.all([
      this.pepScreening.getLatestScreening(tenantId, playerId),
      this.sanctionsScreening.getLatestScreening(tenantId, playerId),
    ]);

    return {
      pep: pepResult,
      sanctions: sanctionsResult,
      blocked: await this.sanctionsScreening.isBlocked(tenantId, playerId),
    };
  }

  @Put('screening/:id/status')
  @ApiOperation({ summary: 'Update screening result status' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Updated screening' })
  @Roles('admin', 'compliance')
  async updateScreeningStatus(
    @Param('id') id: string,
    @Body() dto: UpdateScreeningStatusDto,
    @CurrentUser() user: JwtPayload,
  ) {
    // Try both services - one will succeed
    try {
      return await this.pepScreening.updateStatus(id, dto.status, user.sub, dto.notes);
    } catch {
      return await this.sanctionsScreening.updateStatus(id, dto.status, user.sub, dto.notes);
    }
  }

  // ==================== Source of Funds ====================

  @Post('sof/check-required')
  @ApiOperation({ summary: 'Check if SOF verification is required' })
  @ApiResponse({ status: HttpStatus.OK, description: 'SOF requirement status' })
  @Roles('admin', 'compliance', 'service')
  async checkSOFRequired(
    @TenantId() tenantId: string,
    @Body() dto: CheckSOFRequiredDto,
  ) {
    return this.sofService.checkSOFRequired(
      tenantId,
      dto.playerId,
      dto.jurisdiction,
      dto.totalDeposits,
      dto.currency,
    );
  }

  @Post('sof/request')
  @ApiOperation({ summary: 'Request SOF verification' })
  @ApiResponse({ status: HttpStatus.CREATED, description: 'SOF verification created' })
  @Roles('admin', 'compliance', 'service')
  async requestSOF(
    @TenantId() tenantId: string,
    @Body() dto: RequestSOFDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sofService.requestSOFVerification(
      tenantId,
      dto.playerId,
      dto.reason,
      dto.triggerAmount,
      dto.triggerCurrency,
      dto.jurisdiction,
      user.sub,
    );
  }

  @Post('sof/:id/declaration')
  @ApiOperation({ summary: 'Submit SOF declaration' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Declaration submitted' })
  async submitDeclaration(
    @Param('id') id: string,
    @Body() dto: SubmitSOFDeclarationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sofService.submitDeclaration(id, user.sub, dto);
  }

  @Post('sof/:id/document')
  @ApiOperation({ summary: 'Add document to SOF verification' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Document added' })
  async addDocument(
    @Param('id') id: string,
    @Body() dto: AddSOFDocumentDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sofService.addDocument(id, user.sub, dto);
  }

  @Put('sof/:id/review')
  @ApiOperation({ summary: 'Review SOF verification' })
  @ApiResponse({ status: HttpStatus.OK, description: 'SOF reviewed' })
  @Roles('admin', 'compliance')
  async reviewSOF(
    @Param('id') id: string,
    @Body() dto: ReviewSOFDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sofService.reviewSOF(id, user.sub, dto.approved, dto.notes);
  }

  @Get('sof/player/:playerId')
  @ApiOperation({ summary: 'Get SOF verifications for a player' })
  @ApiResponse({ status: HttpStatus.OK, description: 'SOF verifications' })
  @Roles('admin', 'compliance')
  async getPlayerSOF(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.sofService.getPlayerVerifications(tenantId, playerId);
  }

  @Get('sof/pending')
  @ApiOperation({ summary: 'Get pending SOF verifications for review' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Pending verifications' })
  @Roles('admin', 'compliance')
  async getPendingSOF(
    @TenantId() tenantId: string,
    @Query('page') page = 0,
    @Query('limit') limit = 50,
  ) {
    return this.sofService.getPendingReviews(tenantId, page, limit);
  }

  @Get('sof/:id')
  @ApiOperation({ summary: 'Get SOF verification details' })
  @ApiResponse({ status: HttpStatus.OK, description: 'SOF verification' })
  @Roles('admin', 'compliance')
  async getSOF(@Param('id') id: string) {
    return this.sofService.getVerification(id);
  }

  @Post('sof/can-transact')
  @ApiOperation({ summary: 'Check if player can transact (SOF check)' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Transaction permission' })
  @Roles('admin', 'compliance', 'service')
  async canTransact(
    @TenantId() tenantId: string,
    @Body() dto: CheckSOFRequiredDto,
  ) {
    return this.sofService.canTransact(
      tenantId,
      dto.playerId,
      dto.jurisdiction,
      dto.totalDeposits,
      dto.currency,
    );
  }
}
