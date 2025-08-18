// import { Controller, Get, Post, Query } from '@nestjs/common';
// import { InvoicesService } from './invoices.service';

// @Controller('invoices')
// export class InvoicesController {
//   constructor(private readonly invoices: InvoicesService) {}

//   @Post('sync')
//   async sync(@Query('company_id') companyId: string) {
//     return this.invoices.sync(companyId);
//   }

//   @Get('all')
//   async all() {
//     return this.invoices.listAll();
//   }

//   @Get('supplier-summary')
//   async supplierSummary() {
//     return this.invoices.supplierSummary();
//   }
// }
import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { InvoicesService } from './invoices.service';

@ApiTags('Invoices')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post('sync')
  @ApiOperation({ summary: 'Sync invoices from external system' })
  @ApiQuery({ name: 'company_id', required: true, description: 'Company ID for syncing invoices' })
  @ApiResponse({ status: 201, description: 'Invoices successfully synced.' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  async sync(@Query('company_id') companyId: string) {
    return this.invoices.sync(companyId);
  }

  @Get('all')
  @ApiOperation({ summary: 'Get all invoices' })
  @ApiResponse({ status: 200, description: 'List of all invoices.' })
  async all() {
    return this.invoices.listAll();
  }

  @Get('supplier-summary')
  @ApiOperation({ summary: 'Get supplier invoices summary' })
  @ApiResponse({ status: 200, description: 'Summary of invoices grouped by supplier.' })
  async supplierSummary() {
    return this.invoices.supplierSummary();
  }
}
