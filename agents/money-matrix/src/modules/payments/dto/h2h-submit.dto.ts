import { IsString, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class H2HSubmitRequestDto {
  @ApiProperty({
    description: 'Internal transaction ID from deposit initiation',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsUUID()
  @IsNotEmpty()
  transactionId: string;

  @ApiProperty({
    description: 'Customer transaction ID from their banking app (TRX ID)',
    example: 'TENP0878787',
  })
  @IsString()
  @IsNotEmpty()
  customerTransactionId: string;

  @ApiPropertyOptional({
    description: 'Customer phone number (optional)',
    example: '01712345678',
  })
  @IsString()
  @IsOptional()
  customerNumber?: string;
}

export class H2HSubmitResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Approved' })
  status: string;

  @ApiProperty({ example: 'Payment verified successfully' })
  message: string;

  @ApiPropertyOptional()
  data?: {
    requestedAmount: number;
    merchantPaymentId: string;
    serviceType: string;
    agentNumber: string;
    transactionId: string;
  };
}
