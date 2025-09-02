import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { InvoicesService } from './invoices.service';

@ApiTags('Invoices')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  // @Post('sync')
  // @ApiOperation({ summary: 'Sync invoices from external system' })
  // @ApiQuery({ name: 'company_id', required: true, description: 'Company ID for syncing invoices' })
  // @ApiResponse({ status: 201, description: 'Invoices successfully synced.' })
  // @ApiResponse({ status: 400, description: 'Bad Request' })
  // async sync(@Query('company_id') companyId: string) {
  //   return this.invoices.sync(companyId);
  // }

  //  @Get('supplier-invoices')
  // @ApiOperation({ summary: 'Sync invoices from supplier ' })
  // @ApiQuery({ name: 'company_id', required: true, description: 'Company ID for syncing invoices' })
  // @ApiResponse({ status: 201, description: 'Invoices successfully synced.' })
  // @ApiResponse({ status: 400, description: 'Bad Request' })
  // async fetchSupplierInvoices(@Query('company_id') companyId: string) {
  //   return this.invoices.fetchSupplierInvoices(companyId);
  // }


  // @Post('monthly-sync')
  // @ApiOperation({ summary: 'Sync invoices from external system' })
  // @ApiQuery({ name: 'company_id', required: true, description: 'Company ID for syncing invoices' })
  // @ApiResponse({ status: 201, description: 'Invoices successfully synced.' })
  // @ApiResponse({ status: 400, description: 'Bad Request' })
  // async fetchMonthlyInvoices(@Query('company_id') companyId: string) {
  //   return this.invoices.fetchMonthlyInvoices(companyId);
  // }

  // @Get('all')
  // @ApiOperation({ summary: 'Get all invoices' })
  // @ApiResponse({ status: 200, description: 'List of all invoices.' })
  // async all() {
  //   return this.invoices.listAll();
  // }

  // @Get('supplier-summary')
  // @ApiOperation({ summary: 'Get supplier invoices summary' })
  // @ApiResponse({ status: 200, description: 'Summary of invoices grouped by supplier.' })
  // async supplierSummary() {
  //   return this.invoices.supplierSummary();
  // }



  // ===== Cost Reports =====

  @Get('reports/weekly')
  @ApiOperation({ summary: 'Weekly Cost Report (totals by ISO week)' })
  async weeklyCosts() {
    return this.invoices.weeklyCostReport();
  }

  @Get('reports/monthly')
  @ApiOperation({ summary: 'Monthly Cost Report (totals by month)' })
  async monthlyCosts() {
    return this.invoices.monthlyCostReport();
  }

  @Get('reports/by-date')
  @ApiOperation({ summary: 'Cost Report by selected dates (daily totals)' })
  @ApiQuery({ name: 'start', required: false })
  @ApiQuery({ name: 'end', required: false })
  async byDate(@Query('start') start?: string, @Query('end') end?: string) {
    return this.invoices.dateRangeCostReport(start, end);
  }

  @Get('reports/suppliers')
  @ApiOperation({ summary: 'Supplier Cost Report (totals by supplier)' })
  async supplierCosts() {
    return this.invoices.supplierCostReport();
  }

  @Get('reports/categories')
  @ApiOperation({ summary: 'Category Cost Report with item details' })
  async categoryCosts() {
    return this.invoices.categoryCostReport();
  }

  
}
