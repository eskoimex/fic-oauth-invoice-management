import { Controller, Get, Post, Query } from '@nestjs/common';
import { InvoicesService } from './invoices.service';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post('sync')
  async sync(@Query('company_id') companyId: string) {
    return this.invoices.sync(companyId);
  }

  @Get('all')
  async all() {
    return this.invoices.listAll();
  }

  @Get('supplier-summary')
  async supplierSummary() {
    return this.invoices.supplierSummary();
  }
}
