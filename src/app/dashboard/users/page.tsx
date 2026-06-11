'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Profile, UserRole } from '@/types';
import { 
  Users, 
  Plus, 
  Edit2, 
  Trash2, 
  Search, 
  Mail, 
  Lock, 
  UserPlus, 
  ShieldAlert,
  X,
  Check,
  RefreshCw
} from 'lucide-react';
import { toast } from '@/components/ui/toast';

export default function UsersPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);

  // Form States
  const [fullname, setFullname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('fullname');

      if (error) throw error;
      setProfiles((data || []) as Profile[]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mengambil data user / karyawan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullname.trim() || !email.trim() || !password || !role) {
      toast.error('Kolom wajib diisi');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullname: fullname.trim(),
          role
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Gagal menambahkan user');
      }

      // If in mock simulation mode
      if (result.warning) {
        console.warn(result.warning);
        
        // Directly write to profiles table as fallback simulation
        const { error: insertError } = await supabase
          .from('profiles')
          .insert({
            id: result.mockUser.id,
            fullname: result.mockUser.fullname,
            email: result.mockUser.email,
            role: result.mockUser.role
          });

        if (insertError) throw insertError;
        toast.info('Simulasi ditambahkan ke profil');
      } else {
        toast.success(`User ${fullname} berhasil didaftarkan!`);
      }

      setIsAddModalOpen(false);
      setFullname('');
      setEmail('');
      setPassword('');
      setRole('cashier');
      fetchUsers();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile || !fullname.trim() || !role) {
      toast.error('Kolom wajib diisi');
      return;
    }

    setSubmitting(true);
    try {
      // Standard profiles update is permitted by Owner RLS policy!
      const { error } = await supabase
        .from('profiles')
        .update({
          fullname: fullname.trim(),
          role
        })
        .eq('id', editingProfile.id);

      if (error) throw error;

      toast.success('Informasi profil karyawan diperbarui');
      setIsEditModalOpen(false);
      setFullname('');
      setEditingProfile(null);
      fetchUsers();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memperbarui profil');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (!confirm(`Hapus karyawan "${name}"? Karyawan ini tidak akan bisa login lagi.`)) return;

    try {
      const response = await fetch(`/api/users?id=${id}`, {
        method: 'DELETE',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Gagal menghapus user');
      }

      if (result.warning) {
        // Fallback delete profile directly for mock
        const { error: deleteError } = await supabase
          .from('profiles')
          .delete()
          .eq('id', id);

        if (deleteError) throw deleteError;
        toast.info('Simulasi dihapus dari profil');
      } else {
        toast.success('Karyawan telah dinonaktifkan dari sistem');
      }

      fetchUsers();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Gagal menonaktifkan user');
    }
  };

  const filteredProfiles = profiles.filter((p) => {
    return p.fullname.toLowerCase().includes(searchQuery.toLowerCase()) || 
           p.email.toLowerCase().includes(searchQuery.toLowerCase()) || 
           p.role.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const getRoleBadgeStyle = (userRole: UserRole) => {
    switch (userRole) {
      case 'owner':
        return 'bg-purple-50 border-purple-200 text-purple-700';
      case 'cashier':
        return 'bg-blue-50 border-blue-200 text-blue-700';
      case 'kitchen':
        return 'bg-amber-50 border-amber-200 text-amber-700';
      case 'waiter':
        return 'bg-teal-50 border-teal-200 text-teal-700';
      default:
        return 'bg-stone-50 border-stone-200 text-stone-600';
    }
  };

  const formatRoleName = (userRole: UserRole) => {
    if (userRole === 'owner') return 'Owner / Admin';
    if (userRole === 'cashier') return 'Kasir';
    if (userRole === 'kitchen') return 'Dapur / Kitchen';
    if (userRole === 'waiter') return 'Pelayan (Waiter)';
    return userRole;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-coffee-950 flex items-center gap-2">
            <Users className="w-6 h-6 text-coffee-700" />
            User Management (Karyawan)
          </h1>
          <p className="text-sm text-stone-500">Kelola akun staff kasir dan dapur yang memiliki akses ke sistem.</p>
        </div>

        <button
          onClick={() => {
            setFullname('');
            setEmail('');
            setPassword('');
            setRole('cashier');
            setIsAddModalOpen(true);
          }}
          className="flex items-center gap-2 py-2 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-xs shadow-sm transition-all"
        >
          <UserPlus className="w-4 h-4" />
          Karyawan Baru
        </button>
      </div>

      {/* Database Users Section */}
      <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4">
        {/* Search Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Cari berdasarkan nama karyawan, email, atau jabatan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-xs font-semibold"
            />
          </div>

          <button
            onClick={fetchUsers}
            className="p-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl transition-colors shadow-sm"
            title="Refresh Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto border border-stone-100 rounded-xl">
          <table className="w-full text-left border-collapse text-xs font-medium">
            <thead>
              <tr className="bg-stone-50 text-stone-500 border-b border-stone-100">
                <th className="p-3">Nama Karyawan</th>
                <th className="p-3">Alamat Email</th>
                <th className="p-3">Jabatan (Role)</th>
                <th className="p-3">Tanggal Bergabung</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <span className="inline-block w-6 h-6 border-2 border-coffee-200 border-t-coffee-700 rounded-full animate-spin"></span>
                  </td>
                </tr>
              ) : filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-stone-400">
                    Tidak ada staff ditemukan.
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((p) => (
                  <tr key={p.id} className="hover:bg-stone-50/50 transition-colors">
                    <td className="p-3 font-bold text-coffee-950">{p.fullname}</td>
                    <td className="p-3 text-stone-500 font-semibold">{p.email}</td>
                    <td className="p-3">
                      <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold ${getRoleBadgeStyle(p.role)}`}>
                        {formatRoleName(p.role)}
                      </span>
                    </td>
                    <td className="p-3 text-stone-400 font-semibold">
                      {new Date(p.created_at).toLocaleDateString('id-ID')}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingProfile(p);
                            setFullname(p.fullname);
                            setRole(p.role);
                            setIsEditModalOpen(true);
                          }}
                          className="p-1.5 hover:bg-stone-100 text-stone-500 rounded-lg transition-colors"
                          title="Edit Staff"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        
                        {p.role !== 'owner' && (
                          <button
                            onClick={() => handleDeleteUser(p.id, p.fullname)}
                            className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                            title="Hapus / Nonaktifkan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD STAFF MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">Registrasi Karyawan Baru</h3>
              <p className="text-xs text-stone-400 mt-0.5">Daftarkan akun kasir atau dapur untuk mengakses sistem POS.</p>
            </div>

            <form onSubmit={handleAddUser} className="space-y-4">
              {/* Fullname */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Nama Lengkap Karyawan
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Budi Santoso"
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Alamat Email Login
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                    <Mail className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="email"
                    required
                    placeholder="budi@coffeeshop.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Password Awal (Min 6 karakter)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>
              </div>

              {/* Role */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Jabatan Sistem (Role)
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 appearance-none font-bold text-stone-700"
                >
                  <option value="cashier">Kasir (Akses POS & Riwayat)</option>
                  <option value="kitchen">Dapur (Akses KDS Order Antrean)</option>
                  <option value="waiter">Pelayan (Akses Panggilan & Konfirmasi Pembayaran)</option>
                  <option value="owner">Owner (Akses Penuh Seluruh Menu)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Daftarkan Staff
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STAFF MODAL */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => setIsEditModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">Edit Profil Karyawan</h3>
              <p className="text-xs text-stone-400 mt-0.5">Ubah nama lengkap atau jabatan staff terpilih.</p>
            </div>

            <form onSubmit={handleEditUser} className="space-y-4">
              {/* Fullname */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Nama Lengkap Karyawan
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Budi Santoso"
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                />
              </div>

              {/* Role */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Jabatan Sistem (Role)
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  disabled={editingProfile?.role === 'owner'}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 appearance-none font-bold text-stone-700 disabled:bg-stone-100 disabled:cursor-not-allowed"
                >
                  <option value="cashier">Kasir (Akses POS & Riwayat)</option>
                  <option value="kitchen">Dapur (Akses KDS Order Antrean)</option>
                  <option value="waiter">Pelayan (Akses Panggilan & Konfirmasi Pembayaran)</option>
                  <option value="owner">Owner (Akses Penuh Seluruh Menu)</option>
                </select>
                {editingProfile?.role === 'owner' && (
                  <p className="text-[10px] text-amber-600 mt-1 flex items-center gap-1 font-semibold">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Jabatan Owner utama tidak dapat diubah dari panel karyawan.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  {submitting ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
