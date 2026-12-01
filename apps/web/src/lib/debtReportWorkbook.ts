import * as XLSX from 'xlsx-js-style';
import { DebtReportRow, LunarMonth, formatLunarMonth, solarToLunar } from '@taohoadon/shared';

export const showDay = (day: string) => day.split('-').reverse().join('/');

export interface DebtReportOrder {
  id: string;
  customerId: string;
  quotationDate: string; // YYYY-MM-DD
  quotationNumber: string;
  companyName: string;
  orderAmount: number;
  previousDebt: number;
  grandTotal: number;
  paid: number; // paid on this invoice by the end of the month
  remaining: number; // grandTotal − paid
}

export interface DebtReportResponse {
  fromDate: string;
  toDate: string;
  rows: DebtReportRow[];
  orders: DebtReportOrder[];
}

const MONEY_FORMAT = '#,##0';

const HEADER = ['Ngày tạo', 'Số đơn hàng', 'Tên KH', 'Tổng tiền hàng', 'Tổng thanh toán', 'Đã TT', 'Còn lại'];

const SUMMARY_HEADER = ['Tên KH', 'Số điện thoại', 'Nợ đầu tháng', 'Phát sinh', 'Đã thanh toán', 'Nợ cuối tháng'];

// ---- Styling (xlsx-js-style) ----
const FONT = 'Times New Roman';
const BASE_SIZE = 14;
const thin = { style: 'thin', color: { rgb: '9CA3AF' } };
const BORDER = { top: thin, bottom: thin, left: thin, right: thin };

const TITLE_STYLE = { font: { name: FONT, bold: true, sz: 20, color: { rgb: '1F4E79' } }, alignment: { vertical: 'center' } };
const SUBTITLE_STYLE = { font: { name: FONT, italic: true, sz: BASE_SIZE, color: { rgb: '4B5563' } } };
const HEADER_STYLE = {
  font: { name: FONT, bold: true, sz: BASE_SIZE, color: { rgb: '1F2937' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'BDD7EE' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: BORDER,
};
const BODY_STYLE = { font: { name: FONT, sz: BASE_SIZE }, alignment: { vertical: 'center' }, border: BORDER };
const TOTAL_STYLE = {
  font: { name: FONT, bold: true, sz: BASE_SIZE },
  fill: { patternType: 'solid', fgColor: { rgb: '8DB4E2' } },
  alignment: { vertical: 'center' },
  border: BORDER,
};
const NOTE_STYLE = { font: { name: FONT, bold: true, sz: BASE_SIZE, color: { rgb: '92400E' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FEF3C7' } }, border: BORDER };

function cellAt(sheet: XLSX.WorkSheet, r: number, c: number) {
  const ref = XLSX.utils.encode_cell({ r, c });
  if (!sheet[ref]) sheet[ref] = { t: 's', v: '' };
  return sheet[ref] as XLSX.CellObject & { s?: unknown };
}

function paintRow(sheet: XLSX.WorkSheet, row: number, columns: number, style: object, moneyFrom?: number) {
  for (let c = 0; c < columns; c++) {
    const cell = cellAt(sheet, row, c);
    const isMoney = moneyFrom !== undefined && c >= moneyFrom;
    cell.s = isMoney ? { ...style, alignment: { ...(style as any).alignment, horizontal: 'right' } } : style;
  }
}

// header = row of column names, first data row follows it; totalRow (if any) is the last row
function styleTable(sheet: XLSX.WorkSheet, opts: { columns: number; headerRow: number; lastRow: number; moneyFrom: number; noteRow?: number }) {
  const { columns, headerRow, lastRow, moneyFrom, noteRow } = opts;
  paintRow(sheet, 0, columns, TITLE_STYLE);
  paintRow(sheet, 1, columns, SUBTITLE_STYLE);
  if (noteRow !== undefined) {
    for (let c = 0; c < columns; c++) cellAt(sheet, noteRow, c).s = c < moneyFrom ? NOTE_STYLE : { ...NOTE_STYLE, alignment: { horizontal: 'right' } };
  }
  paintRow(sheet, headerRow, columns, HEADER_STYLE);
  for (let r = headerRow + 1; r < lastRow; r++) paintRow(sheet, r, columns, BODY_STYLE, moneyFrom);
  paintRow(sheet, lastRow, columns, TOTAL_STYLE, moneyFrom);
  const rows: XLSX.RowInfo[] = [];
  rows[0] = { hpt: 32 };
  rows[1] = { hpt: 22 };
  rows[headerRow] = { hpt: 32 };
  sheet['!rows'] = rows;
}

const lunarDay = (day: string) => {
  const l = solarToLunar(day);
  return `${l.day}/${l.month}${l.leap ? ' nhuận' : ''} ÂL`;
};

// Thousands separators for the money columns
function formatMoneyColumns(sheet: XLSX.WorkSheet, firstMoneyColumn: number) {
  for (const [ref, cell] of Object.entries(sheet)) {
    if (!ref.startsWith('!') && (cell as XLSX.CellObject).t === 'n' && XLSX.utils.decode_cell(ref).c >= firstMoneyColumn) {
      (cell as XLSX.CellObject).z = MONEY_FORMAT;
    }
  }
}

// openingDebt: the customer's debt from before the month, shown above their own tab's table
function buildOrdersSheet(title: string, orders: DebtReportOrder[], month: LunarMonth, openingDebt?: number) {
  const sheet = XLSX.utils.aoa_to_sheet([
    [`${title} - ${formatLunarMonth(month).toUpperCase()}`],
    [`Dương lịch ${showDay(month.start)} – ${showDay(month.end)}`],
    openingDebt === undefined ? [] : [`Nợ cũ trước ${showDay(month.start)}`, '', '', openingDebt],
    HEADER,
    ...orders.map((o) => [
      `${showDay(o.quotationDate)} (${lunarDay(o.quotationDate)})`,
      o.quotationNumber,
      o.companyName,
      o.orderAmount,
      o.grandTotal,
      o.paid,
      o.remaining,
    ]),
    // "Tổng thanh toán" / "Còn lại" are not summed: the same old debt repeats on each later invoice
    [
      '',
      '',
      `TỔNG ${orders.length} ĐƠN`,
      orders.reduce((sum, o) => sum + o.orderAmount, 0),
      '',
      orders.reduce((sum, o) => sum + o.paid, 0),
    ],
  ]);
  sheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: HEADER.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: HEADER.length - 1 } },
  ];
  sheet['!cols'] = [{ wch: 31 }, { wch: 21 }, { wch: 44 }, { wch: 21 }, { wch: 23 }, { wch: 21 }, { wch: 21 }];
  formatMoneyColumns(sheet, 3);
  styleTable(sheet, {
    columns: HEADER.length,
    headerRow: 3,
    lastRow: orders.length + 4,
    moneyFrom: 3,
    noteRow: openingDebt === undefined ? undefined : 2,
  });
  return sheet;
}

// One row per customer with debt or activity in the month; unlike invoice balances, these add up
function buildSummarySheet(rows: DebtReportRow[], month: LunarMonth) {
  const active = rows.filter((r) => r.openingBalance || r.billed || r.paid || r.closingBalance);
  const total = (pick: (r: DebtReportRow) => number) => active.reduce((sum, r) => sum + pick(r), 0);
  const sheet = XLSX.utils.aoa_to_sheet([
    [`TỔNG HỢP CÔNG NỢ - ${formatLunarMonth(month).toUpperCase()}`],
    [`Dương lịch ${showDay(month.start)} – ${showDay(month.end)}`],
    [],
    SUMMARY_HEADER,
    ...active.map((r) => [r.companyName, r.phone || '', r.openingBalance, r.billed, r.paid, r.closingBalance]),
    [
      `TỔNG ${active.length} KHÁCH HÀNG`,
      '',
      total((r) => r.openingBalance),
      total((r) => r.billed),
      total((r) => r.paid),
      total((r) => r.closingBalance),
    ],
  ]);
  sheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: SUMMARY_HEADER.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: SUMMARY_HEADER.length - 1 } },
  ];
  sheet['!cols'] = [{ wch: 44 }, { wch: 21 }, { wch: 23 }, { wch: 21 }, { wch: 21 }, { wch: 23 }];
  formatMoneyColumns(sheet, 2);
  styleTable(sheet, { columns: SUMMARY_HEADER.length, headerRow: 3, lastRow: active.length + 4, moneyFrom: 2 });
  return sheet;
}

