import { IsString, IsOptional, IsObject, ValidateNested, IsUrl } from 'class-validator';
import { Type } from 'class-transformer';

class ColorSchemeDto {
  @IsString()
  primary: string;

  @IsString()
  primaryHover: string;

  @IsString()
  secondary: string;

  @IsString()
  accent: string;

  @IsString()
  background: string;

  @IsString()
  surface: string;

  @IsString()
  text: string;

  @IsString()
  textSecondary: string;

  @IsString()
  border: string;

  @IsString()
  success: string;

  @IsString()
  warning: string;

  @IsString()
  error: string;

  @IsString()
  info: string;
}

class TypographyDto {
  @IsString()
  fontFamily: string;

  @IsString()
  fontFamilyHeading: string;

  @IsObject()
  fontSize: {
    base: string;
    sm: string;
    lg: string;
    xl: string;
  };

  @IsObject()
  fontWeight: {
    normal: number;
    medium: number;
    bold: number;
  };
}

class LayoutDto {
  @IsString()
  borderRadius: string;

  @IsString()
  spacing: string;

  @IsString()
  containerMaxWidth: string;

  @IsString()
  headerHeight: string;

  @IsString()
  sidebarWidth: string;
}

export class CreateThemeDto {
  @IsString()
  brandName: string;

  @IsString()
  @IsOptional()
  tagline?: string;

  @IsString()
  @IsOptional()
  logoUrl?: string;

  @IsString()
  @IsOptional()
  logoDarkUrl?: string;

  @IsString()
  @IsOptional()
  faviconUrl?: string;

  @IsString()
  @IsOptional()
  bannerUrl?: string;

  @ValidateNested()
  @Type(() => ColorSchemeDto)
  colors: ColorSchemeDto;

  @ValidateNested()
  @Type(() => TypographyDto)
  typography: TypographyDto;

  @ValidateNested()
  @Type(() => LayoutDto)
  layout: LayoutDto;

  @IsString()
  @IsOptional()
  customCss?: string;

  @IsObject()
  @IsOptional()
  emailTemplate?: any;

  @IsObject()
  @IsOptional()
  smsTemplate?: any;

  @IsObject()
  @IsOptional()
  seo?: any;
}
