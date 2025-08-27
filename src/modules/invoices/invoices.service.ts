import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';

interface FICInvoiceItem {
  product?: string;
  description?: string;
  qty?: number;
  quantity?: number;
  vat?: { percentage?: number };
  price_net?: number;
  unit_price?: number;
}

@Injectable()
export class InvoicesService {
  private base: string;
  constructor(
    private readonly cfg: ConfigService,
    private readonly http: HttpService,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {
    this.base = this.cfg.get<string>('FIC_API_BASE') || 'https://api-v2.fattureincloud.it';
  }

  private normalizeItem(item: FICInvoiceItem) {
    return {
      name: item.product || item.description || 'Item',
      quantity: (item.quantity ?? item.qty ?? 1) as number,
      price: (item.price_net ?? item.unit_price ?? 0) as number,
      vatRate: item.vat?.percentage ?? null,
    };
  }

  async fetchInvoices(companyId: string): Promise<any[]> {
    if (!companyId) throw new BadRequestException('company_id is required');
    const token = ''//await this.auth.getValidAccessToken(companyId);
    const url = `${this.base}/c/${companyId}/issued_documents/invoices`;
    const { data } = await firstValueFrom(
      this.http.get(url, {
        headers: { Authorization: `Bearer ${token}` },
        params: {},
      }),
    );
    return data.data ?? data?.items ?? [];
  }

  async sync(companyId: string) {
    const invoices = await this.fetchInvoices(companyId);

    for (const inv of invoices) {
      const supplierName = inv.client?.business_name || inv.client?.name || 'Unknown';
      const supplier = await this.prisma.supplier.upsert({
        where: { name: supplierName },
        update: {},
        create: { name: supplierName },
      });

      const ficId: string | undefined = inv.id?.toString?.();
      const invoice = await this.prisma.invoice.upsert({
        where: { ficId: ficId || `local-${inv.number || ''}-${inv.date || ''}` },
        update: {
          supplierId: supplier.id,
          date: new Date(inv.date || inv.created_at || Date.now()),
          total: inv.amount_gross ?? inv.total ?? 0,
        },
        create: {
          ficId: ficId,
          supplierId: supplier.id,
          date: new Date(inv.date || inv.created_at || Date.now()),
          total: inv.amount_gross ?? inv.total ?? 0,
        },
      });

      // Reset items (simple approach)
      await this.prisma.invoiceItem.deleteMany({ where: { invoiceId: invoice.id } });
      const items = Array.isArray(inv.items) ? inv.items : [];
      if (items.length) {
        await this.prisma.invoiceItem.createMany({
          data: items.map((it: FICInvoiceItem) => {
            const n = this.normalizeItem(it);
            return {
              invoiceId: invoice.id,
              name: n.name,
              quantity: n.quantity,
              price: n.price,
              vatRate: n.vatRate as any,
            };
          }),
        });
      }
    }

    return { synced: invoices.length };
  }

  async listAll() {
    return this.prisma.invoice.findMany({ include: { items: true, supplier: true } });
  }

  async supplierSummary() {
    const suppliers = await this.prisma.supplier.findMany({ include: { invoices: true } });
    return suppliers.map(s => ({
      supplier: s.name,
      totalSpent: s.invoices.reduce((sum, inv) => sum + inv.total, 0),
      invoices: s.invoices.length,
    }));
  }
}
