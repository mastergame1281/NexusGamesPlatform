import { Tenant, TenantStatus } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Settings, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface TenantCardProps {
  tenant: Tenant;
}

export function TenantCard({ tenant }: TenantCardProps) {
  const statusColors = {
    [TenantStatus.ACTIVE]: 'bg-success text-white',
    [TenantStatus.PENDING]: 'bg-warning text-white',
    [TenantStatus.SUSPENDED]: 'bg-error text-white',
    [TenantStatus.TRIAL]: 'bg-info text-white',
    [TenantStatus.CANCELLED]: 'bg-text-secondary text-white',
  };

  const tierColors = {
    FREE: 'bg-gray-500 text-white',
    STARTER: 'bg-blue-500 text-white',
    PROFESSIONAL: 'bg-purple-500 text-white',
    ENTERPRISE: 'bg-yellow-500 text-white',
  };

  return (
    <div className="bg-surface border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-xl font-semibold text-text">{tenant.name}</h3>
          <p className="text-sm text-text-secondary mt-1">
            {tenant.subdomain}.nexusgames.com
          </p>
        </div>
        <div className="flex gap-2">
          <Badge className={statusColors[tenant.status]}>
            {tenant.status}
          </Badge>
          <Badge className={tierColors[tenant.tier]}>
            {tenant.tier}
          </Badge>
        </div>
      </div>

      <div className="space-y-2 mb-4">
        <div className="flex justify-between text-sm">
          <span className="text-text-secondary">Owner:</span>
          <span className="text-text">{tenant.ownerName}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-text-secondary">Email:</span>
          <span className="text-text">{tenant.ownerEmail}</span>
        </div>
        {tenant.country && (
          <div className="flex justify-between text-sm">
            <span className="text-text-secondary">Country:</span>
            <span className="text-text">{tenant.country}</span>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <Link href={`/dashboard/tenants/${tenant.id}`} className="flex-1">
          <Button variant="outline" className="w-full">
            <Settings className="w-4 h-4 mr-2" />
            Manage
          </Button>
        </Link>
        <a
          href={`https://${tenant.subdomain}.nexusgames.com`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Button variant="ghost">
            <ExternalLink className="w-4 h-4" />
          </Button>
        </a>
      </div>
    </div>
  );
}
