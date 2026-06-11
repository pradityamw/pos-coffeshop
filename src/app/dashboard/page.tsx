'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Order, Product, Table, Category } from '@/types';
import { 
  TrendingUp, 
  DollarSign, 
  ShoppingBag, 
  Coffee, 
  ChevronRight, 
  Clock, 
  AlertCircle,
  Table as TableIcon,
  RefreshCw,
  Sparkles,
  Utensils,
  GlassWater
} from 'lucide-react';
import { toast } from '@/components/ui/toast';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import Link from 'next/link';

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeTopTab, setActiveTopTab] = useState<'drinks' | 'foods'>('drinks');
  const [loading, setLoading] = useState(true);
  const [isDemoData, setIsDemoData] = useState(false);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      // Fetch paid orders
      const { data: oData, error: oError } = await supabase
        .from('orders')
        .select('*, table:tables(*), order_items(*, product:products(*))')
        .order('created_at', { ascending: false });

      if (oError) throw oError;

      // Fetch tables
      const { data: tData, error: tError } = await supabase
        .from('tables')
        .select('*');

      if (tError) throw tError;

      // Fetch products
      const { data: pData, error: pError } = await supabase
        .from('products')
        .select('*');

      if (pError) throw pError;

      // Fetch categories
      const { data: cData, error: cError } = await supabase
        .from('categories')
        .select('*');

      if (cError) throw cError;

      const orderList = (oData || []) as Order[];
      setTables((tData || []) as Table[]);
      setProducts((pData || []) as Product[]);
      setCategories((cData || []) as Category[]);

      if (orderList.length === 0) {
        // Fallback to beautiful demo dataset for presentation
        setIsDemoData(true);
        generateDemoData();
      } else {
        setIsDemoData(false);
        setOrders(orderList);
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memuat analitik dashboard');
    } finally {
      setLoading(false);
    }
  };

  const generateDemoData = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    
    // Create 7 days of mock sales
    const mockOrders: Order[] = [
      {
        id: '1',
        invoice_number: 'INV-260608-4821',
        table_id: 't1',
        customer_name: 'Aditya Pratama',
        subtotal: 78000,
        tax: 7800,
        total: 85800,
        payment_method: 'qris',
        payment_status: 'paid',
        order_status: 'completed',
        created_at: `${todayStr}T10:15:00Z`,
        table: { id: 't1', table_number: 'Meja 1', status: 'occupied', qr_code: 'table-1', created_at: '' }
      },
      {
        id: '2',
        invoice_number: 'INV-260608-9844',
        table_id: 't2',
        customer_name: 'Siti Rahma',
        subtotal: 44000,
        tax: 4400,
        total: 48400,
        payment_method: 'cash',
        payment_status: 'paid',
        order_status: 'completed',
        created_at: `${todayStr}T11:40:00Z`,
        table: { id: 't2', table_number: 'Meja 2', status: 'available', qr_code: 'table-2', created_at: '' }
      },
      {
        id: '3',
        invoice_number: 'INV-260607-1102',
        table_id: 't3',
        customer_name: 'David Wijaya',
        subtotal: 124000,
        tax: 12400,
        total: 136400,
        payment_method: 'transfer',
        payment_status: 'paid',
        order_status: 'completed',
        created_at: new Date(Date.now() - 86400000).toISOString(), // Yesterday
        table: { id: 't3', table_number: 'Meja 3', status: 'available', qr_code: 'table-3', created_at: '' }
      },
      {
        id: '4',
        invoice_number: 'INV-260606-5381',
        table_id: 't1',
        customer_name: 'Amanda',
        subtotal: 92000,
        tax: 9200,
        total: 101200,
        payment_method: 'qris',
        payment_status: 'paid',
        order_status: 'completed',
        created_at: new Date(Date.now() - 172800000).toISOString(),
        table: { id: 't1', table_number: 'Meja 1', status: 'occupied', qr_code: 'table-1', created_at: '' }
      },
      {
        id: '5',
        invoice_number: 'INV-260605-7729',
        table_id: 't4',
        customer_name: 'Rian Hidayat',
        subtotal: 58000,
        tax: 5800,
        total: 63800,
        payment_method: 'cash',
        payment_status: 'paid',
        order_status: 'completed',
        created_at: new Date(Date.now() - 259200000).toISOString(),
        table: { id: 't4', table_number: 'Meja 4', status: 'available', qr_code: 'table-4', created_at: '' }
      }
    ];
    setOrders(mockOrders);
  };

  useEffect(() => {
    loadDashboardData();

    // Setup realtime subscription for orders and tables
    const channel = supabase
      .channel('owner-dashboard-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          loadDashboardData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        () => {
          loadDashboardData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stats aggregations
  const getStats = () => {
    const today = new Date().toISOString().split('T')[0];
    const firstDayOfMonth = new Date();
    firstDayOfMonth.setDate(1);
    const startOfMonth = firstDayOfMonth.toISOString().split('T')[0];

    const salesToday = orders
      .filter((o) => o.created_at.startsWith(today) && o.payment_status === 'paid')
      .reduce((sum, o) => sum + Number(o.total), 0);

    const salesThisMonth = orders
      .filter((o) => o.created_at >= startOfMonth && o.payment_status === 'paid')
      .reduce((sum, o) => sum + Number(o.total), 0);

    const totalOrdersCount = orders.length;

    const occupiedTables = tables.filter((t) => t.status === 'occupied').length;
    const totalTablesCount = tables.length;

    return {
      salesToday: salesToday || (isDemoData ? 134200 : 0),
      salesThisMonth: salesThisMonth || (isDemoData ? 435200 : 0),
      totalOrdersCount: totalOrdersCount || (isDemoData ? 5 : 0),
      occupiedTables: occupiedTables || 2,
      totalTablesCount: totalTablesCount || 10
    };
  };

  const stats = getStats();

  // Recharts Sales Chart formatting
  const getChartData = () => {
    if (isDemoData) {
      return [
        { name: 'Senin', sales: 240000 },
        { name: 'Selasa', sales: 310000 },
        { name: 'Rabu', sales: 290000 },
        { name: 'Kamis', sales: 420000 },
        { name: 'Jumat', sales: 580000 },
        { name: 'Sabtu', sales: 850000 },
        { name: 'Minggu', sales: 920000 },
      ];
    }

    // Group sales by day of week
    const weekdayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const groups: { [key: string]: number } = {};

    orders.forEach((o) => {
      if (o.payment_status !== 'paid') return;
      const dayIndex = new Date(o.created_at).getDay();
      const dayName = weekdayNames[dayIndex];
      groups[dayName] = (groups[dayName] || 0) + Number(o.total);
    });

    return weekdayNames.map((name) => ({
      name,
      sales: groups[name] || 0,
    }));
  };

  const chartData = getChartData();

  // Top Selling Products calculations
  const getTopSellingProducts = (type: 'drink' | 'food') => {
    if (isDemoData) {
      if (type === 'drink') {
        return [
          { name: 'Kopi Susu Gula Aren', qty: 42, category: 'Coffee', price: 24000 },
          { name: 'Iced Americano', qty: 35, category: 'Coffee', price: 22000 },
          { name: 'Matcha Latte', qty: 28, category: 'Tea & Milk', price: 28000 },
        ];
      } else {
        return [
          { name: 'Butter Croissant', qty: 22, category: 'Pastry & Bakery', price: 20000 },
          { name: 'Cinnamon Roll', qty: 15, category: 'Pastry & Bakery', price: 25000 },
          { name: 'Nasi Goreng Kampung', qty: 12, category: 'Main Course', price: 35000 },
        ];
      }
    }

    // Group from actual order items
    const prodMap: { [key: string]: { name: string; qty: number; category: string; price: number } } = {};
    orders.forEach((order) => {
      order.order_items?.forEach((item) => {
        const product = item.product;
        if (!product) return;
        const pId = product.id;
        if (!prodMap[pId]) {
          const cat = categories.find((c) => c.id === product.category_id);
          prodMap[pId] = {
            name: product.name,
            qty: 0,
            category: cat ? cat.name : 'Uncategorized',
            price: Number(product.price),
          };
        }
        prodMap[pId].qty += item.qty;
      });
    });

    const allProducts = Object.values(prodMap);

    if (type === 'drink') {
      return allProducts
        .filter((p) => {
          const name = p.category.toLowerCase();
          return name.includes('coffee') || name.includes('tea') || name.includes('milk') || name.includes('drink') || name.includes('beverage') || name.includes('minuman');
        })
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 3);
    } else {
      return allProducts
        .filter((p) => {
          const name = p.category.toLowerCase();
          return name.includes('pastry') || name.includes('bakery') || name.includes('food') || name.includes('course') || name.includes('snack') || name.includes('camilan') || name.includes('makanan');
        })
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 3);
    }
  };

  const topDrinks = getTopSellingProducts('drink');
  const topFoods = getTopSellingProducts('food');

  const getOrderStatusBadge = (status: string) => {
    switch (status) {
      case 'new':
        return 'bg-rose-50 border-rose-200 text-rose-700';
      case 'preparing':
        return 'bg-amber-50 border-amber-200 text-amber-700';
      case 'ready':
        return 'bg-emerald-50 border-emerald-200 text-emerald-700';
      case 'completed':
        return 'bg-stone-100 border-stone-200 text-stone-600';
      default:
        return 'bg-stone-50 border-stone-200 text-stone-600';
    }
  };

  return (
    <div className="space-y-6">
      {/* Demo Banner */}
      {isDemoData && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3 text-xs text-amber-800 font-bold">
            <Sparkles className="w-5 h-5 text-amber-600 animate-pulse flex-shrink-0" />
            <span>Sistem POS terhubung. Menampilkan data analitik demo visual untuk meninjau interface.</span>
          </div>
          <button
            onClick={loadDashboardData}
            className="flex items-center gap-1.5 py-1 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold shadow-sm transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh
          </button>
        </div>
      )}

      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-coffee-950 flex items-center gap-2">
            <Coffee className="w-6 h-6 text-coffee-700" />
            Ringkasan Operasional
          </h1>
          <p className="text-sm text-stone-500">Analisis bisnis performa coffee shop hari ini.</p>
        </div>

        <button
          onClick={loadDashboardData}
          className="p-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl transition-colors shadow-sm"
          title="Refresh Data"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Sales Today */}
        <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-stone-500 font-bold">PENDAPATAN HARI INI</p>
            <h3 className="text-lg font-black text-stone-900 mt-1">
              Rp {stats.salesToday.toLocaleString('id-ID')}
            </h3>
            <p className="text-[9px] text-stone-400 font-semibold mt-0.5">Penjualan lunas terbayar</p>
          </div>
        </div>

        {/* Sales Month */}
        <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-stone-500 font-bold">PENDAPATAN BULAN INI</p>
            <h3 className="text-lg font-black text-stone-900 mt-1">
              Rp {stats.salesThisMonth.toLocaleString('id-ID')}
            </h3>
            <p className="text-[9px] text-stone-400 font-semibold mt-0.5">Omzet berjalan bulan berjalan</p>
          </div>
        </div>

        {/* Total Orders */}
        <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-stone-500 font-bold">TOTAL TRANSAKSI</p>
            <h3 className="text-lg font-black text-stone-900 mt-1">
              {stats.totalOrdersCount} Pesanan
            </h3>
            <p className="text-[9px] text-stone-400 font-semibold mt-0.5">Total pesanan kasir & meja</p>
          </div>
        </div>

        {/* Tables occupancy */}
        <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <TableIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-stone-500 font-bold">KETERISIAN MEJA</p>
            <h3 className="text-lg font-black text-stone-900 mt-1">
              {stats.occupiedTables} / {stats.totalTablesCount} Meja
            </h3>
            <p className="text-[9px] text-amber-600 font-bold mt-0.5">Status: Terisi (Occupied)</p>
          </div>
        </div>
      </div>

      {/* Main Analytics Row (Recharts Chart & Top products) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue area chart (2/3 width) */}
        <div className="lg:col-span-2 bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-coffee-950 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-coffee-700" />
              Statistik Tren Pendapatan Mingguan
            </h3>
            <span className="text-[10px] text-stone-400 font-semibold">Tersinkronisasi Realtime</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6f4225" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#6f4225" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                <XAxis dataKey="name" style={{ fontSize: 10, fontWeight: 'bold' }} />
                <YAxis style={{ fontSize: 10 }} />
                <Tooltip formatter={(value) => `Rp ${Number(value).toLocaleString('id-ID')}`} />
                <Area type="monotone" dataKey="sales" name="Penjualan" stroke="#6f4225" strokeWidth={2} fillOpacity={1} fill="url(#colorSales)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Best selling products (1/3 width) */}
        <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-coffee-950 flex items-center gap-2">
                <Coffee className="w-4 h-4 text-coffee-700" />
                Menu Terlaris (Best Seller)
              </h3>
            </div>

            {/* Tabs for Drinks vs Foods */}
            <div className="flex border-b border-stone-100 pb-2 mb-3 gap-2">
              <button
                onClick={() => setActiveTopTab('drinks')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTopTab === 'drinks'
                    ? 'bg-coffee-100 text-coffee-800 border border-coffee-200/50 shadow-xs animate-fade-in'
                    : 'text-stone-500 hover:bg-stone-50 hover:text-stone-850'
                }`}
              >
                <GlassWater className="w-3.5 h-3.5" />
                Top Minuman
              </button>
              <button
                onClick={() => setActiveTopTab('foods')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTopTab === 'foods'
                    ? 'bg-coffee-100 text-coffee-800 border border-coffee-200/50 shadow-xs animate-fade-in'
                    : 'text-stone-500 hover:bg-stone-50 hover:text-stone-850'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                Top Makanan
              </button>
            </div>
            
            {activeTopTab === 'drinks' ? (
              topDrinks.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-16">Belum ada transaksi minuman terekam.</p>
              ) : (
                <div className="space-y-3">
                  {topDrinks.map((p, idx) => (
                    <div key={p.name} className="flex items-center justify-between p-2 hover:bg-stone-50 rounded-xl transition-colors">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg bg-coffee-100 text-coffee-800 text-xs font-black flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-coffee-950 truncate max-w-[150px]">{p.name}</h4>
                          <span className="text-[10px] text-stone-400 font-semibold">Rp {p.price.toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                      
                      <span className="text-xs font-extrabold text-stone-700 flex-shrink-0">
                        {p.qty} Porsi
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              topFoods.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-16">Belum ada transaksi makanan terekam.</p>
              ) : (
                <div className="space-y-3">
                  {topFoods.map((p, idx) => (
                    <div key={p.name} className="flex items-center justify-between p-2 hover:bg-stone-50 rounded-xl transition-colors">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg bg-coffee-100 text-coffee-800 text-xs font-black flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-coffee-950 truncate max-w-[150px]">{p.name}</h4>
                          <span className="text-[10px] text-stone-400 font-semibold">Rp {p.price.toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                      
                      <span className="text-xs font-extrabold text-stone-700 flex-shrink-0">
                        {p.qty} Porsi
                      </span>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>

          <Link
            href="/dashboard/products"
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl font-bold text-[10px] transition-colors shadow-xs mt-4"
          >
            Kelola Menu Produk
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Recent Transactions List */}
      <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex justify-between items-center pb-2 border-b border-stone-100">
          <h3 className="font-bold text-coffee-950 text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-coffee-600" />
            Aktivitas Penjualan Terakhir
          </h3>
          
          <Link
            href="/dashboard/pos"
            className="text-xs font-bold text-coffee-700 hover:text-coffee-900 flex items-center gap-1"
          >
            Buka Kasir POS
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto border border-stone-100 rounded-xl">
          <table className="w-full text-left border-collapse text-xs font-medium">
            <thead>
              <tr className="bg-stone-50 text-stone-500 border-b border-stone-100">
                <th className="p-3">Tanggal / Waktu</th>
                <th className="p-3">No Invoice</th>
                <th className="p-3">Nama Pelanggan</th>
                <th className="p-3 text-center">Meja</th>
                <th className="p-3 text-right">Total Tagihan</th>
                <th className="p-3 text-center">Metode Bayar</th>
                <th className="p-3 text-center">Status Masak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              {orders.slice(0, 5).map((order) => (
                <tr key={order.id} className="hover:bg-stone-50/50 transition-colors">
                  <td className="p-3 font-semibold text-stone-400">
                    {new Date(order.created_at).toLocaleString('id-ID')}
                  </td>
                  <td className="p-3 font-bold text-coffee-950">{order.invoice_number}</td>
                  <td className="p-3 font-bold text-stone-800">{order.customer_name || 'Takeaway'}</td>
                  <td className="p-3 text-center font-bold text-stone-600">
                    {order.table ? order.table.table_number : '-'}
                  </td>
                  <td className="p-3 text-right font-black text-coffee-950">
                    Rp {Number(order.total).toLocaleString('id-ID')}
                  </td>
                  <td className="p-3 text-center">
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-600 font-bold uppercase text-[9px]">
                      {order.payment_method || 'cash'}
                    </span>
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2.5 py-0.5 border rounded-full text-[9px] font-bold uppercase ${getOrderStatusBadge(
                      order.order_status
                    )}`}>
                      {order.order_status === 'new' ? 'Baru' : order.order_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
