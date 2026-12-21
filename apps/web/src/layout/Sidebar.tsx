import React, { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  Package,
  Users,
  ShieldCheck,
  Activity,
  KeyRound,
  LogOut,
  X,
  Tag,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../components/ui/tooltip';
import { clsx } from 'clsx';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const { user, logout } = useAuth();
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isChangePasswordOpenRef = useRef(isChangePasswordOpen);
  isChangePasswordOpenRef.current = isChangePasswordOpen;

  // Mobile drawer: Esc to close, lock body scroll, focus the close button on open
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerRef.current?.querySelector<HTMLButtonElement>('[data-drawer-close]')?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isChangePasswordOpenRef.current) onCloseRef.current?.();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const isManager = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  const navItems = [
    {
      label: 'Tổng quan',
      path: '/',
      icon: LayoutDashboard,
    },
    {
      label: 'Đơn hàng',
      path: '/quotations',
      icon: FileText,
      subItems: [
        { label: 'Tất cả đơn hàng', path: '/quotations' },
        { label: 'Tạo đơn hàng mới', path: '/quotations/new', icon: PlusCircle },
      ],
    },
    {
      label: 'Phụ kiện & Tủ bếp',
      path: '/products',
      icon: Package,
    },
    {
      label: 'Sản phẩm đã bán',
      path: '/product-sales',
      icon: BarChart3,
    },
    {
      label: 'Thương hiệu',
      path: '/brands',
      icon: Tag,
    },
    {
      label: 'Khách hàng & Đại lý',
      path: '/customers',
      icon: Users,
    },
  ];

  if (isManager) {
    navItems.push({
      label: 'Quản lý tài khoản',
      path: '/users',
      icon: ShieldCheck,
      subItems: undefined as any,
    });
    navItems.push({
      label: 'Nhật ký hoạt động',
      path: '/audit-logs',
      icon: Activity,
      subItems: undefined as any,
    });
  }

  const getRoleBadge = (role?: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return <span className="text-[9px] font-bold text-amber-300 bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 rounded">SUPER ADMIN</span>;
      case 'ADMIN':
        return <span className="text-[9px] font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-1.5 py-0.5 rounded">QUẢN TRỊ VIÊN</span>;
      default:
        return <span className="text-[9px] font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-1.5 py-0.5 rounded">NHÂN VIÊN</span>;
    }
  };

  const handleLinkClick = () => {
    if (onClose) {
      onClose();
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1511] text-slate-300">
      {/* Brand Header */}
      <div className="p-4 sm:p-5 border-b border-[#182C24] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-[#14733E] to-[#1B9550] rounded-xl text-white shadow-md shadow-[#1B9550]/20">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-white text-sm tracking-tight leading-tight">
              QuotationPro
            </h1>
            <p className="text-[10px] text-emerald-400 font-medium">Phụ kiện & Tủ bếp thông minh</p>
          </div>
        </div>

        {/* Mobile Close Button */}
        {onClose && (
          <button
            onClick={onClose}
            data-drawer-close
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#13221C] transition-colors"
            aria-label="Đóng menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-500/80">
          Danh mục quản lý
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.path} className="space-y-1">
              <NavLink
                to={item.path}
                end={item.path === '/'}
                onClick={handleLinkClick}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                    isActive
                      ? 'bg-[#1B9550] text-white shadow-md shadow-[#1B9550]/25 font-semibold'
                      : 'text-slate-400 hover:text-emerald-100 hover:bg-[#13221C]/80'
                  )
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
              </NavLink>

              {item.subItems && (
                <div className="pl-9 space-y-1">
                  {item.subItems.map((sub) => (
                    <NavLink
                      key={sub.path}
                      to={sub.path}
                      onClick={handleLinkClick}
                      className={({ isActive }) =>
                        clsx(
                          'flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
                          isActive
                            ? 'text-emerald-300 font-semibold bg-[#13221C] border border-[#182C24]/80'
                            : 'text-slate-400 hover:text-emerald-100 hover:bg-[#13221C]/50'
                        )
                      }
                    >
                      {sub.icon && <sub.icon className="w-3.5 h-3.5 flex-shrink-0" />}
                      <span>{sub.label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="p-3 border-t border-[#182C24] bg-[#070E0B] pb-safe">
        <div className="flex items-center justify-between p-2 rounded-lg bg-[#0F1B16] border border-[#182C24]/70">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-[#1B9550]/20 text-emerald-400 flex items-center justify-center font-bold text-xs border border-[#1B9550]/30 flex-shrink-0">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'E'}
            </div>
            <div className="truncate">
              <div className="text-xs font-semibold text-white truncate">{user?.name || 'NPP Bích Điều'}</div>
              <div className="flex items-center gap-1.5 mt-0.5">
                {getRoleBadge(user?.role)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setIsChangePasswordOpen(true)}
                  aria-label="Đổi mật khẩu"
                  className="p-1.5 text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">Đổi mật khẩu</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => {
                    if (onClose) onClose();
                    logout();
                  }}
                  aria-label="Đăng xuất"
                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">Đăng xuất</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col h-screen fixed left-0 top-0 z-30 shadow-xl border-r border-[#182C24]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop & Panel */}
      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
            onClick={onClose}
          />

          {/* Drawer Sliding Panel */}
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng"
            className="fixed inset-y-0 left-0 w-72 max-w-[85vw] z-50 shadow-2xl border-r border-[#182C24]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </>
  );
};
