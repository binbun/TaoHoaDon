import * as React from 'react';
import { cn } from '../../lib/utils';

// On phones (< md) every row is rendered as a stacked card: each cell shows its
// column header (copied from <thead> into data-label) above its value.
const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement>
>(({ className, ...props }, ref) => {
  const innerRef = React.useRef<HTMLTableElement | null>(null);
  const setRefs = React.useCallback(
    (node: HTMLTableElement | null) => {
      innerRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLTableElement | null>).current = node;
    },
    [ref]
  );

  React.useEffect(() => {
    const table = innerRef.current;
    if (!table) return;
    const applyLabels = () => {
      const heads = Array.from(table.querySelectorAll('thead th')).map(
        (th) => (th.textContent || '').trim()
      );
      table.querySelectorAll('tbody tr').forEach((tr) => {
        Array.from(tr.children).forEach((td, i) => {
          const el = td as HTMLElement;
          const label = heads[i] && heads[i] !== 'Thao tác' ? heads[i] : '';
          if (label && (el as HTMLTableCellElement).colSpan <= 1) {
            if (el.dataset.label !== label) el.dataset.label = label;
          } else if (el.dataset.label) {
            delete el.dataset.label;
          }
        });
      });
    };
    applyLabels();
    const body = table.querySelector('tbody');
    if (!body) return;
    const observer = new MutationObserver(applyLabels);
    observer.observe(body, { childList: true, subtree: true });
    return () => observer.disconnect();
  });

  return (
    <div className="relative w-full overflow-auto">
      <table
        ref={setRefs}
        className={cn('table-stack w-full caption-bottom text-sm text-left border-collapse', className)}
        {...props}
      />
    </div>
  );
});
Table.displayName = 'Table';

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn('bg-slate-50/90 border-b border-slate-200/70 backdrop-blur', className)} {...props} />
));
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn('divide-y divide-slate-100 font-medium', className)}
    {...props}
  />
));
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      'border-t bg-slate-50 font-medium [&>tr]:last:border-b-0',
      className
    )}
    {...props}
  />
));
TableFooter.displayName = 'TableFooter';

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      'border-b border-slate-100 transition-colors hover:bg-emerald-50/40 data-[state=selected]:bg-slate-100',
      className
    )}
    {...props}
  />
));
TableRow.displayName = 'TableRow';

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      'h-11 px-4 text-left align-middle font-semibold text-slate-500 uppercase tracking-wider text-[11px] [&:has([role=checkbox])]:pr-0',
      className
    )}
    {...props}
  />
));
TableHead.displayName = 'TableHead';

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn('p-4 align-middle [&:has([role=checkbox])]:pr-0 text-slate-800 text-xs sm:text-sm', className)}
    {...props}
  />
));
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn('mt-4 text-xs text-slate-500', className)}
    {...props}
  />
));
TableCaption.displayName = 'TableCaption';

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
