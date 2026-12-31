import * as XLSX from 'xlsx-js-style';
import { DebtReportRow, solarToLunar } from '@taohoadon/shared';

export const showDay = (day: string) => day.split('-').reverse().join('/');

// A lunar month or a whole lunar year
export interface DebtReportPeriod {
  label: string; // e.g. "Tháng 10/2026 âm lịch"
  unit: 'tháng' | 'năm';
  start: string; // YYYY-MM-DD, solar
  end: string;
}

export interface DebtReportOrder {
  id: string;
  customerId: string;
  quotationDate: string; // YYYY-MM-DD
  quotationNumber: string;
  companyName: string;
  orderAmount: number;
  previousDebt: number;
  grandTotal: number;
  paid: number; // paid on this invoice by the end of the period
  remaining: number; // grandTotal − paid (includes old debt on older invoices, so not shown)
  allocated: number; // payments recorded against this order by the end of the period
  settled: number; // marked paid by hand without a payment record (older data)
}

export interface DebtReportResponse {
  fromDate: string;
  toDate: string;
  rows: DebtReportRow[];
  orders: DebtReportOrder[];
}

const MONEY_FORMAT = '#,##0';

const HEADER = ['Ngày tạo', 'Số đơn hàng', 'Tên KH', 'Tổng tiền hàng', 'Đã TT', 'Còn lại'];

const summaryHeader = (unit: DebtReportPeriod['unit']) => ['Tên KH', 'Số điện thoại', `Nợ đầu ${unit}`, 'Phát sinh', 'Đã thanh toán', `Nợ cuối ${unit}`];

// ---- Styling (xlsx-js-style) ----
const FONT = 'Times New Roman';
const BASE_SIZE = 14;
const thin = { style: 'thin', color: { rgb: '000000' } };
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

interface Allocation {
  openingPaid: number; // paid towards the debt from before the period
  orders: DebtReportOrder[]; // "paid" never exceeds the order's own amount
}

// Splits what the customer paid the way the app recorded it: money on an order stays on that order,
// the rest counts towards the old debt.
function allocatePaid(orders: DebtReportOrder[], customer: DebtReportRow): Allocation {
  const result = orders.map((o) => ({ ...o, paid: Math.min(o.settled + o.allocated, o.orderAmount) }));
  let left = customer.paid - result.reduce((sum, o) => sum + o.paid, 0);
  let openingPaid = Math.max(0, Math.min(left, customer.openingBalance));
  left -= openingPaid;
  // Older data only (an order edited down after it was paid): the excess goes to the oldest unpaid orders
  const oldestFirst = [...result].sort(
    (a, b) => a.quotationDate.localeCompare(b.quotationDate) || a.quotationNumber.localeCompare(b.quotationNumber)
  );
  for (const o of oldestFirst) {
    const extra = Math.max(0, Math.min(left, o.orderAmount - o.paid));
    o.paid += extra;
    left -= extra;
  }
  // Money beyond everything owed stays visible as credit on the old debt line
  openingPaid += left;
  return { openingPaid, orders: result };
}

