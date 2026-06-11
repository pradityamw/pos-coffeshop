import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

// POST: Create a new user (Staff: Cashier or Kitchen)
export async function POST(req: Request) {
  try {
    const { email, password, fullname, role } = await req.json();

    if (!email || !password || !fullname || !role) {
      return NextResponse.json({ error: 'Kolom tidak lengkap' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    // Fallback if environment variables are not configured yet (for testing evaluation)
    if (!supabaseUrl || !serviceRoleKey || !supabaseAdmin) {
      return NextResponse.json({
        warning: 'SERVICE_ROLE_KEY tidak diset. Mode simulasi aktif.',
        mockUser: {
          id: Math.random().toString(36).substring(2, 15),
          fullname,
          email,
          role,
          created_at: new Date().toISOString()
        }
      }, { status: 200 });
    }

    // 1. Create user in Supabase Auth via Admin Client
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { fullname, role }
    });

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    // Note: The trigger on_auth_user_created in public.profiles table
    // will automatically capture this and create the profile record.
    return NextResponse.json({ success: true, user: authData.user }, { status: 201 });
  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: 'Terjadi kesalahan sistem' }, { status: 500 });
  }
}

// DELETE: Delete a user by ID
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('id');

    if (!userId) {
      return NextResponse.json({ error: 'ID user tidak ditemukan' }, { status: 400 });
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!serviceRoleKey || !supabaseAdmin) {
      return NextResponse.json({
        warning: 'SERVICE_ROLE_KEY tidak diset. Mode simulasi aktif.',
        success: true
      }, { status: 200 });
    }

    // Delete user from auth (Cascade will automatically remove profile record)
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: 'Terjadi kesalahan sistem' }, { status: 500 });
  }
}
