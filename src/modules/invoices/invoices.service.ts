import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import dayjs from "dayjs";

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
    const token = await this.auth.getValidAccessToken(companyId);
    console.log("Using token:", token);
    //const url = `${this.base}/c/${companyId}/issued_documents/invoices`;
    const url = `https://api-v2.fattureincloud.it/c/${companyId}/issued_documents?type=invoice`

    const { data } = await firstValueFrom(
      this.http.get(url, {
        headers: { Authorization: `Bearer ${token}` },
        params: {},
      }),
    );
    return data.data ?? data?.items ?? [];
  }

  async fetchSupplierInvoices(companyId: string): Promise<any[]> {
  if (!companyId) throw new BadRequestException("company_id is required");

  try {
    const token = await this.auth.getValidAccessToken(companyId);

    const url = `https://api-v2.fattureincloud.it/c/${companyId}/received_documents`;

    const { data } = await firstValueFrom(
      this.http.get(url, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          type: "invoice", // only supplier invoices
          page: 1,
          per_page: 100,
        },
      }),
    );

    return data.data ?? data.items ?? [];
  } catch (err: any) {
    console.error("❌ Failed to fetch supplier invoices:", {
      message: err.message,
      response: err.response?.data,
      status: err.response?.status,
    });
    throw new Error("Could not fetch supplier invoices: " + err.message);
  }
}