// opening: set on a customer's own tab, which starts with their debt from before the period
function buildOrdersSheet(
  title: string,
  orders: DebtReportOrder[],
  period: DebtReportPeriod,
  opening?: { balance: number; paid: number; closing: number }
) {
  // Each order counts only its own goods (no carried-over debt), so every money column adds up
  const total = (pick: (o: DebtReportOrder) => number) => orders.reduce((sum, o) => sum + pick(o), 0);
  const sheet = XLSX.utils.aoa_to_sheet([
    [`${title} - ${period.label.toUpperCase()}`],
    [`Dương lịch ${showDay(period.start)} – ${showDay(period.end)}`],
    [],
    HEADER,
    ...(opening
      ? [[`Nợ cũ trước ${showDay(period.start)}`, '', '', opening.balance, opening.paid, opening.balance - opening.paid]]
      : []),
    ...orders.map((o) => [
      `${showDay(o.quotationDate)} (${lunarDay(o.quotationDate)})`,
      o.quotationNumber,
      o.companyName,
      o.orderAmount,
      o.paid,
      o.orderAmount - o.paid,
    ]),
    [
      '',
      '',
      opening ? `TỔNG NỢ CŨ + ${orders.length} ĐƠN` : `TỔNG ${orders.length} ĐƠN`,
      total((o) => o.orderAmount) + (opening?.balance ?? 0),
      total((o) => o.paid) + (opening?.paid ?? 0),
      total((o) => o.orderAmount - o.paid) + (opening ? opening.balance - opening.paid : 0),
    ],
    ...(opening ? [['', '', `TỔNG CÒN NỢ (đến ${showDay(period.end)})`, '', '', opening.closing]] : []),
  ]);
  sheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: HEADER.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: HEADER.length - 1 } },
  ];
  sheet['!cols'] = [{ wch: 31 }, { wch: 21 }, { wch: 48 }, { wch: 21 }, { wch: 21 }, { wch: 21 }];
  formatMoneyColumns(sheet, 3);
  const totalRow = orders.length + (opening ? 5 : 4);
  styleTable(sheet, { columns: HEADER.length, headerRow: 3, lastRow: totalRow, moneyFrom: 3 });
  if (opening) {
    paintRow(sheet, 4, HEADER.length, NOTE_STYLE, 3);
    paintRow(sheet, totalRow + 1, HEADER.length, NOTE_STYLE, 3);
  }
  return sheet;
}

// One row per customer with debt or activity in the period; unlike invoice balances, these add up
function buildSummarySheet(rows: DebtReportRow[], period: DebtReportPeriod) {
  const active = rows.filter((r) => r.openingBalance || r.billed || r.paid || r.closingBalance);
  const total = (pick: (r: DebtReportRow) => number) => active.reduce((sum, r) => sum + pick(r), 0);
  const header = summaryHeader(period.unit);
  const sheet = XLSX.utils.aoa_to_sheet([
    [`TỔNG HỢP CÔNG NỢ - ${period.label.toUpperCase()}`],
    [`Dương lịch ${showDay(period.start)} – ${showDay(period.end)}`],
    [],
    header,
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
    { s: { r: 0, c: 0 }, e: { r: 0, c: header.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: header.length - 1 } },
  ];
  sheet['!cols'] = [{ wch: 44 }, { wch: 21 }, { wch: 23 }, { wch: 21 }, { wch: 21 }, { wch: 23 }];
  formatMoneyColumns(sheet, 2);
  styleTable(sheet, { columns: header.length, headerRow: 3, lastRow: active.length + 4, moneyFrom: 2 });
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

export function buildWorkbook(report: DebtReportResponse, period: DebtReportPeriod) {
  const workbook = XLSX.utils.book_new();
  const used = new Set<string>();

  // First tab: each customer's debt for the period
  XLSX.utils.book_append_sheet(workbook, buildSummarySheet(report.rows, period), makeSheetName('Tổng hợp', used));

  // Orders grouped by customer id (two customers may share a name), payments spread over them
  const byCustomer = new Map<string, DebtReportOrder[]>();
  for (const o of report.orders) {
    byCustomer.set(o.customerId, [...(byCustomer.get(o.customerId) ?? []), o]);
  }
  const rowByCustomer = new Map(report.rows.map((r) => [r.customerId, r]));
  const customers = [...byCustomer.entries()].map(([id, orders]) => {
    const row = rowByCustomer.get(id)!;
    return { row, ...allocatePaid(orders, row) };
  });

  // Then every order of the period
  const allocated = new Map(customers.flatMap((c) => c.orders.map((o) => [o.id, o])));
  XLSX.utils.book_append_sheet(
    workbook,
    buildOrdersSheet('DANH SÁCH ĐƠN HÀNG', report.orders.map((o) => allocated.get(o.id)!), period),
    makeSheetName('Tất cả', used)
  );

  // Then one tab per customer, in name order
  customers
    .sort((a, b) => a.row.companyName.localeCompare(b.row.companyName, 'vi'))
    .forEach(({ row, orders, openingPaid }) => {
      const name = orders[0].companyName;
      XLSX.utils.book_append_sheet(
        workbook,
        buildOrdersSheet(`ĐƠN HÀNG ${name.toUpperCase()}`, orders, period, {
          balance: row.openingBalance,
          paid: openingPaid,
          closing: row.closingBalance,
        }),
        makeSheetName(name, used)
      );
    });

  return workbook;
}
