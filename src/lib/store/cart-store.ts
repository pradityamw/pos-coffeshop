import { create } from 'zustand';
import { Product, PaymentMethod } from '@/types';

export interface CartItem {
  product: Product;
  qty: number;
  notes: string;
}

interface CartState {
  items: CartItem[];
  tableId: string | null;
  tableNumber: string | null;
  customerName: string;
  discount: number; // percentage (e.g. 10 = 10%)
  taxRate: number; // rate (e.g. 0.1 = 10%)
  paymentMethod: PaymentMethod;
  addItem: (product: Product, qty?: number, notes?: string) => void;
  removeItem: (productId: string) => void;
  updateQty: (productId: string, qty: number) => void;
  updateNotes: (productId: string, notes: string) => void;
  setTable: (tableId: string | null, tableNumber: string | null) => void;
  setCustomerName: (name: string) => void;
  setDiscount: (discount: number) => void;
  setTaxRate: (taxRate: number) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  clearCart: () => void;
  getSubtotal: () => number;
  getTax: () => number;
  getTotal: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  tableId: null,
  tableNumber: null,
  customerName: '',
  discount: 0,
  taxRate: 0.1, // Default 10% tax in Indonesia (PPN)
  paymentMethod: 'cash',
  
  addItem: (product, qty = 1, notes = '') => {
    const items = get().items;
    const existingIndex = items.findIndex((item) => item.product.id === product.id);

    if (existingIndex > -1) {
      const updatedItems = [...items];
      updatedItems[existingIndex].qty += qty;
      if (notes) {
        updatedItems[existingIndex].notes = notes;
      }
      set({ items: updatedItems });
    } else {
      set({ items: [...items, { product, qty, notes }] });
    }
  },

  removeItem: (productId) => {
    set({ items: get().items.filter((item) => item.product.id !== productId) });
  },

  updateQty: (productId, qty) => {
    if (qty <= 0) {
      get().removeItem(productId);
      return;
    }
    set({
      items: get().items.map((item) =>
        item.product.id === productId ? { ...item, qty } : item
      ),
    });
  },

  updateNotes: (productId, notes) => {
    set({
      items: get().items.map((item) =>
        item.product.id === productId ? { ...item, notes } : item
      ),
    });
  },

  setTable: (tableId, tableNumber) => set({ tableId, tableNumber }),
  setCustomerName: (customerName) => set({ customerName }),
  setDiscount: (discount) => set({ discount: Math.max(0, Math.min(100, discount)) }),
  setTaxRate: (taxRate) => set({ taxRate }),
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  
  clearCart: () =>
    set({
      items: [],
      tableId: null,
      tableNumber: null,
      customerName: '',
      discount: 0,
      paymentMethod: 'cash',
    }),

  getSubtotal: () => {
    return get().items.reduce((sum, item) => sum + Number(item.product.price) * item.qty, 0);
  },

  getTax: () => {
    const subtotal = get().getSubtotal();
    const discountAmount = subtotal * (get().discount / 100);
    const taxableAmount = subtotal - discountAmount;
    return taxableAmount * get().taxRate;
  },

  getTotal: () => {
    const subtotal = get().getSubtotal();
    const discountAmount = subtotal * (get().discount / 100);
    const taxAmount = get().getTax();
    return subtotal - discountAmount + taxAmount;
  },
}));
