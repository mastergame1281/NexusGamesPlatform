import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { HealthMetricsService } from '../services/health-metrics.service';
import { CircuitBreakerService } from '../services/circuit-breaker.service';
import { HealthAlertService } from '../services/health-alert.service';
import {
  GetMetricsDto,
  UpdateCircuitConfigDto,
  ForceCircuitDto,
  AcknowledgeAlertDto,
  ResolveAlertDto,
  SuppressAlertDto,
  SetThresholdsDto,
  AlertFilterDto,
  ProviderHealthDto,
  CircuitBreakerStateDto,
  DashboardSummaryDto,
} from '../dto';

@ApiTags('Provider Health')
@Controller('provider-health')
export class ProviderHealthController {
  constructor(
    private readonly metricsService: HealthMetricsService,
    private readonly circuitBreakerService: CircuitBreakerService,
    private readonly alertService: HealthAlertService,
  ) {}

  // =====================
  // Dashboard Endpoints
  // =====================

  @Get('dashboard')
  @ApiOperation({ summary: 'Get health dashboard summary' })
  @ApiResponse({ status: 200, type: DashboardSummaryDto })
  async getDashboard(): Promise<DashboardSummaryDto> {
    const [providers, alertStats] = await Promise.all([
      this.metricsService.getAllProvidersHealth(),
      this.alertService.getAlertStats(),
    ]);

    const healthyCount = providers.filter(p => p.isHealthy).length;

    return {
      totalProviders: providers.length,
      healthyProviders: healthyCount,
      unhealthyProviders: providers.length - healthyCount,
      activeAlerts: alertStats.activeCount,
      providers,
      alertStats,
    };
  }

  // =====================
  // Provider Health Endpoints
  // =====================

  @Get('providers')
  @ApiOperation({ summary: 'Get all providers health status' })
  @ApiResponse({ status: 200, type: [ProviderHealthDto] })
  async getAllProvidersHealth(): Promise<ProviderHealthDto[]> {
    return this.metricsService.getAllProvidersHealth();
  }

