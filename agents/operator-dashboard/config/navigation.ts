import { NavItem } from '@/types';

export const navigationItems: NavItem[] = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    icon: 'LayoutDashboard',
  },
  {
    title: 'White Label',
    href: '/white-label',
    icon: 'Palette',
    children: [
      {
        title: 'Branding',
        href: '/white-label/branding',
      },
      {
        title: 'Site Builder',
        href: '/white-label/site-builder',
      },
    ],
  },
  {
    title: 'Campaigns',
    href: '/campaigns',
    icon: 'Megaphone',
    children: [
      {
        title: 'Promotions',
        href: '/campaigns/promotions',
      },
      {
        title: 'Marketing Automation',
        href: '/campaigns/marketing',
      },
    ],
  },
  {
    title: 'Content',
    href: '/content',
    icon: 'FileText',
    children: [
      {
        title: 'Games',
        href: '/content/games',
      },
      {
        title: 'CMS',
        href: '/content/cms',
      },
    ],
  },
  {
    title: 'Analytics',
    href: '/analytics',
    icon: 'BarChart3',
    children: [
      {
        title: 'Player Insights',
        href: '/analytics/players',
      },
      {
        title: 'Risk Management',
        href: '/analytics/risk',
      },
    ],
  },
  {
    title: 'Financial',
    href: '/financial',
    icon: 'DollarSign',
    children: [
      {
        title: 'Revenue',
        href: '/financial/revenue',
      },
      {
        title: 'Settlements',
        href: '/financial/settlements',
      },
    ],
  },
  {
    title: 'API Management',
    href: '/api-management',
    icon: 'Code',
  },
  {
    title: 'Support',
    href: '/support',
    icon: 'HeadphonesIcon',
    children: [
      {
        title: 'Tickets',
        href: '/support/tickets',
      },
      {
        title: 'Knowledge Base',
        href: '/support/knowledge-base',
      },
    ],
  },
];
