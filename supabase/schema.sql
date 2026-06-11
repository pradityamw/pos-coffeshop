-- COFFEE SHOP MANAGEMENT SYSTEM DATABASE SCHEMA

-- 1. Profiles (syncs with Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    fullname TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'cashier', 'kitchen', 'waiter')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Categories
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Products
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    barcode TEXT UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Tables (QR Ordering)
CREATE TABLE IF NOT EXISTS public.tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_number TEXT UNIQUE NOT NULL,
    qr_code TEXT,
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'reserved')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Orders
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number TEXT UNIQUE NOT NULL,
    table_id UUID REFERENCES public.tables(id) ON DELETE SET NULL,
    customer_name TEXT,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
    tax NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (tax >= 0),
    total NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (total >= 0),
    payment_method TEXT CHECK (payment_method IN ('cash', 'qris', 'transfer')),
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
    order_status TEXT NOT NULL DEFAULT 'new' CHECK (order_status IN ('new', 'preparing', 'ready', 'completed', 'cancelled')),
    is_continued BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Order Items
CREATE TABLE IF NOT EXISTS public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    qty INT NOT NULL DEFAULT 1 CHECK (qty > 0),
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    notes TEXT
);

-- 7. Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    category TEXT NOT NULL CHECK (category IN ('operational', 'ingredients', 'salary')),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ENABLE ROW LEVEL SECURITY
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- HELPER ROLE FUNCTION
CREATE OR REPLACE FUNCTION public.get_user_role(user_id UUID)
RETURNS TEXT AS $$
    SELECT role FROM public.profiles WHERE id = user_id;
$$ LANGUAGE sql SECURITY DEFINER;

-- RLS POLICIES

-- Profiles RLS
CREATE POLICY "Profiles are viewable by authenticated users" 
ON public.profiles FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Owners can manage all profiles" 
ON public.profiles FOR ALL 
TO authenticated 
USING (public.get_user_role(auth.uid()) = 'owner')
WITH CHECK (public.get_user_role(auth.uid()) = 'owner');

CREATE POLICY "Users can update their own profile" 
ON public.profiles FOR UPDATE 
TO authenticated 
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Categories RLS
CREATE POLICY "Categories are readable by everyone" 
ON public.categories FOR SELECT 
TO public 
USING (true);

CREATE POLICY "Owners can manage categories" 
ON public.categories FOR ALL 
TO authenticated 
USING (public.get_user_role(auth.uid()) = 'owner')
WITH CHECK (public.get_user_role(auth.uid()) = 'owner');

-- Products RLS
CREATE POLICY "Products are readable by everyone" 
ON public.products FOR SELECT 
TO public 
USING (true);

CREATE POLICY "Owners can manage products" 
ON public.products FOR ALL 
TO authenticated 
USING (public.get_user_role(auth.uid()) = 'owner')
WITH CHECK (public.get_user_role(auth.uid()) = 'owner');

-- Tables RLS
CREATE POLICY "Tables are readable by everyone" 
ON public.tables FOR SELECT 
TO public 
USING (true);

CREATE POLICY "Owners can manage tables" 
ON public.tables FOR ALL 
TO authenticated 
USING (public.get_user_role(auth.uid()) = 'owner')
WITH CHECK (public.get_user_role(auth.uid()) = 'owner');

-- Orders RLS
CREATE POLICY "Orders are readable by authenticated users and anonymous (for QR)" 
ON public.orders FOR SELECT 
TO public 
USING (true);

CREATE POLICY "Orders can be created by anyone" 
ON public.orders FOR INSERT 
TO public 
WITH CHECK (true);

CREATE POLICY "Orders can be updated by staff" 
ON public.orders FOR UPDATE 
TO public 
USING (true)
WITH CHECK (true);

-- Order Items RLS
CREATE POLICY "Order items are readable by everyone" 
ON public.order_items FOR SELECT 
TO public 
USING (true);

CREATE POLICY "Order items can be created by anyone" 
ON public.order_items FOR INSERT 
TO public 
WITH CHECK (true);

