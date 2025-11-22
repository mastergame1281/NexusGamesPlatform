import { Controller, Post, Get, Param, Logger } from '@nestjs/common';
import { CatalogBuilderService, CatalogBuildResult, ProviderSummary } from './catalog-builder.service';

@Controller('catalog')
export class CatalogController {
  private readonly logger = new Logger(CatalogController.name);

  constructor(private readonly catalogBuilderService: CatalogBuilderService) {}

  /**
   * Build the entire games catalog from aggregator mappings
   * POST /v1/api/catalog/build
   */
  @Post('build')
  async buildCatalog(): Promise<CatalogBuildResult> {
    this.logger.log('Building games catalog from aggregator mappings');
    return this.catalogBuilderService.buildCatalog();
  }

  /**
   * Build catalog for a specific provider
   * POST /v1/api/catalog/build/:providerCode
   */
  @Post('build/:providerCode')
  async buildProviderCatalog(
    @Param('providerCode') providerCode: string
  ): Promise<CatalogBuildResult> {
    this.logger.log(`Building catalog for provider: ${providerCode}`);
    return this.catalogBuilderService.buildProviderCatalog(providerCode);
  }

  /**
   * Get catalog summary
   * GET /v1/api/catalog/summary
   */
  @Get('summary')
  async getCatalogSummary(): Promise<{
    totalProviders: number;
    totalGames: number;
    activeGames: number;
    providers: ProviderSummary[];
  }> {
    return this.catalogBuilderService.getCatalogSummary();
  }
}
