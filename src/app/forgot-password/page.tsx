'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as zod from 'zod';
import { Coffee, Mail, Loader2, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/toast';
import Link from 'next/link';

const forgotPasswordSchema = zod.object({
  email: zod.string().min(1, 'Email wajib diisi').email('Format email tidak valid'),
});

type ForgotPasswordFormValues = zod.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      setSuccess(true);
      toast.success('Link reset password telah dikirim ke email Anda!');
    } catch (err: any) {
      console.error(err);
      toast.error('Terjadi kesalahan sistem');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-coffee-50 p-4 sm:p-6 md:p-8 relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-coffee-100 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2 opacity-70"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-coffee-200/50 rounded-full blur-3xl translate-x-1/2 translate-y-1/2 opacity-70"></div>

      <div className="w-full max-w-md bg-white border border-coffee-200/50 rounded-2xl shadow-xl overflow-hidden z-10">
        <div className="p-8">
          {/* Logo & Header */}
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-12 h-12 rounded-xl bg-coffee-700 flex items-center justify-center text-white mb-4 shadow-md shadow-coffee-700/20">
              <Coffee className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-coffee-950">Lupa Password?</h1>
            <p className="text-sm text-stone-500 mt-1">
              Masukkan email Anda dan kami akan mengirimkan instruksi pemulihan.
            </p>
          </div>

          {success ? (
            <div className="text-center space-y-4">
              <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl text-sm leading-relaxed">
                Instruksi reset password telah berhasil dikirim ke alamat email Anda. Silakan periksa kotak masuk atau folder spam Anda.
              </div>
              <Link
                href="/login"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-medium text-sm transition-all shadow-md shadow-coffee-700/10 hover:shadow-lg"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Halaman Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              {/* Email Field */}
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
                    {...register('email')}
                    placeholder="name@coffeeshop.com"
                    className={`w-full pl-10 pr-4 py-2.5 bg-stone-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-sm ${
                      errors.email ? 'border-red-500 ring-red-500/10' : 'border-stone-200'
                    }`}
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-red-500 mt-1.5">{errors.email.message}</p>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-coffee-700 hover:bg-coffee-800 disabled:bg-coffee-600/70 text-white rounded-xl font-medium text-sm transition-all duration-200 shadow-md shadow-coffee-700/10 hover:shadow-lg disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Kirim Email Pemulihan'
                )}
              </button>

              <div className="text-center pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-800 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Kembali ke Halaman Login
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