CREATE POLICY "Order items can be updated by staff" 
ON public.order_items FOR UPDATE 
TO public 
USING (true)
WITH CHECK (true);

-- Expenses RLS
CREATE POLICY "Expenses are manageble by owners only" 
ON public.expenses FOR ALL 
TO authenticated 
USING (public.get_user_role(auth.uid()) = 'owner')
WITH CHECK (public.get_user_role(auth.uid()) = 'owner');

-- AUTH TRIGGER SYNCING PROFILE
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, fullname, email, role)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'fullname', new.raw_user_meta_data->>'email', 'User'),
    new.email,
    COALESCE(new.raw_user_meta_data->>'role', 'cashier')
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ENABLE REALTIME REPLICATION FOR ORDERS, ORDER ITEMS, AND TABLES
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.order_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tables;

-- SEED DATA

-- Categories
INSERT INTO public.categories (id, name) VALUES
('c0000000-0000-0000-0000-000000000001', 'Coffee'),
('c0000000-0000-0000-0000-000000000002', 'Tea & Milk'),
('c0000000-0000-0000-0000-000000000003', 'Non-Coffee'),
('c0000000-0000-0000-0000-000000000004', 'Pastry & Bakery'),
('c0000000-0000-0000-0000-000000000005', 'Main Course')
ON CONFLICT (name) DO NOTHING;

-- Products
INSERT INTO public.products (id, category_id, barcode, name, description, price, stock, is_active, image_url) VALUES
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '8991234567890', 'Espresso Double', 'Rich and concentrated double shot espresso', 18000.00, 999, true, 'https://images.unsplash.com/photo-1510707577719-07f13625edd0?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', '8991234567891', 'Iced Americano', 'Espresso shots diluted with cold water and ice', 22000.00, 999, true, 'https://images.unsplash.com/photo-1551046713-bc47f9f3cdc0?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '8991234567892', 'Hot Cappuccino', 'Espresso with steamed milk and a thick layer of foam', 26000.00, 999, true, 'https://images.unsplash.com/photo-1534778101976-62847782c213?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001', '8991234567893', 'Kopi Susu Gula Aren', 'Local favorite signature iced coffee with palm sugar', 24000.00, 150, true, 'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002', '8991234567894', 'Matcha Latte', 'Premium Japanese green tea with steamed milk', 28000.00, 100, true, 'https://images.unsplash.com/photo-1536256263959-770b48d82b0a?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000002', '8991234567895', 'Classic Earl Grey Tea', 'Fragrant black tea infused with bergamot orange', 20000.00, 200, true, 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000003', '8991234567896', 'Iced Chocolate Premium', 'Rich dark Belgian chocolate with fresh milk and ice', 28000.00, 120, true, 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000004', '8991234567897', 'Butter Croissant', 'Flaky, buttery, and freshly baked classic French pastry', 20000.00, 30, true, 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000009', 'c0000000-0000-0000-0000-000000000004', '8991234567898', 'Cinnamon Roll', 'Sweet pastry roll filled with cinnamon and cream cheese frosting', 25000.00, 20, true, 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=500&auto=format&fit=crop&q=60'),
('a0000000-0000-0000-0000-000000000010', 'c0000000-0000-0000-0000-000000000005', '8991234567899', 'Nasi Goreng Kampung', 'Traditional fried rice served with chicken, egg, and crackers', 35000.00, 50, true, 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=500&auto=format&fit=crop&q=60')
ON CONFLICT (barcode) DO NOTHING;

-- Tables
INSERT INTO public.tables (table_number, qr_code, status) VALUES
('Meja 1', 'table-1', 'available'),
('Meja 2', 'table-2', 'available'),
('Meja 3', 'table-3', 'available'),
('Meja 4', 'table-4', 'available'),
('Meja 5', 'table-5', 'available'),
('Meja 6', 'table-6', 'available'),
('Meja 7', 'table-7', 'available'),
('Meja 8', 'table-8', 'available'),
('Meja 9', 'table-9', 'available'),
('Meja 10', 'table-10', 'available')
ON CONFLICT (table_number) DO NOTHING;
