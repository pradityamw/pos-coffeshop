const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Read .env.local manually to parse variables
const envPath = path.join(__dirname, '.env.local');
let supabaseUrl = '';
let supabaseServiceKey = '';

if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  const lines = envContent.split('\n');
  for (const line of lines) {
    const matchUrl = line.match(/^\s*NEXT_PUBLIC_SUPABASE_URL\s*=\s*(.*?)\s*$/);
    if (matchUrl) supabaseUrl = matchUrl[1].trim();
    const matchKey = line.match(/^\s*SUPABASE_SERVICE_ROLE_KEY\s*=\s*(.*?)\s*$/);
    if (matchKey) supabaseServiceKey = matchKey[1].trim();
  }
}

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Error: NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY tidak ditemukan di .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const defaultEmail = 'owner@coffeeshop.com';
const defaultPassword = 'password123';
const defaultFullname = 'Owner Utama';
const defaultRole = 'owner';

async function main() {
  console.log("Menghubungkan ke Supabase...");
  console.log(`Membuat user owner dengan email: ${defaultEmail}...`);
  
  const { data, error } = await supabase.auth.admin.createUser({
    email: defaultEmail,
    password: defaultPassword,
    email_confirm: true,
    user_metadata: { 
      fullname: defaultFullname, 
      role: defaultRole 
    }
  });

  if (error) {
    if (error.message.includes("already registered") || error.message.includes("already exists")) {
      console.log(`\n⚠️ User dengan email ${defaultEmail} sudah terdaftar!`);
      console.log(`Silakan login dengan kredensial berikut:`);
      console.log(`📧 Email: ${defaultEmail}`);
      console.log(`🔑 Password: ${defaultPassword}`);
    } else {
      console.error("\nGagal membuat user:", error.message);
    }
    return;
  }

  console.log(`\n✅ Berhasil membuat akun Owner!`);
  console.log(`Silakan gunakan kredensial berikut untuk login di localhost:3005:`);
  console.log(`📧 Email: ${defaultEmail}`);
  console.log(`🔑 Password: ${defaultPassword}`);
  console.log(`👤 Role: ${defaultRole}`);
}

main().catch(console.error);
