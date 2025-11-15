import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantAsset, AssetType } from './entities/tenant-asset.entity';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AssetService {
  private readonly uploadPath = path.join(process.cwd(), 'uploads', 'tenants');
  private readonly publicUrl = process.env.PUBLIC_URL || 'http://localhost:3000';

  constructor(
    @InjectRepository(TenantAsset)
    private assetRepository: Repository<TenantAsset>,
  ) {
    this.ensureUploadDirectory();
  }

  async upload(
    tenantId: string,
    file: Express.Multer.File,
    type: AssetType,
    key?: string,
  ): Promise<TenantAsset> {
    // Validate file size (10MB max)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new BadRequestException('File size exceeds 10MB limit');
    }

    // Validate file type
    this.validateFileType(file.mimetype, type);

    const fileId = uuidv4();
    const ext = path.extname(file.originalname);
    const filename = `${fileId}${ext}`;
    const tenantPath = path.join(this.uploadPath, tenantId);
    const filePath = path.join(tenantPath, filename);

    // Ensure tenant directory exists
    await fs.mkdir(tenantPath, { recursive: true });

    // Save file
    await fs.writeFile(filePath, file.buffer);

    let width: number | undefined;
    let height: number | undefined;
    let metadata: any = {};

    // Process images
    if (file.mimetype.startsWith('image/')) {
      const imageInfo = await sharp(file.buffer).metadata();
      width = imageInfo.width;
      height = imageInfo.height;

      // Generate variations for images
      metadata.variations = await this.generateImageVariations(
        file.buffer,
        tenantPath,
        fileId,
        ext,
      );

      // Optimize original
      const optimizedBuffer = await sharp(file.buffer)
        .jpeg({ quality: 85, progressive: true })
        .png({ compressionLevel: 9 })
        .webp({ quality: 85 })
        .toBuffer();

      await fs.writeFile(filePath, optimizedBuffer);
      metadata.optimized = true;
    }

    const asset = this.assetRepository.create({
      tenantId,
      key: key || fileId,
      type,
      filename,
      originalFilename: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      path: filePath,
      url: `${this.publicUrl}/uploads/tenants/${tenantId}/${filename}`,
      width,
      height,
      metadata,
      isPublic: true,
    });

    return this.assetRepository.save(asset);
  }

  async findByTenantId(tenantId: string, type?: AssetType): Promise<TenantAsset[]> {
    const where: any = { tenantId, deletedAt: null };

    if (type) {
      where.type = type;
    }

    return this.assetRepository.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<TenantAsset> {
    const asset = await this.assetRepository.findOne({
      where: { id, deletedAt: null },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    return asset;
  }

  async findByKey(tenantId: string, key: string): Promise<TenantAsset> {
    const asset = await this.assetRepository.findOne({
      where: { tenantId, key, deletedAt: null },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    return asset;
  }

  async delete(id: string): Promise<void> {
    const asset = await this.findOne(id);

    // Soft delete
    asset.deletedAt = new Date();

    await this.assetRepository.save(asset);

    // Optionally delete file from filesystem
    try {
      await fs.unlink(asset.path);

      // Delete variations if exist
      if (asset.metadata?.variations) {
        const variations = Object.values(asset.metadata.variations);
        for (const variation of variations) {
          const variationPath = path.join(
            path.dirname(asset.path),
            path.basename(variation as string),
          );
          await fs.unlink(variationPath).catch(() => {});
        }
      }
    } catch (error) {
      // File may not exist, ignore error
    }
  }

  private async ensureUploadDirectory() {
    try {
      await fs.mkdir(this.uploadPath, { recursive: true });
    } catch (error) {
      // Directory may already exist
    }
  }

  private validateFileType(mimeType: string, type: AssetType) {
    const allowedTypes: Record<AssetType, string[]> = {
      [AssetType.LOGO]: ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'],
      [AssetType.FAVICON]: ['image/x-icon', 'image/png', 'image/svg+xml'],
      [AssetType.BANNER]: ['image/png', 'image/jpeg', 'image/webp'],
      [AssetType.BACKGROUND]: ['image/png', 'image/jpeg', 'image/webp'],
      [AssetType.ICON]: ['image/png', 'image/svg+xml', 'image/webp'],
      [AssetType.IMAGE]: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
      [AssetType.DOCUMENT]: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      [AssetType.VIDEO]: ['video/mp4', 'video/webm'],
      [AssetType.FONT]: ['font/woff', 'font/woff2', 'font/ttf', 'font/otf'],
      [AssetType.OTHER]: [], // Allow all for OTHER
    };

    if (type !== AssetType.OTHER && !allowedTypes[type].includes(mimeType)) {
      throw new BadRequestException(`File type ${mimeType} not allowed for ${type}`);
    }
  }

  private async generateImageVariations(
    buffer: Buffer,
    directory: string,
    fileId: string,
    ext: string,
  ): Promise<Record<string, string>> {
    const variations = {
      thumbnail: { width: 150, height: 150 },
      small: { width: 300, height: 300 },
      medium: { width: 600, height: 600 },
      large: { width: 1200, height: 1200 },
    };

    const result: Record<string, string> = {};

    for (const [name, size] of Object.entries(variations)) {
      const filename = `${fileId}_${name}${ext}`;
      const filePath = path.join(directory, filename);

      await sharp(buffer)
        .resize(size.width, size.height, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .png({ compressionLevel: 9 })
        .webp({ quality: 80 })
        .toFile(filePath);

      result[name] = filename;
    }

    return result;
  }
}