// Excel tab names: max 31 characters, no : \ / ? * [ ], and unique (case-insensitive)
function makeSheetName(name: string, used: Set<string>) {
  const base = name.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Khách hàng';
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) {
    const suffix = ` (${i})`;
    candidate = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function buildWorkbook(report: DebtReportResponse, month: LunarMonth) {
  const workbook = XLSX.utils.book_new();
  const used = new Set<string>();

  // First tab: each customer's debt for the month
  XLSX.utils.book_append_sheet(workbook, buildSummarySheet(report.rows, month), makeSheetName('Tổng hợp', used));

  // Then every order of the month
  XLSX.utils.book_append_sheet(
    workbook,
    buildOrdersSheet('DANH SÁCH ĐƠN HÀNG', report.orders, month),
    makeSheetName('Tất cả', used)
  );

  // Then one tab per customer, in name order (grouped by id: two customers may share a name)
  const byCustomer = new Map<string, DebtReportOrder[]>();
  for (const o of report.orders) {
    byCustomer.set(o.customerId, [...(byCustomer.get(o.customerId) ?? []), o]);
  }
  const openingByCustomer = new Map(report.rows.map((r) => [r.customerId, r.openingBalance]));
  [...byCustomer.values()]
    .sort((a, b) => a[0].companyName.localeCompare(b[0].companyName, 'vi'))
    .forEach((orders) => {
      const name = orders[0].companyName;
      XLSX.utils.book_append_sheet(
        workbook,
        buildOrdersSheet(`ĐƠN HÀNG ${name.toUpperCase()}`, orders, month, openingByCustomer.get(orders[0].customerId) ?? 0),
        makeSheetName(name, used)
      );
    });

  return workbook;
}
