export type UserRole = 'owner' | 'cashier' | 'kitchen' | 'waiter';

export interface Profile {
  id: string;
  fullname: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  created_at: string;
}

export interface Product {
  id: string;
  category_id: string | null;
  barcode: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  price: number;
  stock: number;
  is_active: boolean;
  created_at: string;
}

export type TableStatus = 'available' | 'occupied' | 'reserved';

export interface Table {
  id: string;
  table_number: string;
  qr_code: string | null;
  status: TableStatus;
  calling_waiter?: boolean | null;
  created_at: string;
}

export type PaymentMethod = 'cash' | 'qris' | 'transfer';
export type PaymentStatus = 'unpaid' | 'paid';
export type OrderStatus = 'new' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export interface Order {
  id: string;
  invoice_number: string;
  table_id: string | null;
  customer_name: string | null;
  subtotal: number;
  tax: number;
  total: number;
  payment_method: PaymentMethod | null;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  is_continued?: boolean;
  created_at: string;
  // Join properties
  table?: Table | null;
  order_items?: OrderItem[];
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  qty: number;
  price: number;
  subtotal: number;
  notes: string | null;
  // Join property
  product?: Product | null;
}

export type ExpenseCategory = 'operational' | 'ingredients' | 'salary';

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  expense_date: string;
  created_at: string;
}

export interface CartItem {
  product: Product;
  qty: number;
  notes: string;
}
