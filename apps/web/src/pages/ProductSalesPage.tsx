import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  FileText,
  Package,
  Search,
  TrendingUp,
  ArrowUpDown,
} from 'lucide-react';
import { formatCurrency } from '@taohoadon/shared';
import { useProductSales, ProductSalesRow } from '../hooks/useProductSales';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { BrandBadge } from '../components/BrandBadge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

type SortField = 'totalQuantity' | 'totalRevenue' | 'orderCount' | 'code';
type SortDirection = 'asc' | 'desc';

const MONTHS = Array.from({ length: 12 }, (_, idx) => idx + 1);

export const ProductSalesPage: React.FC = () => {
  const now = useMemo(() => new Date(), []);
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [brand, setBrand] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [includeDraft, setIncludeDraft] = useState<boolean>(false);
  const [sortField, setSortField] = useState<SortField>('totalQuantity');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const { data, isLoading } = useProductSales({
    period,
    year,
    month,
    brand,
    search,
    includeDraft,
  });

  const availableYears = useMemo(() => {
    if (data?.availableYears?.length) return data.availableYears;
    return [now.getFullYear(), now.getFullYear() - 1];
  }, [data?.availableYears, now]);

  const availableBrands = useMemo(() => {
    return data?.availableBrands || [];
  }, [data?.availableBrands]);

  const sortedRows: ProductSalesRow[] = useMemo(() => {
    const rows = [...(data?.rows || [])];
    rows.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'code') {
        cmp = a.code.localeCompare(b.code, 'vi');
      } else {
        cmp = a[sortField] - b[sortField];
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return rows;
  }, [data?.rows, sortField, sortDirection]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'code' ? 'asc' : 'desc');
    }
  };

  const handleExportCsv = () => {
    if (!sortedRows.length) return;
    const header = ['STT', 'Mã SP', 'Tên sản phẩm', 'Thương hiệu', 'Danh mục', 'ĐVT', 'Số đơn', 'Số lượng đã bán', 'Doanh số'];
    const csvLines = [
      header.join(','),
      ...sortedRows.map((r, i) =>
        [
          i + 1,
          `"${(r.code || '').replace(/"/g, '""')}"`,
          `"${(r.name || '').replace(/"/g, '""')}"`,
          `"${(r.brand || '').replace(/"/g, '""')}"`,
          `"${(r.category || '').replace(/"/g, '""')}"`,
          `"${(r.unit || '').replace(/"/g, '""')}"`,
          r.orderCount,
          r.totalQuantity,
          Math.round(r.totalRevenue),
        ].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const suffix = period === 'month' ? `T${String(month).padStart(2, '0')}-${year}` : `${year}`;
    link.href = url;
    link.download = `san-pham-da-ban-${suffix}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const periodLabel =
    period === 'month' ? `Tháng ${month}/${year}` : `Năm ${year}`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2 bg-emerald-50 text-[#1B9550] rounded-xl">
              <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            <span>Thống Kê Sản Phẩm Đã Bán</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Theo dõi số lượng và doanh số từng sản phẩm bán ra theo tháng hoặc theo năm ({periodLabel}).
          </p>
        </div>

        <Button
          variant="outline"
          size="md"
          leftIcon={<Download className="w-4 h-4" />}
          onClick={handleExportCsv}
          disabled={!sortedRows.length}
        >
          Xuất CSV
        </Button>
      </div>

      {/* Filters Card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left: Period Mode + Month / Year Pickers */}
          <div className="flex flex-wrap items-center gap-3">
            <Tabs
              value={period}
              onValueChange={(v) => setPeriod(v as 'month' | 'year')}
            >
              <TabsList className="bg-slate-100">
                <TabsTrigger value="month" className="text-xs sm:text-sm">
                  Theo tháng
                </TabsTrigger>
                <TabsTrigger value="year" className="text-xs sm:text-sm">
                  Theo năm
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {period === 'month' && (
              <Select
                value={String(month)}
                onValueChange={(v) => setMonth(Number(v))}
              >
                <SelectTrigger className="w-[130px] bg-white">
                  <SelectValue placeholder="Chọn tháng" />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      Tháng {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select
              value={String(year)}
              onValueChange={(v) => setYear(Number(v))}
            >
              <SelectTrigger className="w-[120px] bg-white">
                <SelectValue placeholder="Chọn năm" />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    Năm {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={brand} onValueChange={setBrand}>
              <SelectTrigger className="w-[155px] bg-white">
                <SelectValue placeholder="Thương hiệu" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả hãng</SelectItem>
                {availableBrands.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Right: Search & Include Draft Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 lg:max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã hoặc tên sản phẩm..."
                className="pl-9"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={includeDraft}
                onChange={(e) => setIncludeDraft(e.target.checked)}
                className="rounded border-slate-300 text-[#1B9550] focus:ring-[#1B9550]"
              />
              <span>Tính cả đơn nháp</span>
            </label>
          </div>
        </div>
      </Card>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        <Card className="border-l-4 border-l-[#1B9550]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Tổng SL Bán Ra
              </p>
              {isLoading ? (
                <Skeleton className="h-7 w-20 mt-2" />
              ) : (
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                  {(data?.summary.totalQuantity || 0).toLocaleString('vi-VN')}
                </h3>
              )}
            </div>
            <div className="p-2.5 sm:p-3 bg-emerald-50 text-[#1B9550] rounded-xl">
              <Package className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
        </Card>

        <Card className="border-l-4 border-l-indigo-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Số Mặt Hàng
              </p>
              {isLoading ? (
                <Skeleton className="h-7 w-16 mt-2" />
              ) : (
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                  {(data?.summary.uniqueProducts || 0).toLocaleString('vi-VN')}
                </h3>
              )}
            </div>
            <div className="p-2.5 sm:p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <Calendar className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Số Đơn Hàng
              </p>
              {isLoading ? (
                <Skeleton className="h-7 w-16 mt-2" />
              ) : (
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                  {(data?.summary.totalOrders || 0).toLocaleString('vi-VN')}
                </h3>
              )}
            </div>
            <div className="p-2.5 sm:p-3 bg-amber-50 text-amber-600 rounded-xl">
              <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
        </Card>

        <Card className="border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Tổng Doanh Số SP
              </p>
              {isLoading ? (
                <Skeleton className="h-7 w-28 mt-2" />
              ) : (
                <h3 className="text-xl sm:text-2xl font-extrabold text-[#1B9550] mt-1">
                  {formatCurrency(data?.summary.totalRevenue || 0)}
                </h3>
              )}
            </div>
            <div className="p-2.5 sm:p-3 bg-emerald-50 text-emerald-600 rounded-xl">
              <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
        </Card>
      </div>

      {/* Data Table */}
      <Card className="overflow-hidden p-0">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : sortedRows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Package className="w-8 h-8 text-slate-400" />}
              title={`Chưa có sản phẩm nào bán ra trong ${periodLabel}`}
              description="Thử chọn tháng/năm khác, bỏ bộ lọc tìm kiếm hoặc bật tùy chọn tính cả đơn nháp."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead className="w-14 text-center">STT</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort('code')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                    >
                      <span>Mã SP</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>Tên sản phẩm</TableHead>
                  <TableHead>Thương hiệu</TableHead>
                  <TableHead className="text-center">ĐVT</TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('orderCount')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 ml-auto"
                    >
                      <span>Số đơn</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('totalQuantity')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 ml-auto"
                    >
                      <span>SL đã bán</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('totalRevenue')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 ml-auto"
                    >
                      <span>Doanh số</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRows.map((row, idx) => (
                  <TableRow key={row.key} className="hover:bg-slate-50/70">
                    <TableCell className="text-center text-xs text-slate-500 font-medium">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                      {row.code}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900 text-sm">{row.name}</div>
                      {row.category && (
                        <div className="text-[11px] text-slate-400">{row.category}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <BrandBadge brand={row.brand} />
                    </TableCell>
                    <TableCell className="text-center text-xs text-slate-600">
                      {row.unit}
                    </TableCell>
                    <TableCell className="text-right text-sm text-slate-700 font-medium">
                      {row.orderCount.toLocaleString('vi-VN')}
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-[#1B9550] border border-emerald-200">
                        {row.totalQuantity.toLocaleString('vi-VN')}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(row.totalRevenue)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
};
