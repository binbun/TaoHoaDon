import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  useCustomers,
  useProducts,
  useQuotation,
  useCreateQuotation,
  useUpdateQuotation,
  useCreateCustomer,
  useBrands,
  useToggleFavoriteProduct,
} from '../hooks';
import {
  Product,
  Quotation,
  QuotationItemInput,
  calculateQuotationTotals,
  formatCurrency,
  formatThousands,
  getOrderAmount,
  parseThousands,
} from '@taohoadon/shared';
import { useToast } from '../context/ToastContext';
import { todayDay } from '../lib/utils';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { Skeleton } from '../components/Skeleton';
import { BrandBadge, getBrandStyle } from '../components/BrandBadge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from '../components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../components/ui/tooltip';
import {
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Building,
  Calendar,
  Save,
  Eye,
  Search,
  PackagePlus,
  Info,
  ArrowLeft,
  FileSpreadsheet,
  Star,
  FileQuestion,
  Loader2,
} from 'lucide-react';

export const QuotationBuilderPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEditMode = !!id;
  // "Nhân bản": a new order prefilled from another one
  const [searchParams] = useSearchParams();
  const copyFromId = isEditMode ? undefined : searchParams.get('copyFrom') || undefined;
  const navigate = useNavigate();
  const { success, error } = useToast();

  // Quotation Info State
  const [quotationNumber, setQuotationNumber] = useState('');
  const [title, setTitle] = useState('HÓA ĐƠN BÁN HÀNG');
  const [quotationDate, setQuotationDate] = useState(todayDay);
  const [status, setStatus] = useState<string>('SENT');
  const [previousDebt, setPreviousDebt] = useState<number | string>(0);
  // "Giảm giá": fixed amount off this order's goods
  const [orderDiscount, setOrderDiscount] = useState<number | string>(0);
  const [discountNote, setDiscountNote] = useState('');
  const DEFAULT_WARRANTY_NOTE = `- Toàn bộ phụ kiện Inox SUS304 bảo hành hoen gỉ vĩnh viễn chính hãng.
- Bảo hành sản phẩm 24 tháng lỗi 1 đổi 1 đối với phụ kiện GROB
- Miễn phí vận chuyển trong khu vực, giao hàng toàn quốc`;

  const [note, setNote] = useState(DEFAULT_WARRANTY_NOTE);

  // Customer State
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [taxCode, setTaxCode] = useState('');

  // Modals & Picker Filters
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [pickerBrand, setPickerBrand] = useState('Tất cả');
  const [pickerCategory, setPickerCategory] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Items State
  const [items, setItems] = useState<QuotationItemInput[]>([]);

  // Custom Hooks
  const { data: customers = [] } = useCustomers();
  const { data: rawProducts = [] } = useProducts({ active: true, all: true });
  const products: Product[] = useMemo(() => {
    if (Array.isArray(rawProducts)) return rawProducts;
    return rawProducts?.data || [];
  }, [rawProducts]);
  const { data: existingQuote, isError: isQuoteError } = useQuotation(id);
  const { data: copySource } = useQuotation(copyFromId);
  // Edit mode: block the form until the existing quotation has populated the state
  const [isQuoteHydrated, setIsQuoteHydrated] = useState(!isEditMode);
  // Payments already cover this order: its status follows them (delete a payment to reopen it)
  const isFullyPaid =
    isEditMode && !!existingQuote && (existingQuote.orderAmount ?? 0) > 0 && (existingQuote.paidAmount ?? 0) >= (existingQuote.orderAmount ?? 0);
  const wasSettled = isEditMode && !!existingQuote && ['PAID', 'ACCEPTED'].includes(existingQuote.status);

  const createQuotationMutation = useCreateQuotation();
  const updateQuotationMutation = useUpdateQuotation();
  const createCustomerMutation = useCreateCustomer();
  const toggleFavoriteMutation = useToggleFavoriteProduct();

  const isSaving =
    createQuotationMutation.isPending ||
    updateQuotationMutation.isPending ||
    createCustomerMutation.isPending;

  // Categories available for picker
  const availablePickerCategories = useMemo(() => {
    const cats = new Set<string>();
    products.forEach((p) => {
      if (p.category && (pickerBrand === 'Tất cả' || p.brand === pickerBrand)) {
        cats.add(p.category);
      }
    });
    return Array.from(cats).sort();
  }, [products, pickerBrand]);

  const favoriteCount = useMemo(() => products.filter((p) => p.isFavorite).length, [products]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.toLowerCase().trim();
    const result = products.filter((p) => {
      const matchBrand = pickerBrand === 'Tất cả' || p.brand === pickerBrand;
      const matchCat = !pickerCategory || p.category === pickerCategory;
      const matchFavorite = !onlyFavorites || Boolean(p.isFavorite);
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.oldCode && p.oldCode.toLowerCase().includes(q)) ||
        (p.dimensions && p.dimensions.toLowerCase().includes(q)) ||
        (p.cabinetWidth && p.cabinetWidth.toLowerCase().includes(q)) ||
        (p.shortDescription && p.shortDescription.toLowerCase().includes(q));

      return matchBrand && matchCat && matchFavorite && matchSearch;
    });

    // Ưu tiên hiển thị sản phẩm yêu thích lên đầu
    return result.sort((a, b) => (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0));
  }, [products, pickerBrand, pickerCategory, productSearch, onlyFavorites]);

  const { data: dbBrands = [] } = useBrands();
  const brandColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    dbBrands.forEach((b) => {
      if (b.color) map[b.name] = b.color;
    });
    return map;
  }, [dbBrands]);

  const availablePickerBrands = useMemo(() => {
    const list = ['Tất cả'];
    if (dbBrands && dbBrands.length > 0) {
      dbBrands.forEach((b) => {
        if (!list.includes(b.name)) list.push(b.name);
      });
    } else {
      ['GROB', 'EUPLUS', 'KINGENBLU', 'BLUM', 'EUROKING'].forEach((b) => {
        if (!list.includes(b)) list.push(b);
      });
    }
    return list;
  }, [dbBrands]);

  // Title, note, customer and line items of a saved quotation, as form state
  const loadFromQuotation = (q: Quotation, keepItemIds: boolean) => {
    setTitle(q.title);
    setNote(q.note || '');
    setOrderDiscount(q.orderDiscount ?? 0);
    setDiscountNote(q.discountNote || '');
    setSelectedCustomerId(q.customerId);

    if (q.customer) {
      setCompanyName(q.customer.companyName);
      setPhone((q.customerPhone ?? q.customer.phone) || '');
      setAddress((q.customerAddress ?? q.customer.address) || '');
      setTaxCode(q.customer.taxCode || '');
    }

    setItems(
      q.items.map((item, index) => ({
        id: keepItemIds ? item.id : `temp_${Date.now()}_${index}`,
        productId: item.productId,
        productCodeSnapshot: item.productCodeSnapshot || (item as any).product?.code || '',
        productNameSnapshot: item.productNameSnapshot,
        descriptionSnapshot: item.descriptionSnapshot,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
        vatRate: item.vatRate ?? 0,
        sortOrder: item.sortOrder ?? index,
      }))
    );
  };

  // Populate data when editing
  useEffect(() => {
    if (existingQuote) {
      loadFromQuotation(existingQuote, true);
      setQuotationNumber(existingQuote.quotationNumber);
      setQuotationDate(existingQuote.quotationDate.split('T')[0]);
      setStatus(existingQuote.status);
      setPreviousDebt(existingQuote.previousDebt ?? 0);
      setIsQuoteHydrated(true);
    }
  }, [existingQuote]);

  // "Nhân bản": copy the source once; it is only saved (and owed) when the user saves it
  const [isCopyLoaded, setIsCopyLoaded] = useState(false);
  useEffect(() => {
    if (copySource && !isCopyLoaded) {
      loadFromQuotation(copySource, false);
      setIsCopyLoaded(true);
    }
  }, [copySource, isCopyLoaded]);

  // New orders show the customer's current debt as "Dư nợ cũ"; the API works out the real value on save
  useEffect(() => {
    if (isEditMode) return;
    const found = customers.find((c) => c.id === selectedCustomerId);
    setPreviousDebt(found ? Math.max(0, found.currentDebt ?? 0) : 0);
  }, [isEditMode, selectedCustomerId, customers]);

  // Handle customer selection change (new orders only: an order's customer is fixed once created)
  const handleSelectCustomer = (cId: string) => {
    setSelectedCustomerId(cId);
    const found = customers.find((c) => c.id === cId);
    if (found) {
      setCompanyName(found.companyName);
      setPhone(found.phone || '');
      setAddress(found.address || '');
      setTaxCode(found.taxCode || '');
    }
  };

  // Add product from catalog (Default VAT is 0%)
  const handleAddProductFromCatalog = (prod: Product) => {
    const newItem: QuotationItemInput = {
      id: `temp_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      productId: prod.id,
      productCodeSnapshot: prod.code,
      productNameSnapshot: prod.name,
      descriptionSnapshot: prod.shortDescription || '',
      unit: prod.unit || 'Bộ',
      quantity: 1,
      unitPrice: prod.price,
      discount: 0,
      vatRate: prod.vatRate ?? 0,
      sortOrder: items.length,
    };
    setItems((prev) => [...prev, newItem]);
    success(`Đã thêm: ${prod.name}`);
  };

  // Add blank custom item (Default VAT is 0%)
  const handleAddBlankItem = () => {
    const newItem: QuotationItemInput = {
      id: `temp_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      productCodeSnapshot: '',
      productNameSnapshot: '',
      descriptionSnapshot: '',
      unit: 'Bộ',
      quantity: 1,
      unitPrice: 0,
      discount: 0,
      vatRate: 0,
      sortOrder: items.length,
    };
    setItems((prev) => [...prev, newItem]);
  };

  // Item modifications
  const handleItemChange = (index: number, field: keyof QuotationItemInput, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleDuplicateItem = (index: number) => {
    const target = items[index];
    const duplicated: QuotationItemInput = {
      ...target,
      id: `temp_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      sortOrder: index + 1,
    };
    const next = [...items];
    next.splice(index + 1, 0, duplicated);
    setItems(next);
  };

  const handleDeleteItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMoveItem = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...items];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    setItems(next);
  };

  // Calculate live totals including previous debt
  const { summary, calculatedItems } = calculateQuotationTotals(
    items.map((it, idx) => ({
      ...it,
      sortOrder: idx,
    })),
    // New orders don't carry old debt (it's display-only); saved orders keep whatever they were saved with
    existingQuote ? Number(existingQuote.previousDebt) || 0 : 0,
    Number(orderDiscount) || 0
  );

  // Save Quotation
  const handleSave = async (redirectToPreview = false) => {
    if (!companyName.trim()) {
      error('Vui lòng nhập tên công ty hoặc khách hàng');
      return;
    }

    if (items.length === 0) {
      error('Vui lòng thêm ít nhất 1 phụ kiện vào đơn hàng');
      return;
    }

    for (let i = 0; i < items.length; i++) {
      if (!items[i].productNameSnapshot.trim()) {
        error(`Dòng thứ ${i + 1} chưa có tên phụ kiện`);
        return;
      }
    }

    if ((Number(orderDiscount) || 0) > (summary.goodsTotal ?? 0)) {
      error(`Giảm giá không được lớn hơn tiền hàng (${formatCurrency(summary.goodsTotal)})`);
      return;
    }

    // Customers never pay more than they owe, so an order can't go below what was paid on it
    const paidOnOrder = existingQuote?.paidAmount ?? 0;
    if (isEditMode && getOrderAmount(summary) < paidOnOrder) {
      error(`Tiền hàng của đơn không được nhỏ hơn số khách đã trả cho đơn (${formatCurrency(paidOnOrder)})`);
      return;
    }

    try {
      let customerId = selectedCustomerId;

      // If new customer name typed and not picked from list, create or link
      if (!customerId) {
        const newCust = await createCustomerMutation.mutateAsync({
          companyName: companyName.trim(),
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          taxCode: taxCode.trim() || undefined,
        });
        customerId = newCust.id;
        setSelectedCustomerId(customerId);
      }

      const payload = {
        quotationNumber: quotationNumber.trim() || undefined,
        title: title.trim(),
        quotationDate,
        // Edits send the status only when it was changed, so the API keeps one that payments set meanwhile
        status: isEditMode && status === existingQuote?.status ? undefined : (status as any),
        note: note.trim() || undefined,
        orderDiscount: Number(orderDiscount) || 0,
        discountNote: discountNote.trim() || null,
        customerId,
        customer: {
          companyName: companyName.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          taxCode: taxCode.trim() || null,
        },
        items: items.map((it, idx) => ({
          productId: it.productId || undefined,
          productCodeSnapshot: it.productCodeSnapshot?.trim() || undefined,
          productNameSnapshot: it.productNameSnapshot.trim(),
          descriptionSnapshot: it.descriptionSnapshot?.trim() || undefined,
          unit: it.unit?.trim() || 'Bộ',
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          discount: Number(it.discount) || 0,
          vatRate: Number(it.vatRate) || 0,
          sortOrder: idx,
        })),
      };

      if (isEditMode && id) {
        const res = await updateQuotationMutation.mutateAsync({ id, data: payload });
        success('Đã cập nhật đơn hàng thành công');
        if (redirectToPreview) {
          navigate(`/quotations/${res.id}/preview`);
        } else {
          navigate('/quotations');
        }
      } else {
        const res = await createQuotationMutation.mutateAsync(payload);
        success('Đã tạo mới đơn hàng thành công');
        if (redirectToPreview) {
          navigate(`/quotations/${res.id}/preview`);
        } else {
          navigate('/quotations');
        }
      }
    } catch (err: any) {
      error(err.message || 'Không thể lưu đơn hàng, vui lòng thử lại');
    }
  };

  if (isEditMode && isQuoteError) {
    return (
      <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-white rounded-2xl border border-slate-200 my-8 max-w-lg mx-auto shadow-sm">
        <div className="p-4 bg-rose-50 text-rose-600 rounded-full mb-4">
          <FileQuestion className="w-10 h-10 sm:w-12 sm:h-12" />
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">Không tìm thấy đơn hàng</h2>
        <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
          Không thể tải dữ liệu đơn hàng để chỉnh sửa. Vui lòng kiểm tra lại đường dẫn hoặc thử lại sau.
        </p>
        <Button variant="primary" onClick={() => navigate('/quotations')}>
          Quay lại danh sách đơn hàng
        </Button>
      </div>
    );
  }

  if (isEditMode && (!existingQuote || !isQuoteHydrated)) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="lg:col-span-8 space-y-4 sm:space-y-6">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="w-4 h-4" />}
            onClick={() => navigate('/quotations')}
          >
            Danh sách
          </Button>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              {isEditMode ? `Chỉnh Sửa Đơn Hàng #${quotationNumber || id}` : 'Tạo Đơn Hàng Mới'}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">
              Tiêu chuẩn phụ kiện tủ bếp thông minh cao cấp
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-initial justify-center"
            leftIcon={<Save className="w-4 h-4" />}
            onClick={() => handleSave(false)}
            isLoading={isSaving}
          >
            Lưu lại
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="flex-1 sm:flex-initial justify-center shadow-xs"
            leftIcon={<Eye className="w-4 h-4" />}
            onClick={() => handleSave(true)}
            isLoading={isSaving}
          >
            Lưu & Xem Trước
          </Button>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Left 8 Columns: Form and Items */}
        <div className="lg:col-span-8 space-y-4 sm:space-y-6">
          {/* Section 1: Customer Info */}
          <Card
            title={
              <div className="flex items-center gap-2 text-slate-900">
                <Building className="w-5 h-5 text-emerald-600" />
                <span className="font-bold text-base">1. Thông Tin Khách Hàng / Đối Tác</span>
              </div>
            }
          >
            <div className="space-y-3 sm:space-y-4">
              {/* Quick Pick Existing Customer with Radix Select */}
              <div>
                <label htmlFor="quick-customer-select" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Chọn nhanh khách hàng đã lưu
                </label>
                <Select
                  value={selectedCustomerId || 'NEW'}
                  onValueChange={(val) => handleSelectCustomer(val === 'NEW' ? '' : val)}
                  disabled={isEditMode}
                >
                  <SelectTrigger id="quick-customer-select">
                    <SelectValue placeholder="-- Nhập thông tin khách hàng mới --" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NEW">-- Nhập thông tin khách hàng mới --</SelectItem>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName} {c.phone ? `- ${c.phone}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isEditMode && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Không thể đổi khách hàng của đơn đã tạo (công nợ và thanh toán gắn với khách hàng). Cần cho khách khác thì tạo đơn mới.
                  </p>
                )}
              </div>

              <Input
                label="Tên Công Ty / Tên Khách Hàng"
                placeholder="VD: Cty TNHH Nội Thất Minh Quân"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <Input
                  label="Số điện thoại"
                  placeholder="VD: 0988 567 890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <Input
                  label="Mã số thuế (nếu có)"
                  placeholder="VD: 0108992345"
                  value={taxCode}
                  onChange={(e) => setTaxCode(e.target.value)}
                />
              </div>

              <Input
                label="Địa chỉ giao hàng"
                placeholder="VD: Biệt thự BT2-16, KĐT Ngoại Giao Đoàn, Hà Nội"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </Card>

          {/* Section 2: Quotation Metadata & Previous Debt */}
          <Card
            title={
              <div className="flex items-center gap-2 text-slate-900">
                <Calendar className="w-5 h-5 text-indigo-600" />
                <span className="font-bold text-base">2. Thông Tin Đơn Hàng & Dư Nợ Cũ</span>
              </div>
            }
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <Input
                  label="Số đơn hàng (Tự động)"
                  placeholder="DH-2026-XXXX"
                  value={quotationNumber}
                  onChange={(e) => setQuotationNumber(e.target.value)}
                  helperText="Tự sinh nếu để trống"
                />
                <Input
                  label="Ngày tạo đơn"
                  type="date"
                  value={quotationDate}
                  onChange={(e) => setQuotationDate(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="sm:col-span-2">
                  <Input
                    label="Tiêu đề đơn hàng"
                    placeholder="VD: HÓA ĐƠN BÁN HÀNG"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="quotation-status-select" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Trạng thái
                  </label>
                  <Select
                    value={status === 'ACCEPTED' ? 'PAID' : status}
                    onValueChange={setStatus}
                    disabled={isFullyPaid}
                  >
                    <SelectTrigger id="quotation-status-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">Bản nháp (Draft)</SelectItem>
                      <SelectItem value="SENT">Đã gửi (Sent)</SelectItem>
                      <SelectItem value="PAID">Đã thanh toán (Paid)</SelectItem>
                    </SelectContent>
                  </Select>
                  {isFullyPaid ? (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Đã thanh toán đủ. Tăng tiền hàng thì đơn mở lại với phần còn thiếu; muốn mở lại hẳn, hãy xóa khoản thanh toán.
                    </p>
                  ) : (
                    status === 'PAID' &&
                    !wasSettled && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Khi lưu sẽ ghi nhận khách đã trả phần tiền hàng còn lại của đơn (không gồm Dư nợ cũ).
                      </p>
                    )
                  )}
                </div>
              </div>

              {/* Previous Debt Field */}
              <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-1">
                <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Dư nợ cũ từ các đơn trước
                </div>
                <div className="text-lg font-bold text-amber-700">{formatCurrency(Number(previousDebt) || 0)}</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {isEditMode
                    ? 'Giữ nguyên số đã lưu khi tạo đơn.'
                    : 'Tự động lấy dư nợ hiện tại của khách khi tạo đơn.'}{' '}
                  Muốn điều chỉnh, hãy sửa "Nợ đầu kỳ" hoặc ghi nhận thanh toán ở mục Khách hàng.
                </p>
              </div>
            </div>
          </Card>

          {/* Section 3: Products / Items Table */}
          <Card
            title={
              <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-2.5">
                <div className="flex items-center gap-2 text-slate-900">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <span className="font-bold text-base">3. Danh Sách Phụ Kiện ({items.length})</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs px-2.5 py-1.5"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={handleAddBlankItem}
                  >
                    Dòng trống
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="text-xs px-2.5 py-1.5"
                    leftIcon={<PackagePlus className="w-3.5 h-3.5" />}
                    onClick={() => setIsProductPickerOpen(true)}
                  >
                    Catalogue Phụ Kiện
                  </Button>
                </div>
              </div>
            }
          >
            {items.length === 0 ? (
              <div className="p-6 sm:p-8 text-center border-2 border-dashed border-slate-200 rounded-xl">
                <PackagePlus className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <h4 className="font-bold text-slate-800 text-sm">Chưa có phụ kiện nào trong đơn hàng</h4>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Chọn phụ kiện từ catalogue (GROB, EUPLUS, KINGENBLU...)
                </p>
                <div className="flex flex-col sm:flex-row justify-center gap-2.5">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setIsProductPickerOpen(true)}
                  >
                    Chọn từ Catalogue
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddBlankItem}
                  >
                    Thêm dòng trống
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 sm:space-y-4">
                {items.map((item, index) => {
                  const calculatedRow = calculatedItems[index];
                  return (
                    <div
                      key={item.id || index}
                      className="p-3.5 sm:p-4 bg-slate-50/70 border border-slate-200 rounded-xl space-y-3 relative group"
                    >
                      {/* Row Top Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                            {index + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                            Phụ kiện #{index + 1}
                          </span>
                        </div>

                        {/* Row Actions with Radix Tooltip */}
                        <div className="flex items-center gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => handleMoveItem(index, 'up')}
                                aria-label="Di chuyển lên"
                                disabled={index === 0}
                                className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 active:scale-95 rounded-md hover:bg-slate-200/60 transition-colors"
                              >
                                <ArrowUp className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>Di chuyển lên</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => handleMoveItem(index, 'down')}
                                aria-label="Di chuyển xuống"
                                disabled={index === items.length - 1}
                                className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 active:scale-95 rounded-md hover:bg-slate-200/60 transition-colors"
                              >
                                <ArrowDown className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>Di chuyển xuống</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => handleDuplicateItem(index)}
                                aria-label="Nhân bản dòng này"
                                className="p-1.5 text-slate-400 hover:text-[#1B9550] active:scale-95 rounded-md hover:bg-emerald-50 transition-colors"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>Nhân bản dòng này</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(index)}
                                aria-label="Xóa dòng này"
                                className="p-1.5 text-slate-400 hover:text-rose-600 active:scale-95 rounded-md hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>Xóa dòng này</TooltipContent>
                          </Tooltip>
                        </div>
                      </div>

                      {/* Inputs */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                        <div className="sm:col-span-3">
                          <Input
                            placeholder="Mã SP (ví dụ: C1E.70B)"
                            aria-label={`Mã sản phẩm dòng ${index + 1}`}
                            value={item.productCodeSnapshot || ''}
                            onChange={(e) => handleItemChange(index, 'productCodeSnapshot', e.target.value)}
                            className="font-mono text-xs uppercase"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <Input
                            placeholder="Tên phụ kiện / thiết bị tủ bếp *"
                            aria-label={`Tên phụ kiện dòng ${index + 1}`}
                            value={item.productNameSnapshot}
                            onChange={(e) => handleItemChange(index, 'productNameSnapshot', e.target.value)}
                            required
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            placeholder="ĐVT (Bộ, Chiếc...)"
                            aria-label={`Đơn vị tính dòng ${index + 1}`}
                            value={item.unit}
                            onChange={(e) => handleItemChange(index, 'unit', e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Numeric Inputs */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3 pt-1 items-end">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">
                            Số lượng
                          </label>
                          <Input
                            type="number"
                            min="0.01"
                            step="1"
                            value={item.quantity}
                            onChange={(e) => handleItemChange(index, 'quantity', Number(e.target.value))}
                            className="text-right font-medium"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">
                            Đơn giá (đ)
                          </label>
                          <Input
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={formatThousands(item.unitPrice)}
                            onChange={(e) => handleItemChange(index, 'unitPrice', parseThousands(e.target.value))}
                            className="text-right font-medium"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">
                            Chiết khấu (%)
                          </label>
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            placeholder="0"
                            value={item.discount}
                            onChange={(e) => handleItemChange(index, 'discount', Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                            className="text-right text-rose-600 font-medium"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Thuế VAT
                          </label>
                          <Select
                            value={String(item.vatRate ?? 0)}
                            onValueChange={(val) => handleItemChange(index, 'vatRate', Number(val))}
                          >
                            <SelectTrigger className="h-10 text-center font-medium">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="0">0%</SelectItem>
                              <SelectItem value="8">8%</SelectItem>
                              <SelectItem value="10">10%</SelectItem>
                              <SelectItem value="5">5%</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="col-span-2 sm:col-span-1 bg-white p-2 rounded-lg border border-slate-200 text-right">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Thành tiền</div>
                          <div className="font-extrabold text-slate-900 text-sm truncate">
                            {formatCurrency(calculatedRow?.total ?? 0)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Section 4: Notes */}
          <Card title="4. Chính Sách Bảo Hành & Điều Khoản Đơn Hàng">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs text-slate-500">Nội dung ghi chú & cam kết bảo hành hiển thị trên hóa đơn:</span>
              <button
                type="button"
                onClick={() => setNote(DEFAULT_WARRANTY_NOTE)}
                className="text-xs text-[#1B9550] hover:text-[#14733E] font-medium hover:underline"
              >
                + Dùng mẫu bảo hành chuẩn
              </button>
            </div>
            <textarea
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập các điều khoản về bảo hành Inox 304, vận chuyển, lắp đặt và thanh toán..."
              className="w-full text-sm rounded-lg border border-slate-300 p-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1B9550]"
            />
          </Card>
        </div>

        {/* Right 4 Columns: Summary Panel (Desktop sticky, Mobile inline) */}
        <div className="lg:col-span-4 lg:sticky lg:top-20 lg:self-start space-y-4">
          <Card className="border-t-4 border-t-[#1B9550] shadow-md">
            <h3 className="font-bold text-slate-900 text-base pb-3 border-b border-slate-100 flex items-center justify-between">
              <span>Tổng Kết Đơn Hàng</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                {items.length} hạng mục
              </span>
            </h3>

            <div className="space-y-3 py-4 text-sm divide-y divide-slate-100">
              <div className="flex items-center justify-between text-slate-600">
                <span>Tiền hàng (Tạm tính):</span>
                <span className="font-bold text-slate-900">{formatCurrency(summary.subtotal)}</span>
              </div>

              {summary.discountTotal > 0 && (
                <div className="flex items-center justify-between text-rose-600 pt-3">
                  <span>Chiết khấu (Discount):</span>
                  <span className="font-bold">-{formatCurrency(summary.discountTotal)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-slate-700 pt-3 font-medium">
                <span>Tiền trước VAT:</span>
                <span className="font-bold">{formatCurrency(summary.taxableTotal)}</span>
              </div>

              <div className="flex items-center justify-between text-slate-600 pt-3">
                <span>Tiền thuế VAT:</span>
                <span className="font-bold text-slate-900">{formatCurrency(summary.vatTotal)}</span>
              </div>

              <div className="pt-3 space-y-2">
                <Input
                  label="Giảm giá (đ)"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={formatThousands(orderDiscount)}
                  onChange={(e) => setOrderDiscount(parseThousands(e.target.value))}
                />
                {Number(orderDiscount) > 0 && (
                  <>
                    <Input
                      label="Lý do giảm giá (in trên hóa đơn)"
                      placeholder="VD: Khách quen, khuyến mãi tháng 10"
                      value={discountNote}
                      onChange={(e) => setDiscountNote(e.target.value)}
                    />
                    <div className="flex items-center justify-between text-rose-600">
                      <span>Giảm giá:</span>
                      <span className="font-bold">-{formatCurrency(summary.orderDiscount)}</span>
                    </div>
                  </>
                )}
              </div>

              {Number(previousDebt) > 0 && (
                <div className="flex items-center justify-between text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200/80 pt-2.5 font-medium">
                  <span>Dư nợ cũ{existingQuote ? '' : ' (chỉ để tham khảo)'}:</span>
                  <span className="font-bold text-amber-700">{existingQuote ? '+' : ''}{formatCurrency(Number(previousDebt))}</span>
                </div>
              )}

              <div className="pt-4">
                <div className="bg-emerald-50/80 p-4 rounded-xl border border-emerald-100 flex flex-col gap-1">
                  <span className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                    TỔNG CỘNG
                  </span>
                  <span className="text-2xl font-black text-[#1B9550]">
                    {formatCurrency(summary.grandTotal)}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <Button
                type="button"
                variant="primary"
                className="w-full py-2.5 font-bold shadow-md shadow-[#1B9550]/20 justify-center"
                leftIcon={<Eye className="w-4 h-4" />}
                onClick={() => handleSave(true)}
                isLoading={isSaving}
              >
                Lưu & Xem Trước Đơn Hàng
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-center"
                leftIcon={<Save className="w-4 h-4" />}
                onClick={() => handleSave(false)}
                isLoading={isSaving}
              >
                Lưu lại danh sách
              </Button>
            </div>
          </Card>

          {/* Quick Help Card */}
          <div className="p-4 bg-slate-100/80 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-2">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <Info className="w-4 h-4 text-emerald-600" />
              <span>Tiêu chuẩn phụ kiện chính hãng</span>
            </div>
            <p className="leading-relaxed">
              Các phụ kiện Inox 304 đều được bảo hành han gỉ vĩnh viễn và đi kèm đầy đủ bộ phụ kiện lắp đặt, ốc vít và ray âm giảm chấn chính hãng.
            </p>
          </div>
        </div>
      </div>

      {/* Modal: Pick Products from Catalog */}
      <Modal
        isOpen={isProductPickerOpen}
        onClose={() => setIsProductPickerOpen(false)}
        title="Chọn Sản Phẩm Từ Catalogue"
        maxWidth="2xl"
      >
        <div className="space-y-3 sm:space-y-4">
          {/* Brand Tabs with Radix Tabs */}
          <Tabs value={pickerBrand} onValueChange={setPickerBrand} className="w-full">
            <TabsList className="w-full sm:w-auto justify-start overflow-x-auto">
              {availablePickerBrands.map((b) => {
                const style = b === 'Tất cả' ? null : getBrandStyle(b, brandColorMap[b]);
                return (
                  <TabsTrigger key={b} value={b} className="flex items-center gap-1.5">
                    {style && (
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block flex-shrink-0"
                        style={{ backgroundColor: style.primary }}
                      />
                    )}
                    <span>{b}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6">
              <Input
                placeholder="Tìm mã mới, mã cũ, tên, kích thước..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                leftElement={<Search className="w-4 h-4 text-slate-400" />}
              />
            </div>
            <div className="sm:col-span-4">
              <Select value={pickerCategory || 'ALL'} onValueChange={(val) => setPickerCategory(val === 'ALL' ? '' : val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Tất cả danh mục" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả danh mục</SelectItem>
                  {availablePickerCategories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 flex items-center">
              <button
                type="button"
                onClick={() => setOnlyFavorites(!onlyFavorites)}
                className={`w-full h-10 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${onlyFavorites
                    ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400 hover:text-amber-600'
                  }`}
                title="Lọc chỉ các sản phẩm được yêu thích"
              >
                <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-white text-white' : 'fill-amber-400 text-amber-500'}`} />
                <span className="whitespace-nowrap">Yêu thích {favoriteCount > 0 ? `(${favoriteCount})` : ''}</span>
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] sm:max-h-96 overflow-y-auto space-y-2 pr-1">
            {filteredProducts.length > 0 ? (
              filteredProducts.map((p) => (
                <div
                  key={p.id}
                  onClick={() => handleAddProductFromCatalog(p)}
                  className="p-3 sm:p-3.5 border border-slate-200 hover:border-[#1B9550] hover:bg-emerald-50/40 rounded-xl cursor-pointer transition-all flex items-center justify-between group active:scale-[0.99]"
                >
                  <div className="space-y-1 min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-slate-800 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded flex-shrink-0">
                        {p.code}
                      </span>
                      {p.oldCode && (
                        <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 py-0.5 rounded">
                          Cũ: {p.oldCode}
                        </span>
                      )}
                      <BrandBadge brand={p.brand} color={brandColorMap[p.brand]} />

                      {/* Biểu tượng ngôi sao vàng yêu thích */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteMutation.mutate(p.id);
                        }}
                        disabled={toggleFavoriteMutation.isPending && toggleFavoriteMutation.variables === p.id}
                        title={p.isFavorite ? 'Bỏ đánh dấu yêu thích' : 'Đánh dấu sản phẩm yêu thích'}
                        className="p-1 -my-1 rounded-full hover:bg-amber-100/80 transition-transform active:scale-125 focus:outline-none"
                      >
                        {toggleFavoriteMutation.isPending && toggleFavoriteMutation.variables === p.id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                        ) : p.isFavorite ? (
                          <Star className="w-4 h-4 fill-amber-400 text-amber-500 drop-shadow-xs" />
                        ) : (
                          <Star className="w-4 h-4 text-slate-300 hover:text-amber-400 hover:fill-amber-100 transition-colors" />
                        )}
                      </button>

                      <span className="font-bold text-slate-900 group-hover:text-[#1B9550] text-sm truncate">
                        {p.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {p.cabinetWidth && <span className="font-medium text-slate-700">Tủ {p.cabinetWidth}mm</span>}
                      {p.dimensions && <span>• KT: {p.dimensions}</span>}
                      {p.shortDescription && (
                        <span className="line-clamp-1 truncate max-w-xs">• {p.shortDescription}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 pl-2">
                    <div className="font-extrabold text-slate-900 text-sm whitespace-nowrap">
                      {formatCurrency(p.price)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.unit}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-sm text-slate-500">
                Không tìm thấy sản phẩm nào khớp với bộ lọc.
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={() => setIsProductPickerOpen(false)}>
              Đóng
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
