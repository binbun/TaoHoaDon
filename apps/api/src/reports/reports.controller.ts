import { Response, NextFunction } from 'express';
import { prisma } from '../prisma';
import { buildDebtReport } from '@taohoadon/shared';
import { AuthenticatedRequest } from '../middleware/auth';

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// quotationDate / paidAt are stored at UTC midnight of the chosen day
const storedDay = (d: Date) => d.toISOString().slice(0, 10);

export async function getDebtReport(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { fromDate, toDate } = req.query;
    if (!isDay(fromDate) || !isDay(toDate) || fromDate > toDate) {
      return res.status(400).json({
        success: false,
        message: 'Khoảng ngày không hợp lệ',
      });
    }

    const [customers, orders, payments] = await Promise.all([
      prisma.customer.findMany({ select: { id: true, companyName: true, phone: true, openingDebt: true } }),
      prisma.quotation.findMany({
        // Drafts are not real orders yet: keep them out of the debt report / export
        where: { status: { not: 'DRAFT' } },
        select: {
          id: true,
          customerId: true,
          quotationNumber: true,
          quotationDate: true,
          status: true,
          grandTotal: true,
          previousDebt: true,
          createdAt: true,
        },
        orderBy: [{ quotationDate: 'asc' }, { quotationNumber: 'asc' }],
      }),
      prisma.payment.findMany({
        select: {
          customerId: true,
          quotationId: true,
          batchId: true,
          recordedOnQuotationId: true,
          amount: true,
          paidAt: true,
          note: true,
          createdAt: true,
        },
      }),
    ]);

    const { rows, entries, invoices } = buildDebtReport({
      customers,
      orders: orders.map((o) => ({ ...o, quotationDay: storedDay(o.quotationDate) })),
      payments: payments.map((p) => ({ ...p, paidDay: storedDay(p.paidAt) })),
      fromDay: fromDate,
      toDay: toDate,
    });

    return res.json({
      success: true,
      data: {
        fromDate,
        toDate,
        rows,
        entries,
        // Quotations created in the period, one row each
        orders: invoices.map(({ quotationDay, ...invoice }) => ({ ...invoice, quotationDate: quotationDay })),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductSalesReport(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const currentUser = req.user;
    const nowVn = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const currentYear = nowVn.getUTCFullYear();
    const currentMonth = nowVn.getUTCMonth() + 1;

    const period = req.query.period === 'year' ? 'year' : 'month';
    const year = req.query.year ? Number(req.query.year) : currentYear;
    const month = req.query.month ? Number(req.query.month) : currentMonth;
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const includeDraft = req.query.includeDraft === 'true';
    const fetchAll = req.query.all === 'true';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'totalQuantity';
    const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return res.status(400).json({ success: false, message: 'Năm không hợp lệ' });
    }
    if (period === 'month' && (!Number.isInteger(month) || month < 1 || month > 12)) {
      return res.status(400).json({ success: false, message: 'Tháng không hợp lệ' });
    }

    const startDate =
      period === 'year' ? new Date(Date.UTC(year, 0, 1)) : new Date(Date.UTC(year, month - 1, 1));
    const endDate =
      period === 'year' ? new Date(Date.UTC(year + 1, 0, 1)) : new Date(Date.UTC(year, month, 1));

    const quotationWhere: any = {
      quotationDate: {
        gte: startDate,
        lt: endDate,
      },
    };

    if (!includeDraft) {
      quotationWhere.status = { not: 'DRAFT' };
    }

    if (currentUser && currentUser.role === 'USER') {
      quotationWhere.createdBy = currentUser.id;
    }

    const [items, dateRecords] = await Promise.all([
      prisma.quotationItem.findMany({
        where: {
          quotation: quotationWhere,
        },
        select: {
          id: true,
          quotationId: true,
          productId: true,
          productCodeSnapshot: true,
          productNameSnapshot: true,
          unit: true,
          quantity: true,
          total: true,
          product: {
            select: {
              id: true,
              code: true,
              name: true,
              brand: true,
              category: true,
              unit: true,
            },
          },
        },
      }),
      prisma.quotation.findMany({
        where: currentUser?.role === 'USER' ? { createdBy: currentUser.id } : undefined,
        select: { quotationDate: true },
      }),
    ]);

    const yearSet = new Set<number>([currentYear, year]);
    for (const r of dateRecords) {
      yearSet.add(r.quotationDate.getUTCFullYear());
    }
    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    const grouped = new Map<
      string,
      {
        key: string;
        productId: string | null;
        code: string;
        name: string;
        brand: string;
        category: string;
        unit: string;
        totalQuantity: number;
        totalRevenue: number;
        quotationIds: Set<string>;
      }
    >();

    const brandSet = new Set<string>();

    for (const item of items) {
      const code = item.product?.code || item.productCodeSnapshot || '';
      const name = item.product?.name || item.productNameSnapshot;
      const itemBrand = item.product?.brand || 'Khác';
      const category = item.product?.category || 'Khác';
      const unit = item.product?.unit || item.unit || 'Bộ';

      brandSet.add(itemBrand);

      if (brand && brand !== 'ALL' && itemBrand.toUpperCase() !== brand.toUpperCase()) {
        continue;
      }

      if (search) {
        const haystack = `${code} ${name} ${itemBrand} ${category}`.toLowerCase();
        if (!haystack.includes(search)) {
          continue;
        }
      }

      const key = item.productId || `snapshot:${code}:${name}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          key,
          productId: item.productId,
          code: code || '—',
          name,
          brand: itemBrand,
          category,
          unit,
          totalQuantity: 0,
          totalRevenue: 0,
          quotationIds: new Set<string>(),
        };
        grouped.set(key, entry);
      }

      entry.totalQuantity += item.quantity;
      entry.totalRevenue += item.total;
      entry.quotationIds.add(item.quotationId);
    }

    const allOrderIds = new Set<string>();
    let totalQuantity = 0;
    let totalRevenue = 0;

    const allRows = Array.from(grouped.values())
      .map((entry) => {
        totalQuantity += entry.totalQuantity;
        totalRevenue += entry.totalRevenue;
        entry.quotationIds.forEach((id) => allOrderIds.add(id));
        return {
          key: entry.key,
          productId: entry.productId,
          code: entry.code,
          name: entry.name,
          brand: entry.brand,
          category: entry.category,
          unit: entry.unit,
          totalQuantity: entry.totalQuantity,
          totalRevenue: entry.totalRevenue,
          orderCount: entry.quotationIds.size,
        };
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'code') {
          cmp = a.code.localeCompare(b.code, 'vi');
        } else if (sortBy === 'totalRevenue') {
          cmp = a.totalRevenue - b.totalRevenue;
        } else if (sortBy === 'orderCount') {
          cmp = a.orderCount - b.orderCount;
        } else {
          cmp = a.totalQuantity - b.totalQuantity;
        }
        if (cmp !== 0) return sortOrder === 'asc' ? cmp : -cmp;
        return b.totalRevenue - a.totalRevenue;
      });

    const total = allRows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const validPage = Math.min(page, totalPages);
    const rows = fetchAll ? allRows : allRows.slice((validPage - 1) * limit, validPage * limit);

    return res.json({
      success: true,
      data: {
        period,
        year,
        month: period === 'month' ? month : null,
        availableYears,
        availableBrands: Array.from(brandSet).sort(),
        summary: {
          totalQuantity,
          totalRevenue,
          uniqueProducts: total,
          totalOrders: allOrderIds.size,
        },
        pagination: {
          total,
          page: fetchAll ? 1 : validPage,
          limit: fetchAll ? total || limit : limit,
          totalPages: fetchAll ? 1 : totalPages,
        },
        rows,
      },
    });
  } catch (error) {
    next(error);
  }
}
