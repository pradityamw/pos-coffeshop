const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// 1. Read environment variables from .env.local or .env
let envText = '';
try {
  envText = fs.readFileSync(path.resolve(__dirname, '../.env.local'), 'utf-8');
} catch (e) {
  try {
    envText = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf-8');
  } catch (err) {
    console.error("Gagal membaca file .env.local atau .env. Pastikan file tersebut ada di root proyek!");
    process.exit(1);
  }
}

const getEnvVar = (name) => {
  const match = envText.match(new RegExp(`^${name}\\s*=\\s*(.*)$`, 'm'));
  return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
};

const supabaseUrl = getEnvVar('NEXT_PUBLIC_SUPABASE_URL');
const supabaseServiceKey = getEnvVar('SUPABASE_SERVICE_ROLE_KEY');

if (!supabaseUrl || !supabaseServiceKey || supabaseUrl.includes('your-supabase')) {
  console.error("Kredensial Supabase di file .env.local masih default atau tidak lengkap!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// 2. Predefined Categories (matching SQL seeds)
const catCoffee = 'c0000000-0000-0000-0000-000000000001';
const catTeaMilk = 'c0000000-0000-0000-0000-000000000002';
const catNonCoffee = 'c0000000-0000-0000-0000-000000000003';

// 3. Beverage Products list to insert
const beverages = [
  { category_id: catCoffee, barcode: 'COF001', name: 'Manual Brew', price: 25000, description: 'Traditional manual brewed coffee of selected single origin beans' },
  { category_id: catCoffee, barcode: 'COF002', name: 'V60', price: 28000, description: 'Clean and bright V60 filter brew coffee' },
  { category_id: catCoffee, barcode: 'COF003', name: 'Americano', price: 20000, description: 'Classic espresso shot diluted with warm water' },
  { category_id: catCoffee, barcode: 'COF004', name: 'Long Black', price: 20000, description: 'Espresso double shot pulled over hot water for a thicker crema' },
  { category_id: catCoffee, barcode: 'COF005', name: 'Caffe Latte', price: 25000, description: 'Smooth espresso with rich steamed milk and a thin foam cap' },
  { category_id: catCoffee, barcode: 'COF006', name: 'Capuchino', price: 25000, description: 'Balanced espresso with equal parts steamed milk and milk foam' },
  { category_id: catCoffee, barcode: 'COF007', name: 'Kopi Gula Aren', price: 22000, description: 'Signature iced coffee sweetened with Indonesian organic palm sugar' },
  { category_id: catCoffee, barcode: 'COF008', name: 'Butter Schouch', price: 28000, description: 'Rich espresso with creamy butterscotch syrup' },
  { category_id: catCoffee, barcode: 'COF009', name: 'Hazelnut Latte', price: 26000, description: 'Steamed milk and espresso infused with sweet hazelnut syrup' },
  { category_id: catCoffee, barcode: 'COF010', name: 'Caramel Latte', price: 27000, description: 'Delicious coffee latte topped with caramel drizzle and syrup' },
  { category_id: catNonCoffee, barcode: 'NCF001', name: 'Regal Milkshake', price: 24000, description: 'Creamy milk blend topped with crunchy Marie Regal crumbs' },
  { category_id: catCoffee, barcode: 'COF011', name: 'Berry Cano', price: 26000, description: 'Refreshing iced americano combined with sweet strawberry/berry notes' },
  { category_id: catCoffee, barcode: 'COF012', name: 'Kopi Susu Classic', price: 18000, description: 'Our basic milk coffee blend, simple and tasty' },
  { category_id: catNonCoffee, barcode: 'NCF002', name: 'Matcha Creamy Latte', price: 26000, description: 'Premium ground green tea leaves whisked with steamed milk' },
  { category_id: catNonCoffee, barcode: 'NCF003', name: 'Vanilla Shake', price: 24000, description: 'Sweet vanilla bean essence blended with ice cream and fresh milk' },
  { category_id: catNonCoffee, barcode: 'NCF004', name: 'Premium Chocolate', price: 25000, description: 'Thick dark Belgian chocolate blend with steamed milk' },
  { category_id: catNonCoffee, barcode: 'NCF005', name: 'Red Velvet Latte', price: 26000, description: 'Sweet cake crumb-inspired red velvet latte drink' },
  { category_id: catTeaMilk, barcode: 'TEA001', name: 'Leci Tea (Iced)', price: 22000, description: 'Brewed black tea mixed with sweet lychee syrup and fresh fruits' },
  { category_id: catTeaMilk, barcode: 'TEA002', name: 'Yakult Tea Series', price: 24000, description: 'Tangy and probiotic Yakult beverage mixed with refreshing fruit tea' },
  { category_id: catTeaMilk, barcode: 'TEA003', name: 'Lemon Tea (Hot/Iced)', price: 18000, description: 'Classic citrusy black tea brewed with fresh lemon juice' },
  { category_id: catNonCoffee, barcode: 'NCF006', name: 'Milkshake Series (Oreo)', price: 28000, description: 'Thick whipped milkshake blended with chocolate cookie chunks' },
];

async function seed() {
  console.log("Menghubungkan ke Supabase di: ", supabaseUrl);
  console.log("Memulai pengisian data menu minuman...");

  for (const bev of beverages) {
    const productData = {
      category_id: bev.category_id,
      barcode: bev.barcode,
      name: bev.name,
      price: bev.price,
      description: bev.description,
      stock: 100, // Default stock for testing
      is_active: true
    };

    const { data, error } = await supabase
      .from('products')
      .upsert(productData, { onConflict: 'barcode' })
      .select();

    if (error) {
      console.error(`❌ Gagal memasukkan "${bev.name}":`, error.message);
    } else {
      console.log(`✅ Sukses memasukkan/memperbarui: "${bev.name}" - Rp ${bev.price}`);
    }
  }

  console.log("\nProses pengisian database (seeding) selesai!");
}

seed();
