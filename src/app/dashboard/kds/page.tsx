'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Order, OrderStatus } from '@/types';
import { ChefHat, Clock, AlertTriangle, Check, RefreshCw, XCircle, X } from 'lucide-react';
import { toast } from '@/components/ui/toast';

export default function KdsPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'active' | 'completed'>('active');
  const [completedHistory, setCompletedHistory] = useState<{
    id: string;
    invoiceNumber: string;
    tableName: string;
    items: string[];
    time: string;
  }[]>([]);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);

  const playChime = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5 (pleasant chime start)
      osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.12); // A5 (pleasant chime end)
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {
      console.warn('Web Audio API blocked or not supported yet.', e);
    }
  };

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const statuses = filter === 'active' 
        ? ['new', 'preparing', 'ready'] 
        : ['completed', 'cancelled'];

      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          table:tables(*),
          order_items(*, product:products(*))
        `)
        .in('order_status', statuses)
        .eq('is_continued', true)
        .order('created_at', { ascending: filter === 'active' }); // Active oldest first, completed newest first

      if (error) throw error;
      setOrders((data || []) as Order[]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mengambil data pesanan KDS');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // Realtime subscription setup
  useEffect(() => {
    const channel = supabase
      .channel('kds-orders-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        async (payload) => {
          console.log('Realtime Order Payload:', payload);
          // If a new order is inserted, fetch details and append
          if (payload.eventType === 'INSERT') {
            const { data: newOrder, error } = await supabase
              .from('orders')
              .select(`
                *,
                table:tables(*),
                order_items(*, product:products(*))
              `)
              .eq('id', payload.new.id)
              .single();

            if (!error && newOrder) {
              setOrders((prev) => {
                // Check if already in state
                if (prev.some((o) => o.id === newOrder.id)) return prev;
                
                // Play notification sound
                playChime();
                toast.info(`Pesanan baru masuk: ${newOrder.invoice_number}`);
                
                if (filter === 'active' && ['new', 'preparing', 'ready'].includes(newOrder.order_status) && newOrder.is_continued === true) {
                  return [...prev, newOrder as Order];
                }
                return prev;
              });
            }
          }
          // If an order is updated
          else if (payload.eventType === 'UPDATE') {
            const updatedOrder = payload.new as Order;
            
            // Check if order status is still matching our current filter
            const matchesActive = ['new', 'preparing', 'ready'].includes(updatedOrder.order_status) && updatedOrder.is_continued === true;
            const isCurrentlyActiveFilter = filter === 'active';

            if ((isCurrentlyActiveFilter && !matchesActive) || (!isCurrentlyActiveFilter && matchesActive)) {
              // Status changed out of current list, remove it
              setOrders((prev) => prev.filter((o) => o.id !== updatedOrder.id));
            } else {
              // Fetch full detail of the updated order to sync
              const { data: refreshedOrder } = await supabase
                .from('orders')
                .select(`
                  *,
                  table:tables(*),
                  order_items(*, product:products(*))
                `)
                .eq('id', updatedOrder.id)
                .single();
              
              if (refreshedOrder) {
                setOrders((prev) => {
                  const exists = prev.some((o) => o.id === refreshedOrder.id);
                  if (exists) {
                    return prev.map((o) => (o.id === refreshedOrder.id ? (refreshedOrder as Order) : o));
                  } else {
                    if (isCurrentlyActiveFilter && matchesActive) {
                      playChime();
                      toast.info(`Pesanan baru diteruskan ke dapur: ${refreshedOrder.invoice_number}`);
                      return [...prev, refreshedOrder as Order];
                    }
                    return prev;
                  }
                });
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [filter]);

  const updateStatus = async (orderId: string, currentStatus: OrderStatus) => {
    let nextStatus: OrderStatus;
    
    if (currentStatus === 'new') nextStatus = 'preparing';
    else if (currentStatus === 'preparing') nextStatus = 'ready';
    else if (currentStatus === 'ready') nextStatus = 'completed';
    else return;

    try {
      const order = orders.find((o) => o.id === orderId);
      const tableName = order?.table ? order.table.table_number : 'QR/Takeaway';
      const invoiceNumber = order?.invoice_number || '';
      const itemsList = order?.order_items?.map(item => `${item.qty}x ${item.product?.name || 'Produk'}`) || [];

      const { error } = await supabase
        .from('orders')
        .update({ order_status: nextStatus })
        .eq('id', orderId);

      if (error) throw error;
      toast.success(`Status pesanan diperbarui menjadi ${nextStatus}`);

      // Add to completed history on session
      if (nextStatus === 'ready' || nextStatus === 'completed') {
        setCompletedHistory((prev) => [
          {
            id: orderId,
            invoiceNumber,
            tableName,
            items: itemsList,
            time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
          },
          ...prev.slice(0, 9)
        ]);
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memperbarui status');
    }
  };

  const cancelOrder = async (orderId: string) => {
    if (!confirm('Apakah Anda yakin ingin membatalkan pesanan ini?')) return;
    
    try {
      const { error } = await supabase
        .from('orders')
        .update({ order_status: 'cancelled' })
        .eq('id', orderId);

      if (error) throw error;
      toast.info('Pesanan telah dibatalkan');
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal membatalkan pesanan');
    }
  };

  const getStatusBadgeStyles = (status: OrderStatus) => {
    switch (status) {
      case 'new':
        return 'bg-rose-50 border-rose-200 text-rose-700 animate-pulse';
      case 'preparing':
        return 'bg-amber-50 border-amber-200 text-amber-700';
      case 'ready':
        return 'bg-emerald-50 border-emerald-200 text-emerald-700';
      case 'completed':
        return 'bg-stone-100 border-stone-200 text-stone-600';
      case 'cancelled':
        return 'bg-red-50 border-red-200 text-red-600';
      default:
        return 'bg-stone-50 border-stone-200 text-stone-600';
    }
  };

  const getStatusButtonText = (status: OrderStatus) => {
    switch (status) {
      case 'new':
        return 'Mulai Masak';
      case 'preparing':
        return 'Siap Disajikan';
      case 'ready':
        return 'Selesaikan Pesanan';
      default:
        return '';
    }
  };

  const getCardBorderColor = (status: OrderStatus) => {
    switch (status) {
      case 'new':
        return 'border-rose-400 shadow-rose-100 bg-rose-50/10';
      case 'preparing':
        return 'border-amber-400 shadow-amber-50 bg-amber-50/10';
      case 'ready':
        return 'border-emerald-400 shadow-emerald-50 bg-emerald-50/10';
      default:
        return 'border-stone-200 shadow-sm';
    }
  };

  const formatTimeDifference = (createdAtStr: string) => {
    const diffMs = new Date().getTime() - new Date(createdAtStr).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins <= 0) return 'Baru saja';
    return `${diffMins} mnt lalu`;
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-coffee-950 flex items-center gap-2">
            <ChefHat className="w-6 h-6 text-coffee-700" />
            Kitchen Display System (KDS)
          </h1>
          <p className="text-sm text-stone-500">Antrean pesanan aktif bar dan dapur secara realtime.</p>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2">
          <div className="bg-stone-200/60 p-1 rounded-xl flex gap-1 border border-stone-200">
            <button
              onClick={() => setFilter('active')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filter === 'active'
                  ? 'bg-white text-coffee-950 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Pesanan Aktif ({filter === 'active' ? orders.length : '...'})
            </button>
            <button
              onClick={() => setFilter('completed')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filter === 'completed'
                  ? 'bg-white text-coffee-950 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Selesai / Batal
            </button>
          </div>

          <button
            onClick={fetchOrders}
            className="p-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl transition-colors shadow-sm"
            title="Refresh Manual"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-24 text-center">
          <div className="inline-block w-8 h-8 border-4 border-coffee-200 border-t-coffee-700 rounded-full animate-spin"></div>
          <p className="text-stone-400 font-medium text-sm mt-3 animate-pulse">Menghubungkan ke Dapur...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-0">
          {/* Active Cards Grid */}
          <div className="lg:col-span-9">
            {orders.length === 0 ? (
              <div className="bg-white border border-stone-200/60 rounded-2xl p-16 text-center shadow-sm">
                <ChefHat className="w-12 h-12 text-stone-300 mx-auto mb-4" />
                <h3 className="font-bold text-coffee-950 text-base">Tidak ada antrean pesanan</h3>
                <p className="text-sm text-stone-400 mt-1">
                  {filter === 'active' 
                    ? 'Dapur kosong! Semua pesanan telah diselesaikan.' 
                    : 'Belum ada riwayat pesanan selesai/batal hari ini.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className={`border-2 rounded-2xl p-5 flex flex-col justify-between shadow-md transition-all-custom ${getCardBorderColor(
                      order.order_status
                    )}`}
                  >
                    {/* Card Header */}
                    <div className="space-y-2.5 pb-4 border-b border-stone-200/60">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-bold text-base text-coffee-950">
                            {order.table ? order.table.table_number : 'QR/Takeaway'}
                          </h3>
                          <p className="text-xs font-semibold text-stone-400 tracking-wider">
                            {order.invoice_number}
                          </p>
                        </div>
                        <span
                          className={`px-3 py-1 border rounded-full text-[10px] font-bold uppercase ${getStatusBadgeStyles(
                            order.order_status
                          )}`}
                        >
                          {order.order_status === 'new' ? 'Baru' : order.order_status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-stone-500 font-medium">
                        <div>
                          Nama: <span className="font-bold text-stone-800">{order.customer_name || '-'}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold text-stone-700">
                          <Clock className="w-3.5 h-3.5 text-coffee-600" />
                          {formatTimeDifference(order.created_at)}
                        </div>
                      </div>
                    </div>

                    {/* Items List */}
                    <div className="flex-1 py-4 space-y-3">
                      {order.order_items?.map((item) => (
                        <div key={item.id} className="space-y-1">
                          <div className="flex items-start justify-between text-sm">
                            <span className="font-bold text-coffee-950 min-w-6">{item.qty}x</span>
                            <span className="flex-1 font-semibold text-stone-800 leading-tight">
                              {item.product?.name || 'Produk dihapus'}
                            </span>
                          </div>
                          {item.notes && (
                            <div className="pl-6 flex items-start gap-1 text-[11px] text-rose-600 bg-rose-50/50 p-1.5 rounded-lg border border-rose-100 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                              <span>Catatan: {item.notes}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Action Buttons */}
                    {filter === 'active' && (
                      <div className="pt-4 border-t border-stone-200/60 flex items-center gap-2">
                        <button
                          onClick={() => cancelOrder(order.id)}
                          className="p-2 border border-stone-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-stone-400 rounded-xl transition-colors"
                          title="Batalkan Pesanan"
                        >
                          <XCircle className="w-5 h-5" />
                        </button>
                        
                        <button
                          onClick={() => updateStatus(order.id, order.order_status)}
                          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 shadow-sm transition-all hover:scale-[1.01] ${
                            order.order_status === 'new'
                              ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/10'
                              : order.order_status === 'preparing'
                              ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/10'
                              : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/10'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[2.5]" />
                          {getStatusButtonText(order.order_status)}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cooking History Log Column */}
          <div className="lg:col-span-3 bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm flex flex-col h-full overflow-hidden animate-fade-in">
            <h3 className="font-extrabold text-sm text-coffee-950 flex items-center gap-2 pb-3 border-b border-stone-100 flex-shrink-0">
              <ChefHat className="w-4 h-4 text-emerald-600" />
              Selesai Masak / Siap
            </h3>
            <div className="flex-1 overflow-y-auto pt-4 space-y-3">
              {completedHistory.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-10">Belum ada makanan diselesaikan sesi ini.</p>
              ) : (
                completedHistory.map((item, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => setSelectedHistoryItem(item)}
                    className="border border-stone-150 rounded-xl p-3 bg-stone-50/20 text-xs space-y-1 hover:border-coffee-300 hover:bg-stone-50/50 transition-all cursor-pointer"
                    title="Klik untuk detail pesanan"
                  >
                    <div className="flex justify-between font-bold">
                      <span className="text-emerald-700">{item.tableName}</span>
                      <span className="text-stone-400 font-semibold">{item.time}</span>
                    </div>
                    <p className="text-[10px] text-stone-500 font-semibold font-mono">{item.invoiceNumber}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* KDS HISTORY DETAIL MODAL */}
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
              <h3 className="font-bold text-coffee-950 text-base">Detail Pesanan Selesai Masak</h3>
              <p className="text-xs text-stone-400 mt-0.5">Rincian pesanan yang telah dikirim ke pelanggan.</p>
            </div>

            <div className="space-y-4 text-xs text-left">
              <div className="bg-stone-50 rounded-xl p-4 border border-stone-200/50 space-y-2.5">
                <div className="flex justify-between font-semibold text-stone-600">
                  <span>Nomor Meja:</span>
                  <span className="font-extrabold text-stone-900">{selectedHistoryItem.tableName}</span>
                </div>
                <div className="flex justify-between font-semibold text-stone-600">
                  <span>No. Invoice:</span>
                  <span className="font-bold text-stone-900 font-mono">{selectedHistoryItem.invoiceNumber}</span>
                </div>
                <div className="flex justify-between font-semibold text-stone-600">
                  <span>Waktu Selesai Masak:</span>
                  <span className="font-bold text-stone-900">{selectedHistoryItem.time}</span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-stone-750 uppercase tracking-wider text-[10px]">Item Menu & Catatan</h4>
                <div className="border border-stone-150 rounded-xl p-3 bg-white divide-y divide-stone-100 max-h-48 overflow-y-auto">
                  {selectedHistoryItem.items.map((it: string, i: number) => (
                    <div key={i} className="py-2 first:pt-0 last:pb-0 font-semibold text-stone-850">
                      {it}
                    </div>
                  ))}
                </div>
              </div>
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
    </div>
  );
}
