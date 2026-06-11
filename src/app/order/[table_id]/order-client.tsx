'use client';

import React, { useState, useEffect } from 'react';
import { Product, Category, Table, PaymentMethod } from '@/types';
import { 
  Coffee, 
  Search, 
  ShoppingBag, 
  Plus, 
  Minus, 
  X, 
  ChevronRight, 
  Check, 
  ArrowLeft,
  ChevronLeft,
  Info,
  Clock,
  Sparkles,
  Bell
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/toast';
import confetti from 'canvas-confetti';

interface OrderClientProps {
  table: Table | null;
  categories: Category[];
  products: Product[];
  tableIdParam: string;
}

export default function OrderClient({ table, categories, products, tableIdParam }: OrderClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<{ product: Product; qty: number; notes: string }[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  
  // Realtime table sync & call waiter states
  const [currentTable, setCurrentTable] = useState<Table | null>(table);
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);

  useEffect(() => {
    setCurrentTable(table);
  }, [table]);

  useEffect(() => {
    if (!table) return;

    const channel = supabase
      .channel(`table-customer-sync-${table.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${table.id}` },
        (payload) => {
          setCurrentTable(payload.new as Table);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [table]);

  const handleCallWaiter = async () => {
    if (!currentTable) return;
    setIsCallingWaiter(true);
    try {
      const { error } = await supabase
        .from('tables')
        .update({ calling_waiter: true })
        .eq('id', currentTable.id);

      if (error) throw error;
      toast.success('Pelayan sedang menuju ke meja Anda');
    } catch (err) {
      console.error(err);
      toast.error('Gagal memanggil pelayan. Silakan panggil langsung.');
    } finally {
      setIsCallingWaiter(false);
    }
  };
  
  // Checkout Form States
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<any | null>(null);

  // Filter products by category and search
  const filteredProducts = products.filter((p) => {
    const matchesCategory = selectedCategory === 'all' || p.category_id === selectedCategory;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const getCartSubtotal = () => {
    return cart.reduce((sum, item) => sum + Number(item.product.price) * item.qty, 0);
  };

  const getCartTotal = () => {
    const subtotal = getCartSubtotal();
    const tax = subtotal * 0.1; // 10% tax
    return subtotal + tax;
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      toast.error('Stok produk habis');
      return;
    }
    
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx > -1) {
        const item = prev[idx];
        if (item.qty >= product.stock) {
          toast.error(`Maksimal pembelian ${product.name} adalah ${product.stock} porsi`);
          return prev;
        }
        const newCart = [...prev];
        newCart[idx].qty += 1;
        return newCart;
      }
      return [...prev, { product, qty: 1, notes: '' }];
    });
    toast.success(`${product.name} ditambahkan`);
  };

  const updateQty = (productId: string, newQty: number) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    if (newQty > product.stock) {
      toast.error(`Stok tidak mencukupi. Hanya tersisa ${product.stock} porsi.`);
      return;
    }

    if (newQty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }

    setCart((prev) =>
      prev.map((item) => (item.product.id === productId ? { ...item, qty: newQty } : item))
    );
  };

  const updateNotes = (productId: string, notes: string) => {
    setCart((prev) =>
      prev.map((item) => (item.product.id === productId ? { ...item, notes } : item))
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      toast.error('Masukkan nama Anda');
      return;
    }
    if (cart.length === 0) {
      toast.error('Keranjang belanja kosong');
      return;
    }

    setSubmitting(true);
    try {
      const subtotal = getCartSubtotal();
      const tax = subtotal * 0.1;
      const total = subtotal + tax;
      
      // Generate standard invoice number: INV-YYMMDD-RAND4
      const today = new Date();
      const yy = String(today.getFullYear()).slice(-2);
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      const rand = Math.floor(1000 + Math.random() * 9000);
      const invoiceNumber = `INV-${yy}${mm}${dd}-${rand}`;

      // 1. Create order
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          invoice_number: invoiceNumber,
          table_id: table ? table.id : null,
          customer_name: customerName,
          subtotal,
          tax,
          total,
          payment_method: paymentMethod,
          payment_status: 'unpaid',
          order_status: 'new',
          is_continued: false,
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // 2. Create order items
      const itemsToInsert = cart.map((item) => ({
        order_id: orderData.id,
        product_id: item.product.id,
        qty: item.qty,
        price: item.product.price,
        subtotal: item.product.price * item.qty,
        notes: item.notes || null,
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(itemsToInsert);

      if (itemsError) throw itemsError;

      // 3. Decrement stock
      for (const item of cart) {
        const { error: stockError } = await supabase
          .from('products')
          .update({ stock: Math.max(0, item.product.stock - item.qty) })
          .eq('id', item.product.id);
        
        if (stockError) console.error('Error updating stock:', stockError);
      }

      // 4. Set occupied and call waiter
      if (table) {
        await supabase
          .from('tables')
          .update({ 
            status: 'occupied',
            calling_waiter: true
          })
          .eq('id', table.id);
      }

      setSubmittedOrder({
        ...orderData,
        items: cart
      });
      setCart([]);
      setIsCartOpen(false);
      
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
      
      toast.success('Pesanan berhasil dibuat & pelayan dipanggil!');
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mengirim pesanan. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  // If order is submitted, show success page
  if (submittedOrder) {
    return (
      <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-coffee-200/50 rounded-2xl shadow-xl p-6 text-center space-y-6">
          <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <Bell className="w-8 h-8 stroke-[2.5] animate-bounce" />
          </div>
          
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-coffee-950">Pelayan Dipanggil!</h1>
            <p className="text-sm text-stone-500 text-center leading-relaxed">
              Pesanan Anda telah dikirim ke sistem. Pelayan akan segera datang ke meja untuk konfirmasi pesanan & pembayaran Anda.
            </p>
          </div>

          {/* Invoice Summary */}
          <div className="bg-stone-50 rounded-xl p-4 text-left border border-stone-200/60 divide-y divide-stone-200/40">
            <div className="pb-3 flex justify-between text-xs text-stone-500 font-medium">
              <span>No. Invoice:</span>
              <span className="font-bold text-stone-800">{submittedOrder.invoice_number}</span>
            </div>
            <div className="py-3 flex justify-between text-xs text-stone-500 font-medium">
              <span>Meja:</span>
              <span className="font-bold text-stone-800">{currentTable ? currentTable.table_number : 'Meja QR'}</span>
            </div>
            <div className="py-3 flex justify-between text-xs text-stone-500 font-medium">
              <span>Nama Customer:</span>
              <span className="font-bold text-stone-800">{submittedOrder.customer_name}</span>
            </div>
            <div className="py-3 flex justify-between text-xs text-stone-500 font-medium">
              <span>Pembayaran:</span>
              <span className="font-bold text-stone-800 capitalize">
                {submittedOrder.payment_method === 'cash' ? 'Cash di Kasir' : submittedOrder.payment_method}
              </span>
            </div>
            <div className="pt-3 flex justify-between text-sm font-bold text-coffee-950">
              <span>Total Tagihan:</span>
              <span>Rp {Number(submittedOrder.total).toLocaleString('id-ID')}</span>
            </div>
          </div>

          {submittedOrder.payment_method !== 'cash' && (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-left text-xs text-amber-800 flex items-start gap-3">
              <Info className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-bold">Instruksi Pembayaran Non-Tunai</p>
                <p className="mt-1 leading-relaxed">
                  Silakan lakukan pembayaran ke kasir dengan menunjukan nomor invoice di atas sebelum meninggalkan coffee shop.
                </p>
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-center gap-2 text-xs text-stone-400 font-medium">
            <Clock className="w-4 h-4 text-coffee-600" />
            <span>Pelayan akan mengonfirmasi pesanan Anda sesegera mungkin.</span>
          </div>

          <button
            onClick={() => setSubmittedOrder(null)}
            className="w-full py-3 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-medium text-sm transition-all"
          >
            Pesan Menu Lainnya
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col pb-24">
      {/* Header */}
      <header className="bg-white border-b border-stone-200/60 py-4 px-4 sticky top-0 z-20 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-coffee-700 flex items-center justify-center text-white">
              <Coffee className="w-4.5 h-4.5" />
            </div>
            <div>
              <h1 className="font-bold text-coffee-950 text-sm">Royall Coffe Menu</h1>
              <p className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                {currentTable ? `${currentTable.table_number}` : `Table ${tableIdParam}`}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {currentTable && (
              <button
                onClick={handleCallWaiter}
                disabled={isCallingWaiter || currentTable.calling_waiter === true}
                className={`flex items-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer ${
                  isCallingWaiter || currentTable.calling_waiter === true
                    ? 'bg-amber-100 text-amber-700 border border-amber-250 animate-pulse'
                    : 'bg-white border border-stone-200 hover:bg-stone-50 text-stone-700'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                {currentTable.calling_waiter === true ? 'Memanggil...' : 'Panggil Pelayan'}
              </button>
            )}

            <button 
              onClick={() => cart.length > 0 && setIsCartOpen(true)}
              className="relative p-2 bg-stone-100 hover:bg-stone-200/80 rounded-xl text-stone-700 transition-colors"
            >

            <ShoppingBag className="w-5 h-5" />
            {cart.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-coffee-700 text-white text-[10px] font-bold rounded-full flex items-center justify-center border border-white animate-pulse">
                {cart.reduce((sum, item) => sum + item.qty, 0)}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>


      {/* Main Container */}
      <main className="max-w-3xl mx-auto w-full px-4 py-6 flex-1 space-y-6">
        {/* Search */}
        <div className="relative">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            placeholder="Cari kopi, teh, makanan penutup..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-stone-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-sm shadow-sm"
          />
        </div>

        {/* Categories Navigation Pills */}
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              selectedCategory === 'all'
                ? 'bg-coffee-700 text-white shadow-sm'
                : 'bg-white border border-stone-200/80 text-stone-600 hover:bg-stone-50'
            }`}
          >
            Semua Menu
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                selectedCategory === cat.id
                  ? 'bg-coffee-700 text-white shadow-sm'
                  : 'bg-white border border-stone-200/80 text-stone-600 hover:bg-stone-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div>
          {filteredProducts.length === 0 ? (
            <div className="text-center py-12 bg-white border border-stone-200/60 rounded-2xl p-6">
              <p className="text-stone-400 font-medium text-sm">Menu tidak ditemukan</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredProducts.map((product) => (
                <div 
                  key={product.id}
                  className="bg-white border border-stone-200/60 rounded-2xl overflow-hidden p-3.5 flex gap-4 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-stone-100 flex-shrink-0 relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src={product.image_url || 'https://images.unsplash.com/photo-1510707577719-07f13625edd0?w=500&auto=format&fit=crop&q=60'} 
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                    {product.stock <= 0 && (
                      <div className="absolute inset-0 bg-stone-900/60 flex items-center justify-center">
                        <span className="text-[10px] text-white font-bold tracking-wider px-2 py-0.5 rounded bg-rose-600">HABIS</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <h3 className="font-bold text-coffee-950 text-sm truncate">{product.name}</h3>
                      {product.description && (
                        <p className="text-xs text-stone-400 line-clamp-2 mt-1 leading-normal">{product.description}</p>
                      )}
                    </div>
                    
                    <div className="flex items-center justify-between pt-2">
                      <span className="font-bold text-coffee-900 text-sm">
                        Rp {Number(product.price).toLocaleString('id-ID')}
                      </span>
                      
                      <button
                        onClick={() => addToCart(product)}
                        disabled={product.stock <= 0}
                        className="p-1.5 bg-coffee-100 text-coffee-700 hover:bg-coffee-700 hover:text-white disabled:bg-stone-100 disabled:text-stone-300 rounded-lg transition-all"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Floating Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-stone-200/80 p-4 z-20 shadow-2xl flex justify-center no-print">
          <div className="max-w-3xl w-full flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-stone-500 font-medium">
                {cart.reduce((sum, item) => sum + item.qty, 0)} Item terpilih
              </p>
              <p className="font-bold text-coffee-950 text-base">
                Rp {getCartSubtotal().toLocaleString('id-ID')}
              </p>
            </div>
            
            <button
              onClick={() => setIsCartOpen(true)}
              className="flex items-center gap-2 py-3 px-6 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-sm shadow-md shadow-coffee-700/10 transition-all hover:scale-[1.01]"
            >
              Lihat Keranjang
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Cart Drawer / Overlay modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          {/* Overlay */}
          <div 
            className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
            onClick={() => setIsCartOpen(false)}
          />
          
          {/* Drawer Content */}
          <div className="relative w-full max-w-md bg-white h-full flex flex-col shadow-2xl z-10">
            {/* Drawer Header */}
            <div className="p-4 border-b border-stone-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setIsCartOpen(false)}
                  className="p-1 rounded-lg hover:bg-stone-100 text-stone-500"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <h2 className="font-bold text-coffee-950 text-base">Keranjang Belanja</h2>
              </div>
              <button 
                onClick={() => setIsCartOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body (Items) */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {cart.map((item) => (
                <div key={item.product.id} className="border-b border-stone-100 pb-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-coffee-950 text-sm">{item.product.name}</h4>
                      <p className="text-xs text-stone-500">Rp {Number(item.product.price).toLocaleString('id-ID')}</p>
                    </div>
                    <span className="font-bold text-stone-800 text-sm">
                      Rp {(item.product.price * item.qty).toLocaleString('id-ID')}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Qty Adjustment */}
                    <div className="flex items-center border border-stone-200 rounded-lg bg-stone-50">
                      <button
                        onClick={() => updateQty(item.product.id, item.qty - 1)}
                        className="p-1 px-2 hover:bg-stone-200 text-stone-600 rounded-l-lg transition-colors"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold text-stone-800 px-3 min-w-8 text-center">{item.qty}</span>
                      <button
                        onClick={() => updateQty(item.product.id, item.qty + 1)}
                        className="p-1 px-2 hover:bg-stone-200 text-stone-600 rounded-r-lg transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Custom Notes */}
                    <input
                      type="text"
                      placeholder="Catatan (contoh: kurang manis, dll)"
                      value={item.notes}
                      onChange={(e) => updateNotes(item.product.id, e.target.value)}
                      className="flex-1 bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-stone-400"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Drawer Footer (Checkout Form) */}
            <div className="border-t border-stone-200 p-4 bg-stone-50/50 space-y-4 flex-shrink-0">
              <form onSubmit={handleCheckout} className="space-y-4">
                {/* Customer Name */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                    Nama Customer <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Masukkan nama Anda..."
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-coffee-500 focus:ring-1 focus:ring-coffee-500"
                  />
                </div>

                {/* Payment Method */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                    Metode Pembayaran
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['cash', 'qris', 'transfer'] as PaymentMethod[]).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`py-2 px-1 border rounded-lg text-xs font-semibold capitalize transition-all ${
                          paymentMethod === method
                            ? 'bg-coffee-700 text-white border-coffee-700 shadow-sm'
                            : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                        }`}
                      >
                        {method === 'cash' ? 'Cash / Kasir' : method}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Total Invoice Details */}
                <div className="space-y-1.5 pt-2 border-t border-stone-200 text-xs font-medium text-stone-600">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>Rp {getCartSubtotal().toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pajak (10%)</span>
                    <span>Rp {(getCartSubtotal() * 0.1).toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-coffee-950 pt-1 border-t border-dashed border-stone-200">
                    <span>Total Tagihan</span>
                    <span>Rp {getCartTotal().toLocaleString('id-ID')}</span>
                  </div>
                </div>

                {/* Submit Order Button */}
                <button
                  type="submit"
                  disabled={submitting || cart.length === 0}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-coffee-700 hover:bg-coffee-800 disabled:bg-stone-300 text-white rounded-xl font-bold text-sm shadow-md transition-all disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      Memanggil Pelayan...
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" />
                      Panggil Pelayan (Rp {getCartTotal().toLocaleString('id-ID')})
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
