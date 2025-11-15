import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantTheme } from './entities/tenant-theme.entity';
import { CreateThemeDto } from './dto/create-theme.dto';

@Injectable()
export class ThemeService {
  constructor(
    @InjectRepository(TenantTheme)
    private themeRepository: Repository<TenantTheme>,
  ) {}

  async findByTenantId(tenantId: string): Promise<TenantTheme> {
    const theme = await this.themeRepository.findOne({ where: { tenantId } });

    if (!theme) {
      throw new NotFoundException('Theme not found for tenant');
    }

    return theme;
  }

  async update(tenantId: string, updateThemeDto: Partial<CreateThemeDto>): Promise<TenantTheme> {
    const theme = await this.findByTenantId(tenantId);

    Object.assign(theme, updateThemeDto);

    return this.themeRepository.save(theme);
  }

  async generateCssVariables(tenantId: string): Promise<string> {
    const theme = await this.findByTenantId(tenantId);

    const cssVars = `
:root {
  /* Colors */
  --color-primary: ${theme.colors.primary};
  --color-primary-hover: ${theme.colors.primaryHover};
  --color-secondary: ${theme.colors.secondary};
  --color-accent: ${theme.colors.accent};
  --color-background: ${theme.colors.background};
  --color-surface: ${theme.colors.surface};
  --color-text: ${theme.colors.text};
  --color-text-secondary: ${theme.colors.textSecondary};
  --color-border: ${theme.colors.border};
  --color-success: ${theme.colors.success};
  --color-warning: ${theme.colors.warning};
  --color-error: ${theme.colors.error};
  --color-info: ${theme.colors.info};

  /* Typography */
  --font-family: ${theme.typography.fontFamily};
  --font-family-heading: ${theme.typography.fontFamilyHeading};
  --font-size-base: ${theme.typography.fontSize.base};
  --font-size-sm: ${theme.typography.fontSize.sm};
  --font-size-lg: ${theme.typography.fontSize.lg};
  --font-size-xl: ${theme.typography.fontSize.xl};
  --font-weight-normal: ${theme.typography.fontWeight.normal};
  --font-weight-medium: ${theme.typography.fontWeight.medium};
  --font-weight-bold: ${theme.typography.fontWeight.bold};

  /* Layout */
  --border-radius: ${theme.layout.borderRadius};
  --spacing: ${theme.layout.spacing};
  --container-max-width: ${theme.layout.containerMaxWidth};
  --header-height: ${theme.layout.headerHeight};
  --sidebar-width: ${theme.layout.sidebarWidth};
}

${theme.customCss || ''}
`.trim();

    return cssVars;
  }

  async generateTailwindConfig(tenantId: string): Promise<any> {
    const theme = await this.findByTenantId(tenantId);

    return {
      theme: {
        extend: {
          colors: {
            primary: {
              DEFAULT: theme.colors.primary,
              hover: theme.colors.primaryHover,
            },
            secondary: theme.colors.secondary,
            accent: theme.colors.accent,
            background: theme.colors.background,
            surface: theme.colors.surface,
            text: {
              DEFAULT: theme.colors.text,
              secondary: theme.colors.textSecondary,
            },
            border: theme.colors.border,
            success: theme.colors.success,
            warning: theme.colors.warning,
            error: theme.colors.error,
            info: theme.colors.info,
          },
          fontFamily: {
            sans: theme.typography.fontFamily.split(',').map(f => f.trim()),
            heading: theme.typography.fontFamilyHeading.split(',').map(f => f.trim()),
          },
          fontSize: {
            base: theme.typography.fontSize.base,
            sm: theme.typography.fontSize.sm,
            lg: theme.typography.fontSize.lg,
            xl: theme.typography.fontSize.xl,
          },
          fontWeight: {
            normal: theme.typography.fontWeight.normal,
            medium: theme.typography.fontWeight.medium,
            bold: theme.typography.fontWeight.bold,
          },
          borderRadius: {
            DEFAULT: theme.layout.borderRadius,
          },
          spacing: {
            DEFAULT: theme.layout.spacing,
          },
          maxWidth: {
            container: theme.layout.containerMaxWidth,
          },
        },
      },
    };
  }
}
