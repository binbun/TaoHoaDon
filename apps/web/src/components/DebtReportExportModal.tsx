import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx-js-style';
import { DebtReportResponse, buildWorkbook, showDay } from '../lib/debtReportWorkbook';
import {
  LunarMonth,
  formatLunarMonth,
  getCanChiYear,
  getLunarMonthsOfYear,
  solarToLunar,
} from '@taohoadon/shared';
import { Download } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { apiClient } from '../api/client';
import { useToast } from '../context/ToastContext';
import { todayDay } from '../lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';

interface DebtReportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const monthKey = (m: Pick<LunarMonth, 'month' | 'leap'>) => `${m.month}${m.leap ? 'N' : ''}`;
const WHOLE_YEAR = 'YEAR';

export const DebtReportExportModal: React.FC<DebtReportExportModalProps> = ({ isOpen, onClose }) => {
  const { success, error } = useToast();
  const today = useMemo(() => solarToLunar(todayDay()), []);

  const [year, setYear] = useState(today.year);
  const [selectedKey, setSelectedKey] = useState(monthKey(today));
  const [isExporting, setIsExporting] = useState(false);

  // Default to the current lunar month each time the modal opens
  useEffect(() => {
    if (isOpen) {
      setYear(today.year);
      setSelectedKey(monthKey(today));
    }
  }, [isOpen, today]);

  const months = useMemo(() => getLunarMonthsOfYear(year), [year]);
  const isWholeYear = selectedKey === WHOLE_YEAR;
  const selected = months.find((m) => monthKey(m) === selectedKey) ?? months[0];
  const period = isWholeYear
    ? {
        label: `Năm ${year} (${getCanChiYear(year)}) âm lịch`,
        unit: 'năm' as const,
        start: months[0].start,
        end: months[months.length - 1].end,
      }
    : { label: formatLunarMonth(selected), unit: 'tháng' as const, start: selected.start, end: selected.end };
  const years = Array.from({ length: 6 }, (_, i) => today.year - 4 + i);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const report = await apiClient<DebtReportResponse>(
        `/reports/debt?fromDate=${period.start}&toDate=${period.end}`
      );
      const periodName = isWholeYear ? `nam_${year}` : `thang_${selected.month}${selected.leap ? '_nhuan' : ''}_${year}`;
      const fileName = `Don_hang_${periodName}_am_lich.xlsx`;
      XLSX.writeFile(buildWorkbook(report, period), fileName);
      success(`Đã tải xuống ${fileName}`);
      onClose();
    } catch (err: any) {
      error(err.message || 'Không thể xuất báo cáo công nợ');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Xuất Báo Cáo Công Nợ" subtitle="Theo tháng hoặc cả năm âm lịch" maxWidth="md">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="debt-report-year" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Năm âm lịch
            </label>
            <Select
              value={String(year)}
              onValueChange={(v) => {
                setYear(Number(v));
                // Keep "Cả năm" selected when switching years
                setSelectedKey((key) => (key === WHOLE_YEAR ? key : '1'));
              }}
            >
              <SelectTrigger id="debt-report-year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="debt-report-month" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Kỳ báo cáo
            </label>
            <Select value={isWholeYear ? WHOLE_YEAR : monthKey(selected)} onValueChange={setSelectedKey}>
              <SelectTrigger id="debt-report-month">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={WHOLE_YEAR}>Cả năm</SelectItem>
                {months.map((m) => (
                  <SelectItem key={monthKey(m)} value={monthKey(m)}>
                    Tháng {m.month}
                    {m.leap ? ' nhuận' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-900">{period.label}</div>
            <div>
              Dương lịch: <strong className="text-slate-900">{showDay(period.start)}</strong> –{' '}
              <strong className="text-slate-900">{showDay(period.end)}</strong>
            </div>
          </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          File Excel gồm trang <strong>Tổng hợp</strong> (nợ đầu {period.unit}, phát sinh, đã thanh toán, nợ cuối {period.unit} của từng
          khách), trang <strong>Tất cả</strong> liệt kê các đơn hàng tạo trong {period.unit} (Ngày tạo, Số đơn hàng, Tên KH, Tổng tiền
          hàng, Đã TT, Còn lại), sau đó mỗi khách hàng một trang riêng có nợ cũ và tổng còn nợ. Đã TT và Còn lại tính đến
          hết {period.unit}.
        </p>

        <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={onClose} disabled={isExporting}>
            Hủy bỏ
          </Button>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Download className="w-4 h-4" />}
            isLoading={isExporting}
            onClick={handleExport}
          >
            Tải file Excel
          </Button>
        </div>
      </div>
    </Modal>
  );
};
