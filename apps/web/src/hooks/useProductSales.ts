import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export interface ProductSalesQueryParams {
  period: 'month' | 'year';
  year: number;
  month?: number;
  brand?: string;
  search?: string;
  includeDraft?: boolean;
}

export interface ProductSalesRow {
  key: string;
  productId: string | null;
  code: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  totalQuantity: number;
  totalRevenue: number;
  orderCount: number;
}

export interface ProductSalesReportResponse {
  period: 'month' | 'year';
  year: number;
  month: number | null;
  availableYears: number[];
  availableBrands: string[];
  summary: {
    totalQuantity: number;
    totalRevenue: number;
    uniqueProducts: number;
    totalOrders: number;
  };
  rows: ProductSalesRow[];
}

export const productSalesKeys = {
  all: ['product-sales'] as const,
  report: (params: ProductSalesQueryParams) => ['product-sales', params] as const,
};

export function useProductSales(params: ProductSalesQueryParams) {
  return useQuery<ProductSalesReportResponse>({
    queryKey: productSalesKeys.report(params),
    queryFn: () => {
      const sp = new URLSearchParams();
      sp.set('period', params.period);
      sp.set('year', String(params.year));
      if (params.period === 'month' && params.month) {
        sp.set('month', String(params.month));
      }
      if (params.brand && params.brand !== 'ALL') {
        sp.set('brand', params.brand);
      }
      if (params.search?.trim()) {
        sp.set('search', params.search.trim());
      }
      if (params.includeDraft) {
        sp.set('includeDraft', 'true');
      }
      return apiClient<ProductSalesReportResponse>(`/reports/product-sales?${sp.toString()}`);
    },
  });
}
