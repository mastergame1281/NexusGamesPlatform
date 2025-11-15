'use client';

import { useQuery } from '@tanstack/react-query';
import { tenantApi } from '@/lib/api';
import { TenantCard } from '@/components/tenant/TenantCard';
import { Button } from '@/components/ui/Button';
import { Plus } from 'lucide-react';
import Link from 'next/link';

export default function Dashboard() {
  const { data: tenants, isLoading } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => tenantApi.getAll().then((res) => res.data),
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-surface border-b border-border">
        <div className="container py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-text">White Label Engine</h1>
              <p className="text-text-secondary mt-1">
                Manage your multi-tenant white label platform
              </p>
            </div>
            <Link href="/dashboard/tenants/new">
              <Button>
                <Plus className="w-4 h-4 mr-2" />
                Create Tenant
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="container py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-text mb-4">Tenants</h2>
          {isLoading ? (
            <div className="text-text-secondary">Loading...</div>
          ) : tenants && tenants.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {tenants.map((tenant: any) => (
                <TenantCard key={tenant.id} tenant={tenant} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-surface rounded-lg border border-border">
              <p className="text-text-secondary mb-4">No tenants yet</p>
              <Link href="/dashboard/tenants/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Your First Tenant
                </Button>
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