  @Get('providers/:providerId')
  @ApiOperation({ summary: 'Get health status for a specific provider' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  @ApiResponse({ status: 200, type: ProviderHealthDto })
  async getProviderHealth(
    @Param('providerId', ParseUUIDPipe) providerId: string,
  ): Promise<ProviderHealthDto | null> {
    return this.metricsService.getProviderHealth(providerId);
  }

  @Get('providers/:providerId/metrics')
  @ApiOperation({ summary: 'Get detailed metrics for a provider' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async getProviderMetrics(
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Query() query: GetMetricsDto,
  ) {
    const timeWindow = query.timeWindow || 'HOUR';
    const fromDate = query.fromDate || new Date(Date.now() - 24 * 60 * 60 * 1000);
    const toDate = query.toDate || new Date();
    return this.metricsService.getMetrics(
      providerId,
      timeWindow as any,
      fromDate,
      toDate,
    );
  }

  @Get('providers/:providerId/metrics/trends')
  @ApiOperation({ summary: 'Get metrics trends for a provider' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async getProviderTrends(
    @Param('providerId', ParseUUIDPipe) providerId: string,
  ) {
    // Return metrics for the last 24 hours as trend data
    const fromDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const toDate = new Date();
    return this.metricsService.getMetrics(providerId, 'HOUR' as any, fromDate, toDate);
  }

  // =====================
  // Circuit Breaker Endpoints
  // =====================

  @Get('circuit-breakers')
  @ApiOperation({ summary: 'Get all circuit breaker states' })
  @ApiResponse({ status: 200, type: [CircuitBreakerStateDto] })
  async getAllCircuitStates(): Promise<CircuitBreakerStateDto[]> {
    const states = await this.circuitBreakerService.getAllStates();
    return states.map(state => ({
      providerId: state.providerId,
      state: state.state,
      failureCount: state.failureCount,
      successCount: state.successCount,
      lastFailureAt: state.lastFailureAt,
      lastSuccessAt: state.lastSuccessAt,
      nextRetryAt: state.nextRetryAt,
      failureThreshold: state.failureThreshold,
      successThreshold: state.successThreshold,
      timeoutMs: state.timeoutMs,
    }));
  }

  @Get('circuit-breakers/:providerId')
  @ApiOperation({ summary: 'Get circuit breaker state for a provider' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  @ApiResponse({ status: 200, type: CircuitBreakerStateDto })
  async getCircuitState(
    @Param('providerId', ParseUUIDPipe) providerId: string,
  ): Promise<CircuitBreakerStateDto> {
    const state = await this.circuitBreakerService.getState(providerId);
    return {
      providerId: state.providerId,
      state: state.state,
      failureCount: state.failureCount,
      successCount: state.successCount,
      lastFailureAt: state.lastFailureAt,
      lastSuccessAt: state.lastSuccessAt,
      nextRetryAt: state.nextRetryAt,
      failureThreshold: state.failureThreshold,
      successThreshold: state.successThreshold,
      timeoutMs: state.timeoutMs,
    };
  }

  @Put('circuit-breakers/:providerId/config')
  @ApiOperation({ summary: 'Update circuit breaker configuration' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async updateCircuitConfig(
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Body() dto: UpdateCircuitConfigDto,
  ) {
    await this.circuitBreakerService.updateConfig(providerId, dto);
    return { success: true, message: 'Circuit breaker configuration updated' };
  }

  @Post('circuit-breakers/:providerId/force-open')
  @ApiOperation({ summary: 'Force open circuit breaker (disable provider)' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async forceOpenCircuit(
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Body() dto: ForceCircuitDto,
  ) {
    await this.circuitBreakerService.forceOpen(providerId, dto.reason);
    return { success: true, message: 'Circuit breaker forced open' };
  }

  @Post('circuit-breakers/:providerId/force-close')
  @ApiOperation({ summary: 'Force close circuit breaker (enable provider)' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async forceCloseCircuit(
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Body() dto: ForceCircuitDto,
  ) {
    await this.circuitBreakerService.forceClose(providerId);
    return { success: true, message: 'Circuit breaker forced closed' };
  }

  @Post('circuit-breakers/:providerId/reset')
  @ApiOperation({ summary: 'Reset circuit breaker state' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async resetCircuit(
    @Param('providerId', ParseUUIDPipe) providerId: string,
  ) {
    await this.circuitBreakerService.forceClose(providerId);
    return { success: true, message: 'Circuit breaker reset' };
  }

  // =====================
  // Alert Endpoints
  // =====================

  @Get('alerts')
  @ApiOperation({ summary: 'Get alerts with filters' })
  async getAlerts(@Query() filter: AlertFilterDto) {
    const status = filter.status as string | undefined;
    if (status === 'ACTIVE' || status === 'ACKNOWLEDGED' || !status) {
      return this.alertService.getActiveAlerts(filter.providerId);
    }
    return this.alertService.getAlertHistory(filter.providerId, filter.limit);
  }

  @Get('alerts/stats')
  @ApiOperation({ summary: 'Get alert statistics' })
  async getAlertStats() {
    return this.alertService.getAlertStats();
  }

  @Get('alerts/:alertId')
  @ApiOperation({ summary: 'Get alert by ID' })
  @ApiParam({ name: 'alertId', description: 'Alert UUID' })
  async getAlert(@Param('alertId', ParseUUIDPipe) alertId: string) {
    const alerts = await this.alertService.getAlertHistory();
    return alerts.find(a => a.id === alertId);
  }

  @Post('alerts/:alertId/acknowledge')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  @ApiParam({ name: 'alertId', description: 'Alert UUID' })
  async acknowledgeAlert(
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @Body() dto: AcknowledgeAlertDto,
  ) {
    return this.alertService.acknowledgeAlert(alertId, dto.acknowledgedBy);
  }

  @Post('alerts/:alertId/resolve')
  @ApiOperation({ summary: 'Resolve an alert' })
  @ApiParam({ name: 'alertId', description: 'Alert UUID' })
  async resolveAlert(
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @Body() dto: ResolveAlertDto,
  ) {
    return this.alertService.resolveAlert(alertId, dto.resolvedBy);
  }

  @Post('alerts/:alertId/suppress')
  @ApiOperation({ summary: 'Suppress an alert temporarily' })
  @ApiParam({ name: 'alertId', description: 'Alert UUID' })
  async suppressAlert(
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @Body() dto: SuppressAlertDto,
  ) {
    return this.alertService.suppressAlert(
      alertId,
      dto.suppressedBy,
      dto.durationMinutes,
      dto.reason,
    );
  }

  // =====================
  // Threshold Configuration
  // =====================

  @Get('thresholds/:providerId')
  @ApiOperation({ summary: 'Get alert thresholds for a provider' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async getThresholds(@Param('providerId', ParseUUIDPipe) providerId: string) {
    return this.alertService.getThresholds(providerId);
  }

  @Put('thresholds/:providerId')
  @ApiOperation({ summary: 'Set alert thresholds for a provider' })
  @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  async setThresholds(
    @Param('providerId', ParseUUIDPipe) providerId: string,
    @Body() dto: SetThresholdsDto,
  ) {
    this.alertService.setThresholds(providerId, dto);
    return { success: true, message: 'Thresholds updated' };
  }

  // =====================
  // Manual Recording (for testing/integration)
  // =====================
  // NOTE: recordRequest method needs to be implemented in HealthMetricsService
  // @Post('providers/:providerId/record')
  // @ApiOperation({ summary: 'Manually record a provider request result' })
  // @ApiParam({ name: 'providerId', description: 'Provider UUID' })
  // async recordRequest(
  //   @Param('providerId', ParseUUIDPipe) providerId: string,
  //   @Body() data: { success: boolean; responseTimeMs: number; errorType?: string },
  // ) {
  //   await this.metricsService.recordRequest(
  //     providerId,
  //     data.success,
  //     data.responseTimeMs,
  //     data.errorType,
  //   );
  //   return { success: true, message: 'Request recorded' };
  // }
}
