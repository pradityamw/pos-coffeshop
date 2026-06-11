'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Expense, Order, ExpenseCategory } from '@/types';
import { 
  FileBarChart, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Plus, 
  Trash2, 
  Download, 
  Calendar, 
  FileText,
  PieChart as PieChartIcon,
  RefreshCw,
  X,
  Check
} from 'lucide-react';
import { toast } from '@/components/ui/toast';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  PieChart,
  Cell,
  Pie
} from 'recharts';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const COLORS = ['#A06A42', '#dcbaa2', '#55311b'];

export default function ReportsPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'summary' | 'expenses' | 'export'>('summary');
  
  // Date Range filter
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30); // Last 30 days
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);

  // Expense modal states
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('operational');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [submittingExpense, setSubmittingExpense] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      // Fetch orders paid
      const { data: oData, error: oError } = await supabase
        .from('orders')
        .select('*')
        .eq('payment_status', 'paid')
        .gte('created_at', `${startDate}T00:00:00Z`)
        .lte('created_at', `${endDate}T23:59:59Z`);

      if (oError) throw oError;

      // Fetch expenses
      const { data: eData, error: eError } = await supabase
        .from('expenses')
        .select('*')
        .gte('expense_date', startDate)
        .lte('expense_date', endDate)
        .order('expense_date', { ascending: false });

      if (eError) throw eError;

      setOrders((oData || []) as Order[]);
      setExpenses((eData || []) as Expense[]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memuat data keuangan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  // Financial calculations
  const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total), 0);
  const totalExpense = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const netProfit = totalRevenue - totalExpense;

  const operationalExpense = expenses.filter(e => e.category === 'operational').reduce((s, e) => s + Number(e.amount), 0);
  const ingredientsExpense = expenses.filter(e => e.category === 'ingredients').reduce((s, e) => s + Number(e.amount), 0);
  const salaryExpense = expenses.filter(e => e.category === 'salary').reduce((s, e) => s + Number(e.amount), 0);

  // Recharts: category distribution
  const pieData = [
    { name: 'Operasional', value: operationalExpense },
    { name: 'Bahan Baku', value: ingredientsExpense },
    { name: 'Gaji Karyawan', value: salaryExpense },
  ].filter(item => item.value > 0);

  // Recharts: daily trend grouping
  const getTrendData = () => {
    const trendMap: { [key: string]: { date: string; Penjualan: number; Pengeluaran: number } } = {};
    
    // Fill in last 7 days at least if not many dates, or just collect from data
    orders.forEach(o => {
      const dateKey = new Date(o.created_at).toISOString().split('T')[0];
      if (!trendMap[dateKey]) {
        trendMap[dateKey] = { date: dateKey, Penjualan: 0, Pengeluaran: 0 };
      }
      trendMap[dateKey].Penjualan += Number(o.total);
    });

    expenses.forEach(e => {
      const dateKey = e.expense_date;
      if (!trendMap[dateKey]) {
        trendMap[dateKey] = { date: dateKey, Penjualan: 0, Pengeluaran: 0 };
      }
      trendMap[dateKey].Pengeluaran += Number(e.amount);
    });

    return Object.values(trendMap).sort((a, b) => a.date.localeCompare(b.date));
  };

  const trendData = getTrendData();

  // Save Expense Handler
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount || !expDate) {
      toast.error('Kolom wajib diisi');
      return;
    }

    const amount = Number(expAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('Jumlah pengeluaran tidak valid');
      return;
    }

    setSubmittingExpense(true);
    try {
      const { error } = await supabase
        .from('expenses')
        .insert({
          title: expTitle.trim(),
          amount,
          category: expCategory,
          expense_date: expDate
        });

      if (error) throw error;
      toast.success('Pengeluaran berhasil dicatat');
      
      setExpTitle('');
      setExpAmount('');
      setIsExpenseModalOpen(false);
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mencatat pengeluaran');
    } finally {
      setSubmittingExpense(false);
    }
  };

  // Delete Expense Handler
  const handleDeleteExpense = async (id: string, title: string) => {
    if (!confirm(`Hapus log pengeluaran "${title}"?`)) return;

    try {
      const { error } = await supabase.from('expenses').delete().eq('id', id);
      if (error) throw error;
      toast.info('Catatan pengeluaran telah dihapus');
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal menghapus pengeluaran');
    }
  };

  // 1. Export Excel function
  const handleExportExcel = (type: 'sales' | 'finance') => {
    try {
      if (type === 'sales') {
        const salesData = orders.map((o, index) => ({
          'No': index + 1,
          'No Invoice': o.invoice_number,
          'Tanggal': o.created_at ? new Date(o.created_at).toLocaleDateString('id-ID') : '-',
          'Nama Customer': o.customer_name || 'Kasir',
          'Subtotal (Rp)': Number(o.subtotal),
          'Pajak (Rp)': Number(o.tax),
          'Total (Rp)': Number(o.total),
          'Pembayaran': o.payment_method || '-',
        }));

        const worksheet = XLSX.utils.json_to_sheet(salesData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Laporan Penjualan');
        XLSX.writeFile(workbook, `Laporan_Penjualan_${startDate}_${endDate}.xlsx`);
        toast.success('Excel Penjualan berhasil diunduh!');
      } else {
        const financeData = [
          { 'Item Laporan': 'TOTAL REVENUE (Pemasukan)', 'Jumlah (Rp)': totalRevenue },
          { 'Item Laporan': 'TOTAL EXPENSE (Pengeluaran)', 'Jumlah (Rp)': totalExpense },
          { 'Item Laporan': 'NET PROFIT (Laba Bersih)', 'Jumlah (Rp)': netProfit },
          { 'Item Laporan': '', 'Jumlah (Rp)': '' },
          { 'Item Laporan': 'PENGELUARAN OPERASIONAL', 'Jumlah (Rp)': operationalExpense },
          { 'Item Laporan': 'PENGELUARAN BAHAN BAKU', 'Jumlah (Rp)': ingredientsExpense },
          { 'Item Laporan': 'PENGELUARAN GAJI', 'Jumlah (Rp)': salaryExpense },
        ];

        const worksheet = XLSX.utils.json_to_sheet(financeData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Pernyataan Keuangan');
        XLSX.writeFile(workbook, `Laporan_Keuangan_PL_${startDate}_${endDate}.xlsx`);
        toast.success('Excel Laporan Keuangan berhasil diunduh!');
      }
    } catch (e) {
      console.error(e);
      toast.error('Gagal mengekspor Excel');
    }
  };

  // 2. Export PDF function
  const handleExportPdf = (type: 'sales' | 'finance') => {
    try {
      const doc = new jsPDF();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      
      if (type === 'sales') {
        doc.text('LAPORAN PENJUALAN COFFEE SHOP', 14, 20);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`Periode: ${startDate} s/d ${endDate}`, 14, 26);
        doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 14, 31);
        
        const headers = ['No', 'Invoice', 'Tanggal', 'Pelanggan', 'Subtotal', 'Pajak', 'Total', 'Payment'];
        const rows = orders.map((o, idx) => [
          idx + 1,
          o.invoice_number,
          o.created_at ? new Date(o.created_at).toLocaleDateString('id-ID') : '-',
          o.customer_name || 'POS Pelanggan',
          `Rp ${Number(o.subtotal).toLocaleString('id-ID')}`,
          `Rp ${Number(o.tax).toLocaleString('id-ID')}`,
          `Rp ${Number(o.total).toLocaleString('id-ID')}`,
          o.payment_method || 'cash'
        ]);

        autoTable(doc, {
          head: [headers],
          body: rows,
          startY: 38,
          theme: 'grid',
          headStyles: { fillColor: [111, 66, 37] }, // Coffee theme hex #6f4225
          styles: { fontSize: 8 },
        });

        const finalY = (doc as any).lastAutoTable?.finalY || 45;
        doc.setFont('helvetica', 'bold');
        doc.text(`TOTAL REVENUE: Rp ${totalRevenue.toLocaleString('id-ID')}`, 14, finalY + 15);

        doc.save(`Laporan_Penjualan_${startDate}_to_${endDate}.pdf`);
      } else {
        doc.text('LAPORAN LABA RUGI (FINANCIAL STATEMENTS)', 14, 20);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`Periode Laporan: ${startDate} s/d ${endDate}`, 14, 26);
        doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 14, 31);

        const headers = ['Item Laporan Keuangan', 'Jumlah (Rupiah)'];
        const rows = [
          ['Total Pendapatan (Penjualan Kopi/Makanan)', `Rp ${totalRevenue.toLocaleString('id-ID')}`],
          ['Total Pengeluaran Logistik & Operasional', `-Rp ${totalExpense.toLocaleString('id-ID')}`],
          ['LABA BERSIH (Net Profit)', `Rp ${netProfit.toLocaleString('id-ID')}`],
          ['', ''],
          ['Rincian Pengeluaran Operasional', `Rp ${operationalExpense.toLocaleString('id-ID')}`],
          ['Rincian Pengeluaran Bahan Baku', `Rp ${ingredientsExpense.toLocaleString('id-ID')}`],
          ['Rincian Pengeluaran Gaji', `Rp ${salaryExpense.toLocaleString('id-ID')}`]
        ];

        autoTable(doc, {
          head: [headers],
          body: rows,
          startY: 38,
          theme: 'grid',
          headStyles: { fillColor: [111, 66, 37] },
          styles: { fontSize: 9 },
        });

        doc.save(`Laporan_Keuangan_Laba_Rugi_${startDate}_to_${endDate}.pdf`);
      }
      toast.success('PDF Laporan berhasil diunduh!');
    } catch (e) {
      console.error(e);
      toast.error('Gagal mengekspor PDF');
    }
  };

  const formatCategoryName = (cat: ExpenseCategory) => {
    if (cat === 'operational') return 'Operasional';
    if (cat === 'ingredients') return 'Bahan Baku';
    if (cat === 'salary') return 'Gaji Karyawan';
    return cat;
  };

  return (
    <div className="space-y-6">
      {/* Header and Filter */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-coffee-950 flex items-center gap-2">
            <FileBarChart className="w-6 h-6 text-coffee-700" />
            Laporan Keuangan & Ekspor
          </h1>
          <p className="text-sm text-stone-500">Pantau omzet penjualan, catatan biaya operasional, dan profit bersih.</p>
        </div>

        {/* Date Filters */}
        <div className="flex flex-wrap items-center gap-3 bg-white p-3 border border-stone-200/60 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-stone-600">
            <Calendar className="w-4 h-4 text-coffee-600" />
            <span>Periode:</span>
          </div>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2 py-1 border border-stone-200 rounded-lg text-xs font-medium focus:outline-none focus:border-coffee-500"
          />
          <span className="text-xs text-stone-400 font-bold">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2 py-1 border border-stone-200 rounded-lg text-xs font-medium focus:outline-none focus:border-coffee-500"
          />
          <button
            onClick={loadData}
            className="p-1.5 hover:bg-stone-50 text-stone-500 rounded-lg border border-stone-200"
            title="Refresh Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-stone-200 gap-1">
        <button
          onClick={() => setActiveTab('summary')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all ${
            activeTab === 'summary'
              ? 'border-coffee-700 text-coffee-950'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Ringkasan & Analitik
        </button>
        <button
          onClick={() => setActiveTab('expenses')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all ${
            activeTab === 'expenses'
              ? 'border-coffee-700 text-coffee-950'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Log Pengeluaran ({expenses.length})
        </button>
        <button
          onClick={() => setActiveTab('export')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all ${
            activeTab === 'export'
              ? 'border-coffee-700 text-coffee-950'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Ekspor PDF / Excel
        </button>
      </div>

      {/* TAB CONTENT: Ringkasan & Grafik */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Revenue card */}
            <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-stone-500 font-bold">OMZET PENJUALAN</p>
                <h3 className="text-xl font-black text-stone-900 mt-1">
                  Rp {totalRevenue.toLocaleString('id-ID')}
                </h3>
                <p className="text-[10px] text-stone-400 mt-0.5">{orders.length} Transaksi sukses</p>
              </div>
            </div>

            {/* Expense card */}
            <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                <TrendingDown className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-stone-500 font-bold">PENGELUARAN</p>
                <h3 className="text-xl font-black text-stone-900 mt-1">
                  Rp {totalExpense.toLocaleString('id-ID')}
                </h3>
                <p className="text-[10px] text-stone-400 mt-0.5">{expenses.length} Catatan log</p>
              </div>
            </div>

            {/* Profit card */}
            <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-coffee-100 text-coffee-800 flex items-center justify-center">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-stone-500 font-bold">LABA BERSIH (PROFIT)</p>
                <h3 className={`text-xl font-black mt-1 ${netProfit >= 0 ? 'text-coffee-700' : 'text-red-600'}`}>
                  Rp {netProfit.toLocaleString('id-ID')}
                </h3>
                <p className="text-[10px] text-stone-400 mt-0.5">Penjualan dikurangi biaya</p>
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Sales vs Expenses Trend (2/3 width) */}
            <div className="lg:col-span-2 bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-coffee-950 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-coffee-700" />
                Tren Pemasukan vs Pengeluaran Harian
              </h3>
              <div className="h-72 w-full">
                {trendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-stone-400 text-xs">Tidak ada data tren untuk divisualisasikan.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                      <XAxis dataKey="date" tickFormatter={(v) => v.split('-').slice(1).join('/')} style={{ fontSize: 10 }} />
                      <YAxis style={{ fontSize: 10 }} />
                      <Tooltip formatter={(value) => `Rp ${Number(value).toLocaleString('id-ID')}`} />
                      <Legend wrapperStyle={{ fontSize: 11, fontWeight: 'bold' }} />
                      <Bar dataKey="Penjualan" fill="#6f4225" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Pengeluaran" fill="#dcbaa2" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Expense breakdown Pie Chart (1/3 width) */}
            <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-coffee-950 flex items-center gap-2 mb-4">
                  <PieChartIcon className="w-4 h-4 text-coffee-700" />
                  Alokasi Pengeluaran
                </h3>
                
                <div className="h-44 w-full relative flex items-center justify-center">
                  {pieData.length === 0 ? (
                    <div className="text-stone-400 text-xs">Belum ada pengeluaran dicatat.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={70}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => `Rp ${Number(value).toLocaleString('id-ID')}`} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Pie Legends */}
              {pieData.length > 0 && (
                <div className="space-y-2 pt-4 border-t border-stone-100 text-xs font-semibold text-stone-600">
                  {pieData.map((item, idx) => (
                    <div key={item.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }}></span>
                        <span>{item.name}</span>
                      </div>
                      <span className="font-bold text-coffee-950">Rp {item.value.toLocaleString('id-ID')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: Log Pengeluaran */}
      {activeTab === 'expenses' && (
        <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-stone-100">
            <h3 className="font-bold text-coffee-950 text-sm">Daftar Pengeluaran Operasional</h3>
            <button
              onClick={() => {
                setExpTitle('');
                setExpAmount('');
                setExpDate(new Date().toISOString().split('T')[0]);
                setIsExpenseModalOpen(true);
              }}
              className="flex items-center gap-1.5 py-1.5 px-3 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Catat Biaya
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-medium">
              <thead>
                <tr className="bg-stone-50 text-stone-500 border-b border-stone-100">
                  <th className="p-3">Tanggal</th>
                  <th className="p-3">Keterangan Pengeluaran</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3 text-right">Jumlah Biaya</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-700">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-stone-400">
                      Tidak ada catatan pengeluaran dalam periode terpilih.
                    </td>
                  </tr>
                ) : (
                  expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-stone-50/50 transition-colors">
                      <td className="p-3 font-semibold text-stone-900">
                        {new Date(exp.expense_date).toLocaleDateString('id-ID')}
                      </td>
                      <td className="p-3 font-bold text-coffee-950">{exp.title}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-100 font-bold text-[10px]">
                          {formatCategoryName(exp.category)}
                        </span>
                      </td>
                      <td className="p-3 text-right font-black text-red-600">
                        Rp {Number(exp.amount).toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => handleDeleteExpense(exp.id, exp.title)}
                          className="p-1 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                          title="Hapus Log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: Ekspor Laporan */}
      {activeTab === 'export' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Export Sales Card */}
          <div className="bg-white border border-stone-200/60 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="w-10 h-10 rounded-xl bg-coffee-100 text-coffee-800 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-coffee-950 text-base">Ekspor Laporan Penjualan (Sales)</h3>
              <p className="text-xs text-stone-400 mt-1">Mengunduh riwayat detail transaksi omzet penjualan kasir & QR ordering.</p>
            </div>
            
            <div className="pt-4 flex gap-3 border-t border-stone-100">
              <button
                onClick={() => handleExportExcel('sales')}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-white border border-stone-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 text-stone-700 rounded-xl font-bold text-xs shadow-sm transition-all"
              >
                <Download className="w-4 h-4" />
                Format Excel (.xlsx)
              </button>
              
              <button
                onClick={() => handleExportPdf('sales')}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-xs shadow-sm transition-all"
              >
                <FileText className="w-4 h-4" />
                Format PDF (.pdf)
              </button>
            </div>
          </div>

          {/* Export Laba Rugi Finance Card */}
          <div className="bg-white border border-stone-200/60 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="w-10 h-10 rounded-xl bg-coffee-100 text-coffee-800 flex items-center justify-center">
              <FileBarChart className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-coffee-950 text-base">Ekspor Laporan Keuangan (Laba Rugi)</h3>
              <p className="text-xs text-stone-400 mt-1">Mengunduh berkas performa bisnis, membandingkan omzet dengan biaya belanja dapur.</p>
            </div>

            <div className="pt-4 flex gap-3 border-t border-stone-100">
              <button
                onClick={() => handleExportExcel('finance')}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-white border border-stone-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 text-stone-700 rounded-xl font-bold text-xs shadow-sm transition-all"
              >
                <Download className="w-4 h-4" />
                Format Excel (.xlsx)
              </button>

              <button
                onClick={() => handleExportPdf('finance')}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-xs shadow-sm transition-all"
              >
                <FileText className="w-4 h-4" />
                Format PDF (.pdf)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECORD EXPENSE MODAL */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => setIsExpenseModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">Catat Pengeluaran Keuangan</h3>
              <p className="text-xs text-stone-400 mt-0.5">Catat biaya keluar untuk mengkalkulasi laba bersih secara akurat.</p>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-4">
              {/* Title Description */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Keterangan Pengeluaran <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Belanja Biji Kopi Arabika, Bayar Listrik"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Amount */}
                <div>
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Jumlah Nominal (Rp) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="350000"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>

                {/* Expense Date */}
                <div>
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Tanggal Pengeluaran <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>
              </div>

              {/* Category */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Kategori Pengeluaran
                </label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 appearance-none font-bold text-stone-700"
                >
                  <option value="operational">Operasional / Listrik / Sewa</option>
                  <option value="ingredients">Bahan Baku (Kopi/Susu/Camilan)</option>
                  <option value="salary">Gaji Karyawan (Staff Barista)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingExpense}
                  className="px-4 py-1.5 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm disabled:cursor-not-allowed"
                >
                  {submittingExpense ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Catat Pengeluaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
