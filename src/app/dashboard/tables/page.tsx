'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Table, TableStatus } from '@/types';
import { 
  Plus, 
  Search, 
  Trash2, 
  Printer, 
  QrCode, 
  RefreshCw, 
  AlertCircle, 
  Check, 
  X,
  Bell
} from 'lucide-react';
import { toast } from '@/components/ui/toast';

export default function TablesPage() {
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [tableToDelete, setTableToDelete] = useState<{ id: string; name: string } | null>(null);
  
  // Form States
  const [tableNumber, setTableNumber] = useState('');
  const [qrCodeSlug, setQrCodeSlug] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Print Target
  const [printTarget, setPrintTarget] = useState<'all' | 'single' | null>(null);
  const [printTargetTable, setPrintTargetTable] = useState<Table | null>(null);

  const fetchTables = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('tables')
        .select('*');

      if (error) throw error;

      const sortedData = (data || []).sort((a, b) => {
        return a.table_number.localeCompare(b.table_number, undefined, { numeric: true });
      });
      
      setTables(sortedData as Table[]);

    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mengambil data meja');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTables();

    // Realtime channel
    const channel = supabase
      .channel('tables-manage-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        () => {
          fetchTables();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Auto-generate slug when table number changes
  const handleTableNumberChange = (value: string) => {
    setTableNumber(value);
    // Suggest slug: e.g. "Meja 11" -> "table-11", "Vip 1" -> "vip-1"
    const suggested = value
      .toLowerCase()
      .trim()
      .replace(/meja\s+/g, 'table-')
      .replace(/\s+/g, '-');
    
    // If it doesn't start with table- or has other format, just make it slug
    const finalSlug = suggested.startsWith('table-') ? suggested : `table-${suggested}`;
    setQrCodeSlug(finalSlug);
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableNumber.trim() || !qrCodeSlug.trim()) {
      toast.error('Kolom wajib diisi');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase
        .from('tables')
        .insert({
          table_number: tableNumber.trim(),
          qr_code: qrCodeSlug.trim(),
          status: 'available',
          calling_waiter: false
        });

      if (error) throw error;

      toast.success(`${tableNumber} berhasil ditambahkan!`);
      setIsAddModalOpen(false);
      setTableNumber('');
      setQrCodeSlug('');
      fetchTables();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Gagal menambahkan meja (Pastikan nomor meja unik)');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTable = async (tableId: string, name: string) => {
    try {
      const { error } = await supabase
        .from('tables')
        .delete()
        .eq('id', tableId);

      if (error) throw error;
      toast.info('Meja telah dihapus');
      fetchTables();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal menghapus meja');
    }
  };

  const handlePrintSingleQR = (table: Table) => {
    setPrintTarget('single');
    setPrintTargetTable(table);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  const handlePrintAllQR = () => {
    setPrintTarget('all');
    setPrintTargetTable(null);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  const getStatusStyle = (status: TableStatus) => {
    switch (status) {
      case 'available':
        return 'bg-emerald-50 border-emerald-200 text-emerald-700';
      case 'occupied':
        return 'bg-rose-50 border-rose-200 text-rose-700';
      case 'reserved':
        return 'bg-amber-50 border-amber-200 text-amber-700';
      default:
        return 'bg-stone-50 border-stone-200 text-stone-600';
    }
  };

  const filteredTables = tables.filter((t) => {
    return t.table_number.toLowerCase().includes(searchQuery.toLowerCase()) || 
           (t.qr_code && t.qr_code.toLowerCase().includes(searchQuery.toLowerCase()));
  });

  const getQRUrl = (slug: string | null) => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/order/${slug || ''}`;
  };

  return (
    <div className="space-y-6">
      {/* Page Header (Hidden on Print) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-coffee-950 flex items-center gap-2">
            <QrCode className="w-6 h-6 text-coffee-700" />
            Manajemen Meja & QR Code
          </h1>
          <p className="text-sm text-stone-500">Kelola daftar meja, status ketersediaan, dan generate cetakan QR code.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handlePrintAllQR}
            disabled={tables.length === 0}
            className="flex items-center gap-2 py-2 px-4 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            Cetak Semua QR
          </button>
          
          <button
            onClick={() => {
              setTableNumber('');
              setQrCodeSlug('');
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-2 py-2 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Meja Baru
          </button>
        </div>
      </div>

      {/* Main Grid View (Hidden on Print) */}
      <div className="bg-white border border-stone-200/60 rounded-2xl p-5 shadow-sm space-y-4 no-print">
        {/* Search Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Cari berdasarkan nomor meja atau slug QR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-xs font-semibold"
            />
          </div>

          <button
            onClick={fetchTables}
            className="p-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl transition-colors shadow-sm cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Card list */}
        {loading ? (
          <div className="py-24 text-center">
            <span className="inline-block w-8 h-8 border-4 border-coffee-200 border-t-coffee-700 rounded-full animate-spin"></span>
            <p className="text-xs text-stone-400 font-bold mt-2">Memuat data meja...</p>
          </div>
        ) : filteredTables.length === 0 ? (
          <div className="py-16 text-center text-stone-400 font-medium">
            Tidak ada meja ditemukan. Silakan tambahkan meja baru.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredTables.map((t) => {
              const qrUrl = getQRUrl(t.qr_code);
              const qrCodeImage = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrUrl)}`;

              return (
                <div key={t.id} className="border border-stone-200 rounded-2xl p-4 bg-stone-50/30 flex flex-col justify-between hover:shadow-md transition-shadow relative">
                  {/* Table details */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-extrabold text-coffee-950 text-base">{t.table_number}</h3>
                      <div className="flex gap-1.5 items-center">
                        {t.calling_waiter && (
                          <span className="bg-amber-500 text-white p-1 rounded-lg animate-bounce" title="Memanggil Pelayan!">
                            <Bell className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span className={`px-2.5 py-0.5 border rounded-full text-[9px] font-black uppercase tracking-wider ${getStatusStyle(t.status)}`}>
                          {t.status}
                        </span>
                      </div>
                    </div>

                    {/* QR Code Graphic Frame */}
                    <a 
                      href={qrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-white border border-stone-200 hover:border-coffee-500 rounded-xl p-3 flex flex-col items-center justify-center shadow-xs hover:shadow-md transition-all cursor-pointer group w-full block"
                      title={`Buka Halaman Meja ${t.table_number}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img 
                        src={qrCodeImage} 
                        alt={`QR Code ${t.table_number}`} 
                        className="w-32 h-32 group-hover:scale-105 transition-transform duration-200"
                      />
                      <p className="text-[9px] font-semibold text-stone-400 mt-2 truncate w-full text-center group-hover:text-stone-600 transition-colors">
                        slug: /{t.qr_code || '-'}
                      </p>
                    </a>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-stone-100 flex-shrink-0">
                    <button
                      onClick={() => {
                        setTableToDelete({ id: t.id, name: t.table_number });
                        setIsDeleteModalOpen(true);
                      }}
                      className="p-2 border border-stone-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-stone-400 rounded-xl transition-colors cursor-pointer"
                      title="Hapus Meja"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handlePrintSingleQR(t)}
                      className="flex-1 py-1.5 px-3 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer hover:scale-[1.01]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak QR
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD TABLE MODAL (Hidden on Print) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4 no-print">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">Tambah Meja Baru</h3>
              <p className="text-xs text-stone-400 mt-0.5">Daftarkan meja baru untuk mendukung pemesanan mandiri via QR code.</p>
            </div>

            <form onSubmit={handleAddTable} className="space-y-4">
              {/* Table Number */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Nomor / Nama Meja
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Meja 11"
                  value={tableNumber}
                  onChange={(e) => handleTableNumberChange(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-bold"
                />
              </div>

              {/* QR Code Slug */}
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  Slug QR Code
                  <span className="text-stone-400 capitalize font-medium text-[8px]">(Autogenerated)</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: table-11"
                  value={qrCodeSlug}
                  onChange={(e) => setQrCodeSlug(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-bold text-stone-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitting ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Simpan Meja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {isDeleteModalOpen && tableToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4 no-print">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => {
                setIsDeleteModalOpen(false);
                setTableToDelete(null);
              }}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 border-b border-stone-100 pb-4 mb-5">
              <div className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex-shrink-0">
                <AlertCircle className="w-6 h-6 text-rose-500" />
              </div>
              <div>
                <h3 className="font-bold text-coffee-950 text-base">Konfirmasi Hapus Meja</h3>
                <p className="text-xs text-stone-400 mt-0.5">Tindakan ini tidak dapat dibatalkan.</p>
              </div>
            </div>

            <div className="space-y-3 py-1 text-xs text-stone-600">
              <p className="font-medium">
                Apakah Anda yakin ingin menghapus <strong className="text-stone-900 font-extrabold">"{tableToDelete.name}"</strong> dari sistem?
              </p>
              <p className="bg-amber-50 border border-amber-200/60 rounded-xl p-3 text-amber-800 font-semibold leading-relaxed flex items-start gap-2">
                <span className="text-amber-500 font-extrabold flex-shrink-0 text-sm">⚠️</span>
                <span>Data pesanan lama terkait meja ini mungkin akan kehilangan referensi meja.</span>
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-stone-100 mt-6">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setTableToDelete(null);
                }}
                className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (tableToDelete) {
                    setIsDeleteModalOpen(false);
                    await handleDeleteTable(tableToDelete.id, tableToDelete.name);
                    setTableToDelete(null);
                  }
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer"
              >
                Hapus Meja
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIDDEN PRINT-ONLY LAYOUT FOR TABLES */}
      <div id="qr-print-section" className="print-only">
        {printTarget === 'all' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '40px', padding: '30px' }}>
            {tables.map((table) => {
              const qrUrl = getQRUrl(table.qr_code);
              const qrCodeImage = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrUrl)}`;

              return (
                <div key={table.id} className="page-break-inside-avoid" style={{ border: '2px solid #292524', borderRadius: '16px', padding: '24px', textAlign: 'center', background: 'white' }}>
                  <h2 style={{ margin: '0', fontSize: '18px', fontWeight: '900', color: '#1c1917', letterSpacing: '1px' }}>ESPRESSOFLOW</h2>
                  <p style={{ margin: '3px 0 0 0', fontSize: '9px', fontWeight: 'bold', color: '#78716c', textTransform: 'uppercase' }}>MENU & SELF ORDERING</p>
                  <div style={{ margin: '20px 0', display: 'flex', justifyContent: 'center' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrCodeImage}
                      alt={table.table_number}
                      style={{ width: '160px', height: '160px', border: '1px solid #e7e2dc', padding: '6px', backgroundColor: 'white' }}
                    />
                  </div>
                  <h3 style={{ margin: '0', fontSize: '22px', fontWeight: '900', color: '#1c1917' }}>{table.table_number}</h3>
                  <p style={{ margin: '8px 0 0 0', fontSize: '9px', color: '#78716c', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Scan QR ini untuk melihat menu & memesan
                  </p>
                </div>
              );
            })}
          </div>
        ) : printTarget === 'single' && printTargetTable ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px', border: '3px solid #292524', borderRadius: '24px', maxWidth: '340px', margin: '40px auto', background: 'white', minHeight: '380px' }}>
            <h2 style={{ margin: '0', fontSize: '20px', fontWeight: '900', color: '#1c1917', letterSpacing: '1px' }}>ESPRESSOFLOW</h2>
            <p style={{ margin: '3px 0 0 0', fontSize: '10px', fontWeight: 'bold', color: '#78716c', textTransform: 'uppercase' }}>MENU & SELF ORDERING</p>
            <div style={{ margin: '25px 0' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(getQRUrl(printTargetTable.qr_code))}`}
                alt={printTargetTable.table_number}
                style={{ width: '180px', height: '180px', border: '1px solid #e7e2dc', padding: '6px', backgroundColor: 'white' }}
              />
            </div>
            <h3 style={{ margin: '0', fontSize: '26px', fontWeight: '900', color: '#1c1917' }}>{printTargetTable.table_number}</h3>
            <p style={{ margin: '10px 0 0 0', fontSize: '9px', color: '#78716c', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'center' }}>
              Scan QR ini untuk melihat menu & memesan
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
