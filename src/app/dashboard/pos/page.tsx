'use client';

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Product, Category, Table, PaymentMethod, Order, CartItem } from '@/types';
import { 
  Search, 
  Barcode, 
  Plus, 
  Minus, 
  Trash2, 
  ShoppingCart, 
  Table as TableIcon, 
  User, 
  Percent, 
  DollarSign, 
  Printer, 
  X, 
  Coffee,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { toast } from '@/components/ui/toast';
import confetti from 'canvas-confetti';

export default function PosPage() {
  // DB States
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);

  // POS Interaction States
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeQuery, setBarcodeQuery] = useState('');
  
  // Cart Zustand-like Local state for stability
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  
  // Modal / Receipt States
  const [checkoutSuccessOrder, setCheckoutSuccessOrder] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sessionTransactions, setSessionTransactions] = useState<any[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Sound Beep for Barcode Scan Success
  const playScanBeep = (freq = 1000, duration = 0.08) => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {
      console.warn(e);
    }
  };

  // Fetch initial data
  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, cRes, tRes, oRes] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true).order('name'),
        supabase.from('categories').select('*').order('name'),
        supabase.from('tables').select('*').order('table_number'),
        // Fetch last 10 paid orders for history
        supabase.from('orders')
          .select('*, table:tables(*), order_items(*, product:products(*))')
          .eq('payment_status', 'paid')
          .order('created_at', { ascending: false })
          .limit(10)
      ]);

      if (pRes.error) throw pRes.error;
      if (cRes.error) throw cRes.error;
      if (tRes.error) throw tRes.error;
      if (oRes.error) throw oRes.error;

      setProducts((pRes.data || []) as Product[]);
      setCategories((cRes.data || []) as Category[]);
      setTables((tRes.data || []) as Table[]);
      setSessionTransactions((oRes.data || []) as any[]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memuat data POS');
    } finally {
      setLoading(false);
    }
  };

  // Realtime waiter calls listener and tables sync
  useEffect(() => {
    loadData();

    const channel = supabase
      .channel('pos-tables-sync')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tables' },
        (payload) => {
          const updatedTable = payload.new as Table;
          setTables((prev) =>
            prev.map((t) => (t.id === updatedTable.id ? updatedTable : t))
          );

          if (updatedTable.calling_waiter) {
            playScanBeep(800, 0.2);
            toast.info(`🔔 ${updatedTable.table_number} memanggil pelayan!`);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleClearWaiterCall = async (tableId: string) => {
    try {
      const { error } = await supabase
        .from('tables')
        .update({ calling_waiter: false })
        .eq('id', tableId);

      if (error) throw error;
      toast.success('Panggilan pelayan selesai dilayani');
    } catch (err) {
      console.error(err);
      toast.error('Gagal memproses panggilan');
    }
  };

  // Filter products
  const filteredProducts = products.filter((p) => {
    const matchesCategory = selectedCategoryId === 'all' || p.category_id === selectedCategoryId;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (p.barcode && p.barcode.includes(searchQuery));
    return matchesCategory && matchesSearch;
  });

  // Cart Calculations
  const getSubtotal = () => {
    return cart.reduce((sum, item) => sum + Number(item.product.price) * item.qty, 0);
  };
  const getTax = () => {
    const subtotal = getSubtotal();
    const discount = subtotal * (discountPercent / 100);
    return (subtotal - discount) * 0.1; // 10% tax
  };
  const getTotal = () => {
    const subtotal = getSubtotal();
    const discount = subtotal * (discountPercent / 100);
    return subtotal - discount + getTax();
  };

  // Cart Actions
  const addToCart = (product: Product, qty = 1) => {
    if (product.stock <= 0) {
      toast.error('Stok produk habis');
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx > -1) {
        const item = prev[idx];
        if (item.qty + qty > product.stock) {
          toast.error(`Stok tidak cukup. Hanya tersisa ${product.stock} porsi.`);
          return prev;
        }
        const newCart = [...prev];
        newCart[idx].qty += qty;
        return newCart;
      }
      return [...prev, { product, qty, notes: '' }];
    });
    playScanBeep(1200, 0.05);
  };

  const updateQty = (productId: string, newQty: number) => {
    const item = cart.find((i) => i.product.id === productId);
    if (!item) return;

    if (newQty > item.product.stock) {
      toast.error(`Stok terbatas. Tersisa ${item.product.stock} porsi.`);
      return;
    }

    if (newQty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }

    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, qty: newQty } : i))
    );
  };

  const updateNotes = (productId: string, notes: string) => {
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, notes } : i))
    );
  };

  const removeItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
    playScanBeep(600, 0.1);
  };

  // Barcode scanner trigger handler
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeQuery.trim()) return;

    const matchedProduct = products.find((p) => p.barcode === barcodeQuery.trim());
    if (matchedProduct) {
      addToCart(matchedProduct, 1);
      toast.success(`Barcode cocok: ${matchedProduct.name}`);
      setBarcodeQuery('');
    } else {
      playScanBeep(300, 0.25); // warning sound
      toast.error(`Produk dengan barcode "${barcodeQuery}" tidak ditemukan`);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('Keranjang masih kosong');
      return;
    }

    setSubmitting(true);
    try {
      const subtotal = getSubtotal();
      const tax = getTax();
      const total = getTotal();

      // Generate Invoice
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
          table_id: selectedTableId || null,
          customer_name: customerName || 'Pelanggan Kasir',
          subtotal,
          tax,
          total,
          payment_method: paymentMethod,
          payment_status: 'paid', // Cashier checkout is paid instantly
          order_status: 'new',
          is_continued: true,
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

      // 3. Decrement stocks
      for (const item of cart) {
        await supabase
          .from('products')
          .update({ stock: Math.max(0, item.product.stock - item.qty) })
          .eq('id', item.product.id);
      }

      // 4. Update table status if linked
      if (selectedTableId) {
        await supabase
          .from('tables')
          .update({ status: 'occupied' })
          .eq('id', selectedTableId);
      }

      // Sync local product stocks
      setProducts((prev) =>
        prev.map((p) => {
          const cartItem = cart.find((c) => c.product.id === p.id);
          if (cartItem) {
            return { ...p, stock: Math.max(0, p.stock - cartItem.qty) };
          }
          return p;
        })
      );

      const tableObject = tables.find((t) => t.id === selectedTableId);
      
      const newTx = {
        ...orderData,
        table: tableObject,
        order_items: cart.map(item => ({
          ...item,
          product: item.product,
          qty: item.qty,
          price: item.product.price
        })),
        items: cart,
      };

      // Save details for receipt dialog
      setCheckoutSuccessOrder(newTx);
      setSessionTransactions((prev) => [newTx, ...prev]);

      // Clear local checkout form
      setCart([]);
      setSelectedTableId('');
      setCustomerName('');
      setDiscountPercent(0);
      setPaymentMethod('cash');

      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 }
      });

      toast.success('Transaksi POS berhasil diselesaikan!');
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memproses transaksi POS');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const callingTables = tables.filter((t) => t.calling_waiter);

  return (
    <div className="flex flex-col gap-4 h-[calc(100vh-7rem)] -m-4 sm:-m-6 md:-m-8 overflow-hidden p-4 font-sans">

      {/* Waiter Call Alert Bar */}
      {callingTables.length > 0 && (
        <div className="bg-amber-600 text-white rounded-xl px-4 py-2.5 flex items-center justify-between shadow-md animate-pulse flex-shrink-0 no-print">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
            <span>🔔 {callingTables.length} Meja Memanggil Pelayan: {callingTables.map((t) => t.table_number).join(', ')}</span>
          </div>
          <div className="flex gap-2">
            {callingTables.map((t) => (
              <button
                key={t.id}
                onClick={() => handleClearWaiterCall(t.id)}
                className="bg-white/20 hover:bg-white/30 text-white text-[10px] font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer"
              >
                Selesai {t.table_number}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col lg:flex-row gap-6 overflow-hidden no-print">
      {/* LEFT SIDE: Menu selection & Search */}
      <div className="flex-1 flex flex-col min-w-0 bg-white border-r border-stone-200/60 p-4 sm:p-6 overflow-hidden">
        {/* Top Control Bar: Search & Barcode Scan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-stone-100 flex-shrink-0">
          {/* Keyword Search */}
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Cari nama kopi atau makanan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-sm"
            />
          </div>

          {/* Barcode Scanner Input */}
          <form onSubmit={handleBarcodeSubmit} className="relative flex gap-2">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                <Barcode className="w-4 h-4" />
              </span>
              <input
                ref={barcodeInputRef}
                type="text"
                placeholder="Scan barcode di sini..."
                value={barcodeQuery}
                onChange={(e) => setBarcodeQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold transition-colors shadow-sm"
            >
              Scan
            </button>
          </form>
        </div>

        {/* Category horizontal scrolling tabs */}
        <div className="flex gap-2 overflow-x-auto py-3 scrollbar-none border-b border-stone-100 flex-shrink-0">
          <button
            onClick={() => setSelectedCategoryId('all')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
              selectedCategoryId === 'all'
                ? 'bg-coffee-700 text-white shadow-sm'
                : 'bg-stone-50 border border-stone-200 text-stone-600 hover:bg-stone-100'
            }`}
          >
            Semua Menu
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedCategoryId === cat.id
                  ? 'bg-coffee-700 text-white shadow-sm'
                  : 'bg-stone-50 border border-stone-200 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div className="flex-1 overflow-y-auto pt-4 pr-1">
          {loading ? (
            <div className="flex justify-center items-center h-48">
              <span className="w-8 h-8 border-4 border-coffee-200 border-t-coffee-700 rounded-full animate-spin"></span>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-20 text-stone-400 font-medium">
              Menu tidak ditemukan. Silakan tambahkan di modul produk.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  onClick={() => p.stock > 0 && addToCart(p)}
                  className={`border border-stone-200/80 rounded-2xl p-3 bg-white flex flex-col justify-between cursor-pointer transition-all-custom select-none hover:border-coffee-400 hover:shadow-md ${
                    p.stock <= 0 ? 'opacity-50 cursor-not-allowed bg-stone-50' : 'active:scale-[0.98]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="w-full h-24 rounded-xl overflow-hidden bg-stone-100 relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.image_url || 'https://images.unsplash.com/photo-1510707577719-07f13625edd0?w=500&auto=format&fit=crop&q=60'}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                      {p.stock <= 0 && (
                        <div className="absolute inset-0 bg-stone-900/60 flex items-center justify-center">
                          <span className="text-[10px] text-white font-bold tracking-wider px-2 py-0.5 rounded bg-rose-600">HABIS</span>
                        </div>
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-coffee-950 text-xs truncate leading-snug">{p.name}</h4>
                      <p className="text-[10px] text-stone-400 mt-0.5 truncate">{p.barcode || '-'}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-stone-100">
                    <span className="text-xs font-bold text-coffee-900">
                      Rp {Number(p.price).toLocaleString('id-ID')}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      p.stock > 10 ? 'bg-stone-100 text-stone-600' : 'bg-amber-50 text-amber-600'
                    }`}>
                      Stok: {p.stock}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT SIDE: Cart Sidebar */}
      <div className="w-full lg:w-96 bg-white border-l border-stone-200/60 flex flex-col justify-between overflow-hidden">
        {/* Cart Header */}
        <div className="p-4 border-b border-stone-100 flex items-center justify-between flex-shrink-0">
          <h3 className="font-bold text-coffee-950 text-sm flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-coffee-700" />
            Keranjang Kasir
          </h3>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsHistoryOpen(true)}
              className="py-1 px-2.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-lg text-[10px] font-bold transition-all shadow-xs cursor-pointer"
            >
              Riwayat
            </button>
            <span className="text-xs font-bold bg-coffee-100 text-coffee-800 px-2 py-0.5 rounded-full">
              {cart.reduce((sum, item) => sum + item.qty, 0)} Items
            </span>
          </div>
        </div>

        {/* Cart Items list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-stone-400 gap-3">
              <ShoppingCart className="w-10 h-10 text-stone-300 stroke-[1.5]" />
              <p className="text-xs font-medium">Keranjang belanja kosong</p>
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.product.id} className="border-b border-stone-100 pb-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h5 className="font-semibold text-xs text-coffee-950 truncate leading-snug">{item.product.name}</h5>
                    <p className="text-[10px] text-stone-500 mt-0.5">Rp {Number(item.product.price).toLocaleString('id-ID')}</p>
                  </div>
                  
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="font-bold text-stone-800 text-xs">
                      Rp {(item.product.price * item.qty).toLocaleString('id-ID')}
                    </span>
                    <button
                      onClick={() => removeItem(item.product.id)}
                      className="p-1 hover:bg-rose-50 text-stone-400 hover:text-rose-600 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Quantity Actions */}
                  <div className="flex items-center border border-stone-200 rounded-lg bg-stone-50 overflow-hidden">
                    <button
                      onClick={() => updateQty(item.product.id, item.qty - 1)}
                      className="px-2 py-0.5 hover:bg-stone-200 text-stone-600 text-xs font-bold"
                    >
                      <Minus className="w-2.5 h-2.5" />
                    </button>
                    <span className="text-xs font-bold text-stone-800 px-2 min-w-6 text-center">{item.qty}</span>
                    <button
                      onClick={() => updateQty(item.product.id, item.qty + 1)}
                      className="px-2 py-0.5 hover:bg-stone-200 text-stone-600 text-xs font-bold"
                    >
                      <Plus className="w-2.5 h-2.5" />
                    </button>
                  </div>

                  {/* Notes */}
                  <input
                    type="text"
                    placeholder="Catatan piring/gelas..."
                    value={item.notes}
                    onChange={(e) => updateNotes(item.product.id, e.target.value)}
                    className="flex-1 bg-stone-50 border border-stone-200 rounded-lg px-2 py-0.5 text-[10px] focus:outline-none focus:border-stone-400 font-medium"
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Checkout Form & Summaries */}
        <div className="border-t border-stone-200 p-4 bg-stone-50/50 space-y-4 flex-shrink-0">
          <div className="space-y-3.5">
            {/* Customer Details & Table */}
            <div className="grid grid-cols-2 gap-3">
              {/* Customer input */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-2 text-stone-400 pointer-events-none">
                  <User className="w-3.5 h-3.5" />
                </span>
                <input
                  type="text"
                  placeholder="Nama Customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full pl-7 pr-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-coffee-500 focus:ring-1 focus:ring-coffee-500"
                />
              </div>
              
              {/* Table dropdown selector */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-2 text-stone-400 pointer-events-none">
                  <TableIcon className="w-3.5 h-3.5" />
                </span>
                <select
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="w-full pl-7 pr-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-coffee-500 focus:ring-1 focus:ring-coffee-500 appearance-none font-medium"
                >
                  <option value="">Pilih Meja (POS)</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.table_number} ({t.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Discount Adjustment */}
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-stone-600 flex items-center gap-1.5 flex-shrink-0">
                <Percent className="w-3.5 h-3.5 text-coffee-600" />
                Diskon:
              </label>
              <input
                type="number"
                min="0"
                max="100"
                placeholder="0"
                value={discountPercent || ''}
                onChange={(e) => setDiscountPercent(Math.min(100, Math.max(0, Number(e.target.value))))}
                className="w-20 px-2 py-1 bg-white border border-stone-200 rounded-lg text-xs text-center font-bold focus:outline-none focus:border-coffee-500"
              />
              <span className="text-xs text-stone-500 font-medium">%</span>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                Metode Pembayaran
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['cash', 'qris', 'transfer'] as PaymentMethod[]).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-1.5 px-1 border rounded-lg text-[10px] font-bold capitalize transition-all ${
                      paymentMethod === method
                        ? 'bg-coffee-700 text-white border-coffee-700 shadow-sm'
                        : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            {/* Summaries details */}
            <div className="space-y-1.5 pt-2.5 border-t border-stone-200/80 text-xs text-stone-600 font-medium">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>Rp {getSubtotal().toLocaleString('id-ID')}</span>
              </div>
              {discountPercent > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Diskon ({discountPercent}%)</span>
                  <span>-Rp {(getSubtotal() * (discountPercent / 100)).toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Pajak (10%)</span>
                <span>Rp {getTax().toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-coffee-950 pt-1.5 border-t border-dashed border-stone-200">
                <span>Total Bayar</span>
                <span>Rp {getTotal().toLocaleString('id-ID')}</span>
              </div>
            </div>
          </div>

          {/* POS Checkout Button */}
          <button
            onClick={handleCheckout}
            disabled={submitting || cart.length === 0}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-coffee-700 hover:bg-coffee-800 disabled:bg-stone-300 text-white rounded-xl font-bold text-sm shadow-md transition-all disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                Memproses POS...
              </>
            ) : (
              <>
                <CheckCircle className="w-4 h-4" />
                Selesaikan Transaksi (Rp {getTotal().toLocaleString('id-ID')})
              </>
            )}
          </button>
        </div>
      </div>
    </div>

      {/* POS Checkout Success Receipt Dialog Overlay (rendered only on screen, hidden on print unless window.print() is active) */}

      {checkoutSuccessOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-2xl p-6 relative">
            <button
              onClick={() => setCheckoutSuccessOrder(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-4">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h3 className="text-lg font-bold text-coffee-950">Transaksi Berhasil!</h3>
              <p className="text-xs text-stone-500">Invoice {checkoutSuccessOrder.invoice_number} telah terbayar lunas.</p>
              
              <div className="p-4 bg-stone-50 rounded-xl text-left border border-stone-200/50 space-y-1.5 text-xs text-stone-600 font-medium">
                <div className="flex justify-between">
                  <span>No. Invoice:</span>
                  <span className="font-bold text-stone-900">{checkoutSuccessOrder.invoice_number}</span>
                </div>
                <div className="flex justify-between">
                  <span>Meja:</span>
                  <span className="font-bold text-stone-900">{checkoutSuccessOrder.table ? checkoutSuccessOrder.table.table_number : 'QR/Takeaway'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Nama Customer:</span>
                  <span className="font-bold text-stone-900">{checkoutSuccessOrder.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Metode Pembayaran:</span>
                  <span className="font-bold text-stone-900 capitalize">{checkoutSuccessOrder.payment_method}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-coffee-950 pt-2 border-t border-dashed border-stone-200">
                  <span>Total Transaksi:</span>
                  <span>Rp {Number(checkoutSuccessOrder.total).toLocaleString('id-ID')}</span>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  onClick={() => setCheckoutSuccessOrder(null)}
                  className="flex-1 py-2.5 px-4 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl font-bold text-xs transition-colors"
                >
                  Tutup POS
                </button>
                <button
                  onClick={handlePrintReceipt}
                  className="flex-1 py-2.5 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  <Printer className="w-4 h-4" />
                  Cetak Struk Thermal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POS TRANSACTION HISTORY MODAL */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4 no-print animate-fade-in">
          <div className="w-full max-w-2xl bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative flex flex-col max-h-[85vh]">
            <button
              onClick={() => setIsHistoryOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">Riwayat Transaksi POS Hari Ini</h3>
              <p className="text-xs text-stone-400 mt-0.5">Daftar transaksi kasir yang baru saja diselesaikan.</p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {sessionTransactions.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-20">Belum ada transaksi terekam pada sesi ini.</p>
              ) : (
                sessionTransactions.map((tx) => (
                  <div 
                    key={tx.id} 
                    onClick={() => setCheckoutSuccessOrder(tx)}
                    className="border border-stone-200 rounded-xl p-4 bg-stone-50/20 hover:border-coffee-400 hover:bg-stone-50/50 transition-colors flex flex-col md:flex-row justify-between gap-4 cursor-pointer"
                    title="Klik untuk detail struk"
                  >
                    <div className="space-y-1.5 flex-1 text-xs text-left">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-coffee-950">
                          {tx.table ? tx.table.table_number : 'Takeaway / POS'}
                        </span>
                        <span className="text-[10px] bg-stone-100 text-stone-500 font-bold px-1.5 py-0.5 rounded">
                          {tx.invoice_number}
                        </span>
                        <span className="text-[10px] bg-emerald-50 text-emerald-700 font-extrabold px-1.5 py-0.5 rounded capitalize">
                          {tx.payment_method}
                        </span>
                      </div>
                      <p className="text-[10px] text-stone-400 font-semibold">Waktu: {new Date(tx.created_at).toLocaleTimeString('id-ID')}</p>
                      <p className="font-semibold text-stone-600">Pelanggan: <span className="font-bold text-stone-900">{tx.customer_name}</span></p>
                      
                      <div className="pt-2 space-y-1 border-t border-stone-100">
                        {tx.order_items?.map((item: any, i: number) => (
                          <div key={i} className="flex justify-between font-medium text-stone-700">
                            <span>{item.qty}x {item.product?.name || item.name || 'Produk'}</span>
                            <span className="text-stone-500">Rp {Number(item.price).toLocaleString('id-ID')}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col justify-between items-end gap-3 flex-shrink-0">
                      <div className="text-right">
                        <span className="text-[10px] text-stone-400 font-bold block">TOTAL BAYAR</span>
                        <span className="text-sm font-black text-coffee-950">Rp {Number(tx.total).toLocaleString('id-ID')}</span>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setCheckoutSuccessOrder(tx);
                          setTimeout(() => {
                            window.print();
                          }, 200);
                        }}
                        className="py-1.5 px-3 bg-white border border-stone-250 hover:bg-stone-50 text-stone-750 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Cetak Struk
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hidden printable thermal receipt template (Renders only on window.print()) */}
      {checkoutSuccessOrder && (
        <div id="thermal-receipt" className="print-only">
          <div style={{ textAlign: 'center', marginBottom: '15px' }}>
            <h2 style={{ margin: '0', fontSize: '16px', fontWeight: 'bold' }}>ESPRESSOFLOW COFFEE</h2>
            <p style={{ margin: '2px 0 0 0', fontSize: '10px' }}>Jl. Kopi Harum No. 45, Bandung</p>
            <p style={{ margin: '2px 0 0 0', fontSize: '9px' }}>Telp: 0812-3456-7890</p>
          </div>

          <div style={{ fontSize: '10px', margin: '10px 0', borderBottom: '1px dashed #000', paddingBottom: '5px' }}>
            <div>Inv: {checkoutSuccessOrder.invoice_number}</div>
            <div>Tgl: {new Date(checkoutSuccessOrder.created_at).toLocaleString('id-ID')}</div>
            <div>Kasir: {checkoutSuccessOrder.customer_name ? 'POS Operator' : 'Self Order'}</div>
            <div>Meja: {checkoutSuccessOrder.table ? checkoutSuccessOrder.table.table_number : 'QR/Takeaway'}</div>
            <div>Nama: {checkoutSuccessOrder.customer_name}</div>
          </div>

          {/* Receipt Items list */}
          <div style={{ fontSize: '10px', borderBottom: '1px dashed #000', paddingBottom: '5px' }}>
            {(checkoutSuccessOrder.items || checkoutSuccessOrder.order_items || [])?.map((item: any, idx: number) => {
              const productName = item.product?.name || item.name || 'Produk';
              const productPrice = Number(item.price || item.product?.price || 0);
              const qty = Number(item.qty || 0);
              const totalItemPrice = productPrice * qty;
              const notes = item.notes || '';
              const key = item.product?.id || item.id || idx;

              return (
                <div key={key} style={{ marginBottom: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                    <span>{productName}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#333' }}>
                    <span>{qty} x Rp {productPrice.toLocaleString('id-ID')}</span>
                    <span>Rp {totalItemPrice.toLocaleString('id-ID')}</span>
                  </div>
                  {notes && (
                    <div style={{ fontSize: '8px', fontStyle: 'italic', paddingLeft: '5px' }}>
                      * Catatan: {notes}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Receipt Sums */}
          <div style={{ fontSize: '10px', marginTop: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal:</span>
              <span>Rp {Number(checkoutSuccessOrder.subtotal).toLocaleString('id-ID')}</span>
            </div>
            {Number(checkoutSuccessOrder.subtotal) + Number(checkoutSuccessOrder.tax) - Number(checkoutSuccessOrder.total) > 0.01 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Diskon:</span>
                <span>-Rp {(Number(checkoutSuccessOrder.subtotal) + Number(checkoutSuccessOrder.tax) - Number(checkoutSuccessOrder.total)).toLocaleString('id-ID')}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Pajak (10%):</span>
              <span>Rp {Number(checkoutSuccessOrder.tax).toLocaleString('id-ID')}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '12px', marginTop: '5px', borderTop: '1px dashed #000', paddingTop: '4px' }}>
              <span>Total:</span>
              <span>Rp {Number(checkoutSuccessOrder.total).toLocaleString('id-ID')}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', marginTop: '3px' }}>
              <span>Metode Bayar:</span>
              <span style={{ textTransform: 'uppercase' }}>{checkoutSuccessOrder.payment_method}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px' }}>
              <span>Status:</span>
              <span>LUNAS</span>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '9px', fontStyle: 'italic' }}>
            <p style={{ margin: '0' }}>Terima kasih atas kunjungan Anda!</p>
            <p style={{ margin: '2px 0 0 0' }}>EspressoFlow - UMKM Maju Bersama</p>
          </div>
        </div>
      )}
    </div>
  );
}
