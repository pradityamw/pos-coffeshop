'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Table, Order, PaymentMethod } from '@/types';
import { 
  Bell, 
  DollarSign, 
  Check, 
  CheckCircle, 
  Clock, 
  RefreshCw, 
  AlertCircle, 
  Coffee,
  Printer,
  X
} from 'lucide-react';
import { toast } from '@/components/ui/toast';

export default function WaiterDashboardPage() {
  const [tables, setTables] = useState<Table[]>([]);
  const [pendingOrders, setPendingOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activePrintOrder, setActivePrintOrder] = useState<Order | null>(null);
  const [sessionHistory, setSessionHistory] = useState<{
    type: 'call_cleared' | 'payment_confirmed';
    tableName: string;
    time: string;
    invoice?: string;
    total?: number;
    customerName?: string | null;
    paymentMethod?: string;
    items?: { qty: number; name: string; notes?: string }[];
  }[]>([]);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);

  const handlePrintReceipt = (order: Order) => {
    setActivePrintOrder(order);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // Sound chime for new calls/orders
  const playAlertSound = (freq = 660, duration = 0.15) => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.setValueAtTime(freq * 1.5, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {
      console.warn(e);
    }
  };

  const loadWaiterData = async () => {
    setLoading(true);
    try {
      // 1. Fetch tables
      const { data: tData, error: tError } = await supabase
        .from('tables')
        .select('*');

      if (tError) throw tError;

      const sortedTables = (tData || []).sort((a, b) => {
        return a.table_number.localeCompare(b.table_number, undefined, { numeric: true });
      });

      // 2. Fetch pending orders (unpaid & not continued to kitchen)
      const { data: oData, error: oError } = await supabase
        .from('orders')
        .select('*, table:tables(*), order_items(*, product:products(*))')
        .eq('is_continued', false)
        .order('created_at', { ascending: false });

      if (oError) throw oError;

      setTables(sortedTables as Table[]);

      setPendingOrders((oData || []) as Order[]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memuat data pelayan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWaiterData();

    // 1. Realtime tables listener
    const tablesChannel = supabase
      .channel('waiter-tables-channel')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tables' },
        (payload) => {
          const updatedTable = payload.new as Table;
          setTables((prev) => {
            const index = prev.findIndex((t) => t.id === updatedTable.id);
            if (index > -1) {
              const oldTable = prev[index];
              if (!oldTable.calling_waiter && updatedTable.calling_waiter) {
                // New call waiter trigger
                playAlertSound(784, 0.25);
                toast.info(`🔔 ${updatedTable.table_number} memanggil pelayan!`);
              }
              const newTables = [...prev];
              newTables[index] = updatedTable;
              return newTables;
            }
            return prev;
          });
        }
      )
      .subscribe();

    // 2. Realtime orders listener
    const ordersChannel = supabase
      .channel('waiter-orders-channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        async () => {
          // Re-fetch all pending orders to keep sync simple and stable
          const { data } = await supabase
            .from('orders')
            .select('*, table:tables(*), order_items(*, product:products(*))')
            .eq('is_continued', false)
            .order('created_at', { ascending: false });
          
          if (data) {
            setPendingOrders((prev) => {
              if (data.length > prev.length) {
                // New pending order created
                playAlertSound(523, 0.3);
                toast.success('Ada pesanan meja baru masuk!');
              }
              return data as Order[];
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(tablesChannel);
      supabase.removeChannel(ordersChannel);
    };
  }, []);

  const handleClearCall = async (tableId: string) => {
    try {
      const table = tables.find((t) => t.id === tableId);
      const tableName = table ? table.table_number : 'Meja';

      const { error } = await supabase
        .from('tables')
        .update({ calling_waiter: false })
        .eq('id', tableId);

      if (error) throw error;
      toast.success('Panggilan pelayan diselesaikan');
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? { ...t, calling_waiter: false } : t))
      );

      // Add to session history
      setSessionHistory((prev) => [
        {
          type: 'call_cleared',
          tableName,
          time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        },
        ...prev
      ]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal me-reset panggilan');
    }
  };

  const handleConfirmPayment = async (orderId: string, currentMethod: PaymentMethod | null) => {
    const method = currentMethod || 'cash';
    try {
      const order = pendingOrders.find((o) => o.id === orderId);
      const tableName = order?.table ? order.table.table_number : 'Takeaway/Meja QR';
      const invoice = order?.invoice_number;
      const total = Number(order?.total || 0);

      const { error } = await supabase
        .from('orders')
        .update({
          payment_status: 'paid',
          payment_method: method,
          is_continued: true // This will send it directly to the kitchen display!
        })
        .eq('id', orderId);

      if (error) throw error;

      toast.success('Pembayaran terkonfirmasi! Pesanan diteruskan ke dapur.');
      setPendingOrders((prev) => prev.filter((o) => o.id !== orderId));
      playAlertSound(880, 0.2);

      const itemsList = order?.order_items?.map(item => ({
        qty: item.qty,
        name: item.product?.name || 'Produk',
        notes: item.notes || undefined
      })) || [];

      // Add to session history
      setSessionHistory((prev) => [
        {
          type: 'payment_confirmed',
          tableName,
          time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          invoice,
          total,
          customerName: order?.customer_name || undefined,
          paymentMethod: method,
          items: itemsList
        },
        ...prev
      ]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mengonfirmasi pembayaran');
    }
  };

  const handleUpdatePaymentMethod = async (orderId: string, method: PaymentMethod) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ payment_method: method })
        .eq('id', orderId);

      if (error) throw error;
      setPendingOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, payment_method: method } : o))
      );
      toast.success('Metode pembayaran diperbarui');
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memperbarui metode pembayaran');
    }
  };

  const formatTimeDifference = (createdAtStr: string) => {
    const diffMs = new Date().getTime() - new Date(createdAtStr).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins <= 0) return 'Baru saja';
    return `${diffMins} menit lalu`;
  };

  const callingTables = tables.filter((t) => t.calling_waiter);

  return (
    <div className="space-y-6 max-h-[calc(100vh-7rem)] overflow-hidden flex flex-col">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0 no-print">
        <div>
          <h1 className="text-2xl font-bold text-coffee-950 flex items-center gap-2">
            <Bell className="w-6 h-6 text-coffee-700" />
            Dashboard Pelayan (Waiter Display)
          </h1>
          <p className="text-sm text-stone-500">Pantau panggilan meja aktif dan selesaikan transaksi pembayaran pelanggan.</p>
        </div>

        <button
          onClick={loadWaiterData}
          className="p-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl transition-colors shadow-sm cursor-pointer self-start sm:self-auto"
          title="Refresh Data"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="py-24 text-center flex-1 flex flex-col items-center justify-center no-print">
          <span className="inline-block w-8 h-8 border-4 border-coffee-200 border-t-coffee-700 rounded-full animate-spin"></span>
          <p className="text-xs text-stone-400 font-bold mt-2">Menghubungkan layanan pelayan...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-0 no-print">
          
          {/* COLUMN 1: Active Table Calls and History (4/12 width) */}
          <div className="lg:col-span-4 flex flex-col gap-6 h-full overflow-hidden">
            {/* Active Calls Card */}
            <div className="flex-1 bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex flex-col min-h-0 overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100 flex-shrink-0">
                <h3 className="font-extrabold text-sm text-coffee-950 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-500" />
                  Panggilan Pelayan ({callingTables.length})
                </h3>
                {callingTables.length > 0 && (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping"></span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto pt-4 space-y-4">
                {callingTables.length === 0 ? (
                  <div className="text-center py-12 text-stone-400 font-medium text-xs space-y-2">
                    <Coffee className="w-8 h-8 text-stone-300 mx-auto stroke-[1.5]" />
                    <p>Tidak ada panggilan meja aktif.</p>
                  </div>
                ) : (
                  callingTables.map((t) => (
                    <div 
                      key={t.id}
                      className="border-2 border-amber-400 bg-amber-50/10 rounded-xl p-4 flex items-center justify-between shadow-sm animate-pulse"
                    >
                      <div>
                        <h4 className="font-extrabold text-coffee-950 text-sm">{t.table_number}</h4>
                        <p className="text-[10px] text-amber-600 font-bold mt-0.5">Meminta Bantuan / Transaksi</p>
                      </div>

                      <button
                        onClick={() => handleClearCall(t.id)}
                        className="py-1.5 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      >
                        Selesai
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Waiter History Card */}
            <div className="flex-1 bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex flex-col min-h-0 overflow-hidden">
              <h3 className="font-extrabold text-sm text-coffee-950 flex items-center gap-2 pb-3 border-b border-stone-100 flex-shrink-0">
                <Clock className="w-4 h-4 text-stone-600" />
                Riwayat Bantuan Selesai
              </h3>
              <div className="flex-1 overflow-y-auto pt-4 space-y-3">
                {sessionHistory.length === 0 ? (
                  <p className="text-xs text-stone-400 text-center py-12">Belum ada bantuan diselesaikan pada sesi ini.</p>
                ) : (
                  sessionHistory.map((item, idx) => (
                    <div 
                      key={idx} 
                      onClick={() => setSelectedHistoryItem(item)}
                      className="border border-stone-200 rounded-xl p-3 bg-stone-50/20 text-xs space-y-1 hover:border-coffee-300 hover:bg-stone-50/50 transition-all cursor-pointer"
                      title="Klik untuk detail bantuan"
                    >
                      <div className="flex justify-between font-bold">
                        <span className={item.type === 'call_cleared' ? 'text-amber-700' : 'text-emerald-700'}>
                          {item.type === 'call_cleared' ? '🔔 Panggilan Selesai' : '💵 Pembayaran Sukses'}
                        </span>
                        <span className="text-stone-400 font-semibold">{item.time}</span>
                      </div>
                      <p className="font-extrabold text-stone-900">{item.tableName}</p>
                      {item.invoice && (
                        <p className="text-[10px] text-stone-500 font-semibold font-mono">Inv: {item.invoice}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* COLUMN 2: Unpaid Table Orders (8/12 width) */}
          <div className="lg:col-span-8 bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex flex-col h-full overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 flex-shrink-0">
              <h3 className="font-extrabold text-sm text-coffee-950 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                Konfirmasi Pembayaran ({pendingOrders.length})
              </h3>
              <span className="text-[10px] font-bold text-stone-450">Konfirmasi QR / Cash Sebelum Masuk KDS</span>
            </div>

            <div className="flex-1 overflow-y-auto pt-4 space-y-4 pr-1">
              {pendingOrders.length === 0 ? (
                <div className="text-center py-28 text-stone-400 font-medium text-xs space-y-2">
                  <CheckCircle className="w-8 h-8 text-stone-300 mx-auto stroke-[1.5]" />
                  <p>Semua pesanan telah terbayar & dikirim ke dapur.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingOrders.map((order) => (
                    <div 
                      key={order.id} 
                      className="border border-stone-200 rounded-xl p-4 flex flex-col justify-between hover:border-coffee-300 transition-colors bg-stone-50/20"
                    >
                      <div className="space-y-3">
                        {/* Order Header */}
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-extrabold text-coffee-950 text-xs">
                              {order.table ? order.table.table_number : 'Takeaway/Meja QR'}
                            </h4>
                            <p className="text-[10px] text-stone-400 font-semibold">{order.invoice_number}</p>
                          </div>
                          
                          <div className="flex items-center gap-1 text-[10px] text-stone-500 font-bold">
                            <Clock className="w-3.5 h-3.5 text-coffee-600" />
                            {formatTimeDifference(order.created_at)}
                          </div>
                        </div>

                        {/* Customer Info */}
                        <p className="text-xs font-semibold text-stone-600">
                          Nama: <span className="font-extrabold text-stone-900">{order.customer_name || '-'}</span>
                        </p>

                        {/* Items list */}
                        <div className="border-t border-stone-100/70 pt-2 space-y-1.5">
                          {order.order_items?.map((item) => (
                            <div key={item.id} className="text-xs">
                              <div className="flex justify-between font-semibold">
                                <span className="text-stone-850 truncate max-w-[150px]">
                                  {item.qty}x {item.product?.name || 'Produk dihapus'}
                                </span>
                                <span className="text-stone-500">
                                  Rp {(item.price * item.qty).toLocaleString('id-ID')}
                                </span>
                              </div>
                              {item.notes && (
                                <p className="text-[9px] text-rose-600 font-medium pl-4">
                                  * Catatan: {item.notes}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Sum details */}
                        <div className="border-t border-stone-250 border-dashed pt-2 flex items-center justify-between text-xs font-extrabold text-coffee-950">
                          <span>Total Tagihan:</span>
                          <span>Rp {Number(order.total).toLocaleString('id-ID')}</span>
                        </div>
                      </div>

                      {/* Payment Action Selector */}
                      <div className="mt-4 pt-3 border-t border-stone-100 space-y-3">
                        <div>
                          <label className="block text-[9px] font-bold text-stone-550 uppercase tracking-wider mb-1.5">
                            Pilih Metode Pembayaran
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['cash', 'qris', 'transfer'] as PaymentMethod[]).map((method) => (
                              <button
                                key={method}
                                type="button"
                                onClick={() => handleUpdatePaymentMethod(order.id, method)}
                                className={`py-1 px-1 border rounded-lg text-[9px] font-bold capitalize transition-all cursor-pointer ${
                                  order.payment_method === method
                                    ? 'bg-coffee-700 text-white border-coffee-700 shadow-sm'
                                    : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                                }`}
                              >
                                {method === 'cash' ? 'Cash' : method}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Action Buttons Row */}
                        <div className="flex gap-2">
                          <button
                            onClick={() => handlePrintReceipt(order)}
                            className="py-2 px-3 bg-white border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-lg text-xs font-bold flex items-center justify-center gap-1 shadow-sm transition-colors cursor-pointer"
                            title="Cetak Struk"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          
                          <button
                            onClick={() => handleConfirmPayment(order.id, order.payment_method)}
                            className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                          >
                            <Check className="w-4 h-4 stroke-[2.5]" />
                            Bayar & Kirim ke Dapur
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* WAITER HISTORY DETAIL MODAL */}
      {selectedHistoryItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4 no-print animate-fade-in">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => setSelectedHistoryItem(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">Detail Bantuan Selesai</h3>
              <p className="text-xs text-stone-400 mt-0.5">Informasi lengkap mengenai penanganan meja.</p>
            </div>

            <div className="space-y-4 text-xs text-left">
              <div className="bg-stone-50 rounded-xl p-4 border border-stone-200/50 space-y-2.5">
                <div className="flex justify-between font-semibold text-stone-600">
                  <span>Jenis Aktivitas:</span>
                  <span className={`font-bold uppercase ${selectedHistoryItem.type === 'call_cleared' ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {selectedHistoryItem.type === 'call_cleared' ? '🔔 Panggilan Meja' : '💵 Konfirmasi Pembayaran'}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-stone-600">
                  <span>Nama Meja:</span>
                  <span className="font-bold text-stone-900">{selectedHistoryItem.tableName}</span>
                </div>
                <div className="flex justify-between font-semibold text-stone-600">
                  <span>Waktu Selesai:</span>
                  <span className="font-bold text-stone-900">{selectedHistoryItem.time}</span>
                </div>
                {selectedHistoryItem.invoice && (
                  <>
                    <div className="flex justify-between font-semibold text-stone-600">
                      <span>No. Invoice:</span>
                      <span className="font-bold text-stone-900 font-mono">{selectedHistoryItem.invoice}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-stone-600">
                      <span>Customer:</span>
                      <span className="font-bold text-stone-900">{selectedHistoryItem.customerName || '-'}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-stone-600">
                      <span>Metode Pembayaran:</span>
                      <span className="font-bold text-stone-900 capitalize">{selectedHistoryItem.paymentMethod}</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-coffee-950 pt-2 border-t border-dashed border-stone-200">
                      <span>Total Transaksi:</span>
                      <span>Rp {selectedHistoryItem.total?.toLocaleString('id-ID')}</span>
                    </div>
                  </>
                )}
              </div>

              {selectedHistoryItem.items && selectedHistoryItem.items.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-stone-750 uppercase tracking-wider text-[10px]">Daftar Item Menu</h4>
                  <div className="border border-stone-150 rounded-xl p-3 bg-white divide-y divide-stone-100 max-h-48 overflow-y-auto">
                    {selectedHistoryItem.items.map((it: any, i: number) => (
                      <div key={i} className="py-2 first:pt-0 last:pb-0 flex flex-col gap-0.5">
                        <div className="flex justify-between font-semibold text-stone-800">
                          <span>{it.name}</span>
                          <span className="text-stone-500 font-bold">x{it.qty}</span>
                        </div>
                        {it.notes && (
                          <span className="text-[10px] text-rose-600 font-medium">* Catatan: {it.notes}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-stone-100 flex justify-end">
              <button
                onClick={() => setSelectedHistoryItem(null)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-750 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden printable thermal receipt template (Renders only on window.print()) */}
      {activePrintOrder && (
        <div id="thermal-receipt" className="print-only">
          <div style={{ textAlign: 'center', marginBottom: '15px' }}>
            <h2 style={{ margin: '0', fontSize: '16px', fontWeight: 'bold' }}>ESPRESSOFLOW COFFEE</h2>
            <p style={{ margin: '2px 0 0 0', fontSize: '10px' }}>Jl. Kopi Harum No. 45, Bandung</p>
            <p style={{ margin: '2px 0 0 0', fontSize: '9px' }}>Telp: 0812-3456-7890</p>
          </div>

          <div style={{ fontSize: '10px', margin: '10px 0', borderBottom: '1px dashed #000', paddingBottom: '5px' }}>
            <div>Inv: {activePrintOrder.invoice_number}</div>
            <div>Tgl: {new Date(activePrintOrder.created_at).toLocaleString('id-ID')}</div>
            <div>Pelayan: Staff Waiter</div>
            <div>Meja: {activePrintOrder.table ? activePrintOrder.table.table_number : 'QR/Takeaway'}</div>
            <div>Nama: {activePrintOrder.customer_name || 'Pelanggan'}</div>
          </div>

          {/* Receipt Items list */}
          <div style={{ fontSize: '10px', borderBottom: '1px dashed #000', paddingBottom: '5px' }}>
            {activePrintOrder.order_items?.map((item) => (
              <div key={item.id} style={{ marginBottom: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                  <span>{item.product?.name || 'Produk'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#333' }}>
                  <span>{item.qty} x Rp {Number(item.price).toLocaleString('id-ID')}</span>
                  <span>Rp {(item.price * item.qty).toLocaleString('id-ID')}</span>
                </div>
                {item.notes && (
                  <div style={{ fontSize: '8px', fontStyle: 'italic', paddingLeft: '5px' }}>
                    * Catatan: {item.notes}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Receipt Sums */}
          <div style={{ fontSize: '10px', marginTop: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
              <span>Subtotal:</span>
              <span>Rp {Number(activePrintOrder.subtotal).toLocaleString('id-ID')}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
              <span>Pajak (10%):</span>
              <span>Rp {Number(activePrintOrder.tax).toLocaleString('id-ID')}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '12px', marginTop: '5px', paddingTop: '5px', borderTop: '1px dashed #000' }}>
              <span>Total:</span>
              <span>Rp {Number(activePrintOrder.total).toLocaleString('id-ID')}</span>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '9px' }}>
            <p style={{ margin: '0' }}>Terima Kasih atas Kunjungan Anda</p>
            <p style={{ margin: '2px 0 0 0' }}>EspressoFlow - Menu & Self Ordering</p>
          </div>
        </div>
      )}
    </div>
  );
}
