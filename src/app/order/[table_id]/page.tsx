import React from 'react';
import { supabase } from '@/lib/supabase';
import OrderClient from './order-client';
import { Table, Category, Product } from '@/types';

interface OrderPageProps {
  params: Promise<{ table_id: string }>;
}

export default async function OrderPage({ params }: OrderPageProps) {
  const { table_id: tableIdParam } = await params;

  // 1. Fetch table data
  const { data: tableData } = await supabase
    .from('tables')
    .select('*')
    .eq('qr_code', tableIdParam)
    .maybeSingle();

  const table = tableData as Table | null;

  // 2. Fetch categories
  const { data: categoriesData } = await supabase
    .from('categories')
    .select('*')
    .order('name');
  
  const categories = (categoriesData || []) as Category[];

  // 3. Fetch active products
  const { data: productsData } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('name');

  const products = (productsData || []) as Product[];

  return (
    <OrderClient
      table={table}
      categories={categories}
      products={products}
      tableIdParam={tableIdParam}
    />
  );
}