async syncSupplierInvoices(companyId: string) {
  try {
    const invoices = await this.fetchSupplierInvoices(companyId);

    let syncedCount = 0;

    for (const inv of invoices) {
      try {
        // --- Supplier handling ---
        const supplierName =
          inv.supplier?.business_name || inv.supplier?.name || "Unknown Supplier";

        const supplier = await this.prisma.supplier.upsert({
          where: { name: supplierName },
          update: {},
          create: { name: supplierName },
        });

        // --- Invoice handling ---
        const ficId: string =
          inv.id?.toString?.() ||
          `local-supplier-${inv.number || "NA"}-${inv.date || Date.now()}`;

        const rawDate = inv.date || inv.created_at;
        const safeDate =
          rawDate && !isNaN(Date.parse(rawDate))
            ? new Date(rawDate)
            : new Date();

        const invoice = await this.prisma.invoice.upsert({
          where: { ficId },
          update: {
            supplierId: supplier.id,
            date: safeDate,
            total: inv.amount_gross ?? inv.total ?? 0,
          },
          create: {
            ficId,
            supplierId: supplier.id,
            date: safeDate,
            total: inv.amount_gross ?? inv.total ?? 0,
          },
        });

        // --- Invoice items handling ---
        await this.prisma.invoiceItem.deleteMany({
          where: { invoiceId: invoice.id },
        });

        const items = Array.isArray(inv.items) ? inv.items : [];
        if (items.length) {
          const mappedItems = items.map((it: FICInvoiceItem) => {
            const n = this.normalizeItem(it);
            return {
              invoiceId: invoice.id,
              name: n.name || "Unnamed Item",
              quantity: n.quantity ?? 0,
              price: n.price ?? 0,
              vatRate: n.vatRate ?? 0,
            };
          });

          await this.prisma.invoiceItem.createMany({ data: mappedItems });
        }

        syncedCount++;
      } catch (err) {
        console.error("❌ Error syncing supplier invoice:", {
          invoiceId: inv?.id,
          invoiceNumber: inv?.number,
          error: err.message,
        });
        throw err;
      }
    }

    return { synced: syncedCount, total: invoices.length, invoicesFetched: invoices };
  } catch (err) {
    console.error("❌ Supplier sync failed:");
    throw new Error("Supplier invoice sync failed: " + err.message);
  }
}



  async syncbk(companyId: string) {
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

  async sync(companyId: string) {
  try {
    const invoices = await this.fetchInvoices(companyId);

    let syncedCount = 0;

    for (const inv of invoices) {
      try {
        // --- Supplier handling ---
        const supplierName =
          inv.client?.business_name || inv.client?.name || "Unknown";

        const supplier = await this.prisma.supplier.upsert({
          where: { name: supplierName },
          update: {},
          create: { name: supplierName },
        });

        // --- Invoice handling ---
        const ficId: string =
          inv.id?.toString?.() ||
          `local-${inv.number || "NA"}-${inv.date || Date.now()}`;

        const rawDate = inv.date || inv.created_at;
        const safeDate =
          rawDate && !isNaN(Date.parse(rawDate))
            ? new Date(rawDate)
            : new Date();

        const invoice = await this.prisma.invoice.upsert({
          where: { ficId },
          update: {
            supplierId: supplier.id,
            date: safeDate,
            total: inv.amount_gross ?? inv.total ?? 0,
          },
          create: {
            ficId,
            supplierId: supplier.id,
            date: safeDate,
            total: inv.amount_gross ?? inv.total ?? 0,
          },
        });

        // --- Invoice items handling ---
        await this.prisma.invoiceItem.deleteMany({
          where: { invoiceId: invoice.id },
        });

        const items = Array.isArray(inv.items) ? inv.items : [];
        if (items.length) {
          const mappedItems = items.map((it: FICInvoiceItem) => {
            const n = this.normalizeItem(it);
            return {
              invoiceId: invoice.id,
              name: n.name || "Unnamed Item",
              quantity: n.quantity ?? 0,
              price: n.price ?? 0,
              vatRate: n.vatRate ?? 0,
            };
          });

          await this.prisma.invoiceItem.createMany({ data: mappedItems });
        }

        syncedCount++;
      } catch (err) {
        console.error("❌ Error syncing invoice:", {
          invoiceId: inv?.id,
          invoiceNumber: inv?.number,
          error: err.message,
        });
        // Optionally continue without throwing
        // continue;
        throw err;
      }
    }

    return { synced: syncedCount, total: invoices.length, invoicesFetched: invoices };
  } catch (err) {
    console.error("❌ Sync failed:");
    throw new Error("Invoice sync failed: " + err.message);
  }
}



async fetchMonthlyInvoices(companyId: string): Promise<any[]> {
  if (!companyId) throw new BadRequestException("company_id is required");

  try {
    // ✅ Get valid access token (refreshes if expired)
    const token = await this.auth.getValidAccessToken(companyId);

    // ✅ Calculate start and end of this month
    const startOfMonth = dayjs().startOf("month").format("YYYY-MM-DD");
    const endOfMonth = dayjs().endOf("month").format("YYYY-MM-DD");

    const url = `${this.base}/c/${companyId}/issued_documents`;

    const { data } = await firstValueFrom(
      this.http.get(url, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          type: "invoice",       // only invoices
          date_from: startOfMonth,
          date_to: endOfMonth,
          page: 1,
          per_page: 100,         // adjust if needed
        },
      }),
    );

    // ✅ Normalize response
    return data.data ?? data.items ?? [];
  } catch (err: any) {
    console.error("❌ Failed to fetch invoices:", {
      message: err.message,
      response: err.response?.data,
      status: err.response?.status,
    });
    throw new Error("Could not fetch invoices: " + err.message);
  }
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


  


  /////////////////////////////////////////////////


  // ===== Cost Reports =====

  
  async weeklyCostReport() {
    // Group invoice totals by ISO week number (YYYY-WW)
    const invoices = await this.prisma.invoice.findMany({ select: { date: true, total: true } });

    function isoWeekKey(d: Date): string {
      const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      // Thursday in current week decides the year.
      date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay()||7));
      // First week of year starts with the first Thursday of that year
      const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
      const weekNo = Math.ceil((((date.getTime() - yearStart.getTime())/86400000) + 1)/7);
      const year = date.getUTCFullYear();
      const ww = String(weekNo).padStart(2,'0');
      return `${year}-${ww}`;
    }

    const byWeek = new Map<string, number>();
    for (const inv of invoices) {
      const key = isoWeekKey(new Date(inv.date));
      byWeek.set(key, (byWeek.get(key) || 0) + (inv.total || 0));
    }

    return Array.from(byWeek.entries())
      .sort((a,b)=> a[0].localeCompare(b[0]))
      .map(([week,total])=>({ week, totalCost: Number(total.toFixed(2)) }));
  }


  async monthlyCostReport() {
    const invoices = await this.prisma.invoice.findMany({ select: { date: true, total: true } });
    const byMonth = new Map<string, number>();
    for (const inv of invoices) {
      const key = dayjs(inv.date).format('YYYY-MM');
      byMonth.set(key, (byMonth.get(key) || 0) + (inv.total || 0));
    }
    return Array.from(byMonth.entries())
      .sort((a,b)=> a[0].localeCompare(b[0]))
      .map(([month,total])=>({ month, totalCost: Number(total.toFixed(2)) }));
  }

  async dateRangeCostReport(start?: string, end?: string) {
    const startDate = start ? new Date(start) : new Date(0);
    const endDate = end ? new Date(end) : new Date();
    const invoices = await this.prisma.invoice.findMany({
      where: { date: { gte: startDate, lte: endDate } },
      select: { date: true, total: true }
    });
    const byDay = new Map<string, number>();
    for (const inv of invoices) {
      const key = dayjs(inv.date).format('YYYY-MM-DD');
      byDay.set(key, (byDay.get(key) || 0) + (inv.total || 0));
    }
    return Array.from(byDay.entries())
      .sort((a,b)=> a[0].localeCompare(b[0]))
      .map(([date,total])=>({ date, totalCost: Number(total.toFixed(2)) }));
  }

  async supplierCostReport() {
    const suppliers = await this.prisma.supplier.findMany({ include: { invoices: true } });
    return suppliers.map(s => ({
      supplier: s.name,
      totalCost: Number(s.invoices.reduce((sum, inv) => sum + (inv.total || 0), 0).toFixed(2)),
      invoices: s.invoices.length
    })).sort((a,b)=> b.totalCost - a.totalCost);
  }

  

  categorize(text: string) {
    if (!text) return 'uncategorized';
    const t = text.toLowerCase();
    if (t.includes('paper')) return 'office supplies';
    if (t.includes('toner')) return 'printer supplies';
    if (t.includes('consulting')) return 'services';
    return 'general';
  }

  async categoryCostReport() {
    // Basic keyword-based categorization for items
    const categories: Record<string, string[]> = {
      Bakery: ['bread','bun','biscuit','cake','croissant','pastry','bagel'],
      Dairy: ['milk','cheese','butter','yogurt','cream'],
      Beverages: ['water','juice','soda','cola','tea','coffee','beverage','drink'],
      Fruit: ['apple','banana','orange','mango','grape','pineapple','pear','peach','berry'],
      Vegetables: ['tomato','onion','pepper','carrot','potato','cabbage','lettuce','spinach','cucumber'],
      Meat: ['beef','chicken','pork','mutton','lamb','turkey'],
      Seafood: ['fish','shrimp','prawn','crab','salmon','tuna'],
      Grains: ['rice','wheat','oat','corn','maize','flour','pasta','noodle'],
      Snacks: ['chips','cracker','cookie','chocolate','candy'],
      Household: ['soap','detergent','cleaner','tissue','paper','foil'],
    };

    const all = await this.prisma.invoice.findMany({ include: { items: true } });

    type CatMap = Record<string, { totalCost: number, items: { name: string, quantity: number, unitPrice: number, cost: number }[] }>;
    const result: CatMap = {};

    function detectCategory(name: string): string {
      const n = (name || '').toLowerCase();
      for (const [cat, keys] of Object.entries(categories)) {
        if (keys.some(k => n.includes(k))) return cat;
      }
      return 'Other';
    }

    for (const inv of all) {
      for (const it of inv.items) {
        const qty = Number(it.quantity ?? 1);
        const unit = Number(it.price ?? 0);
        const cost = qty * unit;
        const cat = detectCategory(it.name);
        if (!result[cat]) result[cat] = { totalCost: 0, items: [] };
        result[cat].totalCost += cost;
        result[cat].items.push({ name: it.name, quantity: qty, unitPrice: unit, cost: Number(cost.toFixed(2)) });
      }
    }

    // finalize
    return Object.entries(result)
      .map(([category, data]) => ({
        category,
        totalCost: Number(data.totalCost.toFixed(2)),
        items: data.items.sort((a,b)=> b.cost - a.cost)
      }))
      .sort((a,b)=> b.totalCost - a.totalCost);
  }



  
}
