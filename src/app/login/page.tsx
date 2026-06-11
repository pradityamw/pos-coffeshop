'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as zod from 'zod';
import { Coffee, Mail, Lock, Loader2, ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/lib/store/auth-store';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/toast';

const loginSchema = zod.object({
  email: zod.string().min(1, 'Email wajib diisi').email('Format email tidak valid'),
  password: zod.string().min(6, 'Password minimal 6 karakter'),
});

type LoginFormValues = zod.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { profile, loading: authLoading, setProfile } = useAuthStore();
  const [submitting, setSubmitting] = useState(false);

  // If already logged in, redirect to respective home screen
  useEffect(() => {
    if (profile) {
      if (profile.role === 'owner') router.replace('/dashboard');
      else if (profile.role === 'cashier') router.replace('/dashboard/pos');
      else if (profile.role === 'kitchen') router.replace('/dashboard/kds');
      else if (profile.role === 'waiter') router.replace('/dashboard/waiter');
    }
  }, [profile, router]);

  // Login Form Hook
  const {
    register: loginRegister,
    handleSubmit: handleLoginSubmit,
    formState: { errors: loginErrors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onLoginSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';

      // Mode Simulasi Offline (Jika Kunci Supabase belum disetup)
      if (!supabaseUrl || supabaseUrl.includes('your-supabase-url') || supabaseUrl === '') {
        let role: 'owner' | 'cashier' | 'kitchen' | 'waiter' = 'owner';
        let name = 'Owner Demo';

        if (values.email.toLowerCase().includes('kasir') || values.email.toLowerCase().includes('cashier')) {
          role = 'cashier';
          name = 'Kasir Demo';
        } else if (values.email.toLowerCase().includes('dapur') || values.email.toLowerCase().includes('kitchen')) {
          role = 'kitchen';
          name = 'Kitchen Demo';
        } else if (values.email.toLowerCase().includes('pelayan') || values.email.toLowerCase().includes('waiter')) {
          role = 'waiter';
          name = 'Pelayan Demo';
        }

        const mockProfile = {
          id: 'mock-user-id-' + role,
          fullname: name,
          email: values.email,
          role,
          created_at: new Date().toISOString()
        };

        setProfile(mockProfile);
        toast.success(`[Mode Simulasi] Masuk sebagai ${name}`);
        
        if (role === 'owner') router.replace('/dashboard');
        else if (role === 'cashier') router.replace('/dashboard/pos');
        else if (role === 'kitchen') router.replace('/dashboard/kds');
        else if (role === 'waiter') router.replace('/dashboard/waiter');
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });

      if (error) {
        toast.error(error.message === 'Invalid login credentials' 
          ? 'Email atau password salah' 
          : error.message);
        return;
      }

      if (data?.user) {
        // Fetch user profile
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profileError || !profileData) {
          toast.error('Profil pengguna tidak ditemukan');
          return;
        }

        setProfile(profileData);
        toast.success(`Selamat datang kembali, ${profileData.fullname}!`);
        
        // Redirect will happen in useEffect or manually here
        const role = profileData.role;
        if (role === 'owner') router.replace('/dashboard');
        else if (role === 'cashier') router.replace('/dashboard/pos');
        else if (role === 'kitchen') router.replace('/dashboard/kds');
        else if (role === 'waiter') router.replace('/dashboard/waiter');
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Terjadi kesalahan sistem');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return null;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-coffee-50 p-4 sm:p-6 md:p-8 relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-coffee-100 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2 opacity-70"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-coffee-200/50 rounded-full blur-3xl translate-x-1/2 translate-y-1/2 opacity-70"></div>

      <div className="w-full max-w-md bg-white border border-coffee-200/50 rounded-2xl shadow-xl overflow-hidden z-10 transition-all duration-300">
        <div className="p-8">
          {/* Logo & Header */}
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-12 h-12 rounded-xl bg-coffee-700 flex items-center justify-center text-white mb-3 shadow-md shadow-coffee-700/20">
              <Coffee className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-coffee-950">Royall Coffe</h1>
            <p className="text-sm text-stone-500 mt-1">Coffee Shop POS & Management System</p>
          </div>

          {/* LOGIN FORM */}
          <form onSubmit={handleLoginSubmit(onLoginSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2">
                Alamat Email
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  type="email"
                  {...loginRegister('email')}
                  placeholder="name@coffeeshop.com"
                  className={`w-full pl-10 pr-4 py-2.5 bg-stone-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-sm ${
                    loginErrors.email ? 'border-red-500 ring-red-500/10' : 'border-stone-200'
                  }`}
                />
              </div>
              {loginErrors.email && (
                <p className="text-xs text-red-500 mt-1.5">{loginErrors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider">
                  Password
                </label>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  type="password"
                  {...loginRegister('password')}
                  placeholder="••••••••"
                  className={`w-full pl-10 pr-4 py-2.5 bg-stone-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-sm ${
                    loginErrors.password ? 'border-red-500 ring-red-500/10' : 'border-stone-200'
                  }`}
                />
              </div>
              {loginErrors.password && (
                <p className="text-xs text-red-500 mt-1.5">{loginErrors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-coffee-700 hover:bg-coffee-800 disabled:bg-coffee-600/70 text-white rounded-xl font-medium text-sm transition-all duration-200 shadow-md shadow-coffee-700/10 hover:shadow-lg disabled:cursor-not-allowed group pt-3 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Masuk ke Sistem
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>
        
        {/* Footer */}
        <div className="px-8 py-4 bg-stone-50 border-t border-stone-100 text-center">
          <p className="text-xs text-stone-400 leading-normal">
            Akses sistem POS & Manajemen Royall Coffe. Silakan hubungi Owner/Admin jika belum memiliki akun.
          </p>
        </div>
      </div>
    </div>
  );
}
