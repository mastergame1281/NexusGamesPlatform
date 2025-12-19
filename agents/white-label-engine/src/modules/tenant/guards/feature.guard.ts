import { Injectable, CanActivate, ExecutionContext, ForbiddenException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FeatureGateService } from '../feature-gate.service';

export const REQUIRED_FEATURE_KEY = 'required_feature';
export const RequireFeature = (feature: string) => SetMetadata(REQUIRED_FEATURE_KEY, feature);

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private featureGate: FeatureGateService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.get<string>(
      REQUIRED_FEATURE_KEY,
      context.getHandler(),
    );

    if (!requiredFeature) return true;

    const request = context.switchToHttp().getRequest();
    const tenantId = request.tenantId;

    if (!tenantId) {
      throw new ForbiddenException('Tenant context required');
    }

    const hasFeature = await this.featureGate.checkFeature(tenantId, requiredFeature);

    if (!hasFeature) {
      throw new ForbiddenException(`Feature '${requiredFeature}' not available for your plan`);
    }

    return true;
  }
}
