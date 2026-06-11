'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/auth-store';
import { AuthGuard } from '@/components/shared/auth-guard';
import { 
  Coffee, 
  LayoutDashboard, 
  ShoppingCart, 
  ChefHat, 
  Package, 
  FileBarChart, 
  Users, 
  LogOut, 
  Menu, 
  X,
  User,
  Table,
  Bell
} from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { UserRole } from '@/types';

interface SidebarItem {
  name: string;
  href: string;
  icon: React.ElementType;
  roles: UserRole[];
}


const sidebarItems: SidebarItem[] = [
  {
    name: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    roles: ['owner'],
  },
  {
    name: 'POS (Cashier)',
    href: '/dashboard/pos',
    icon: ShoppingCart,
    roles: ['owner', 'cashier'],
  },
  {
    name: 'Kitchen Display',
    href: '/dashboard/kds',
    icon: ChefHat,
    roles: ['owner', 'cashier', 'kitchen'],
  },
  {
    name: 'Dashboard Pelayan',
    href: '/dashboard/waiter',
    icon: Bell,
    roles: ['owner', 'waiter'],
  },
  {
    name: 'Kelola Meja & QR',
    href: '/dashboard/tables',
    icon: Table,
    roles: ['owner'],
  },
  {
    name: 'Produk & Kategori',
    href: '/dashboard/products',
    icon: Package,
    roles: ['owner'],
  },
  {
    name: 'Laporan Keuangan',
    href: '/dashboard/reports',
    icon: FileBarChart,
    roles: ['owner'],
  },
  {
    name: 'User Management',
    href: '/dashboard/users',
    icon: Users,
    roles: ['owner'],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { profile, logout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Berhasil keluar dari sistem');
      router.push('/login');
    } catch (err) {
      toast.error('Gagal keluar');
    }
  };

  const filteredItems = sidebarItems.filter(
    (item) => profile && item.roles.includes(profile.role)
  );

  const formatRoleName = (role: string) => {
    switch (role) {
      case 'owner':
        return 'Owner (Admin)';
      case 'cashier':
        return 'Kasir';
      case 'kitchen':
        return 'Dapur (Kitchen)';
      case 'waiter':
        return 'Pelayan';
      default:
        return role;
    }
  };

  return (
    <AuthGuard>
      <div className="min-h-screen flex bg-stone-50">
        {/* Mobile Sidebar overlay */}
        {sidebarOpen && (
          <div 
            className="fixed inset-0 z-40 bg-stone-900/40 backdrop-blur-sm lg:hidden transition-all duration-300"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar Container */}
        <aside 
          className={`fixed inset-y-0 left-0 z-50 flex flex-col w-64 bg-white border-r border-stone-200/60 transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Sidebar Header */}
          <div className="flex items-center gap-2.5 px-6 h-16 border-b border-stone-100 flex-shrink-0">
            <div className="w-9 h-9 rounded-lg bg-coffee-700 flex items-center justify-center text-white shadow-sm shadow-coffee-700/10">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-coffee-950 text-sm leading-none">Royall Coffe</h1>
              <p className="text-[10px] text-stone-400 mt-0.5">Management System</p>
            </div>
            <button 
              className="lg:hidden ml-auto text-stone-400 hover:text-stone-700"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Sidebar Navigation */}
          <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
            {filteredItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all-custom ${
                    isActive
                      ? 'bg-coffee-700 text-white shadow-sm shadow-coffee-700/10'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                  }`}
                >
                  <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-stone-400'}`} />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* Sidebar Footer (User Profile & Sign Out) */}
          <div className="p-4 border-t border-stone-100 flex-shrink-0 bg-stone-50/50">
            <div className="flex items-center gap-3 mb-3 px-2">
              <div className="w-8 h-8 rounded-full bg-coffee-100 flex items-center justify-center text-coffee-700 flex-shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-stone-900 truncate">
                  {profile?.fullname}
                </p>
                <p className="text-[10px] text-stone-500 font-medium truncate">
                  {profile && formatRoleName(profile.role)}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-white border border-stone-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-stone-700 rounded-xl font-medium text-xs transition-all-custom shadow-sm"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Top Navbar */}
          <header className="h-16 bg-white border-b border-stone-200/60 flex items-center justify-between px-4 sm:px-6 flex-shrink-0 z-30">
            <div className="flex items-center gap-3 lg:gap-0">
              <button
                className="lg:hidden text-stone-500 hover:text-stone-800 p-1 rounded-lg hover:bg-stone-100 transition-colors"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="hidden sm:block">
                <h2 className="text-sm font-semibold text-stone-500 capitalize">
                  {pathname.split('/').filter(Boolean).slice(1).join(' / ') || 'Dashboard'}
                </h2>
              </div>
            </div>

            {/* Top Navbar actions */}
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-coffee-100 text-coffee-800">
                {profile && formatRoleName(profile.role)}
              </span>
              <div className="h-4 w-px bg-stone-200 hidden sm:block"></div>
              <span className="text-xs text-stone-500 font-medium hidden sm:block">
                {profile?.email}
              </span>
            </div>
          </header>

          {/* Children Pages */}
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
            {children}
          </main>
        </div>
      </div>
    </AuthGuard>
  );
}
