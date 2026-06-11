'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/lib/store/auth-store';
import { UserRole } from '@/types';
import { Coffee } from 'lucide-react';

interface AuthGuardProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export function AuthGuard({ children, allowedRoles }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { profile, loading, initialized } = useAuthStore();

  useEffect(() => {
    if (!initialized || loading) return;

    if (!profile) {
      router.replace('/login');
      return;
    }

    if (allowedRoles && !allowedRoles.includes(profile.role)) {
      // Redirect to their default dashboard home
      if (profile.role === 'owner') {
        router.replace('/dashboard');
      } else if (profile.role === 'cashier') {
        router.replace('/dashboard/pos');
      } else if (profile.role === 'kitchen') {
        router.replace('/dashboard/kds');
      } else if (profile.role === 'waiter') {
        router.replace('/dashboard/waiter');
      } else {
        router.replace('/login');
      }
    }

  }, [profile, loading, initialized, allowedRoles, router, pathname]);

  // Loading animation
  if (!initialized || loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-coffee-50">
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-coffee-100 animate-bounce">
            <Coffee className="w-8 h-8 text-coffee-700 animate-pulse" />
          </div>
          <div className="h-2 w-24 bg-coffee-200 rounded-full overflow-hidden">
            <div className="h-full bg-coffee-700 rounded-full animate-[loading_1.5s_ease-in-out_infinite]" style={{ width: '50%' }}></div>
          </div>
          <p className="text-sm font-medium text-coffee-800 animate-pulse">Menyiapkan halaman...</p>
        </div>
        <style jsx global>{`
          @keyframes loading {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(200%); }
          }
        `}</style>
      </div>
    );
  }

  // Not logged in or unauthorized (will be redirected in useEffect)
  if (!profile || (allowedRoles && !allowedRoles.includes(profile.role))) {
    return null;
  }

  return <>{children}</>;
}
