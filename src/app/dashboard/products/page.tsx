'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Product, Category } from '@/types';
import { 
  Plus, 
  Edit2, 
  Trash2, 
  Search, 
  Filter, 
  Image as ImageIcon, 
  Upload, 
  X,
  Package,
  Layers,
  Check,
  AlertTriangle
} from 'lucide-react';
import { toast } from '@/components/ui/toast';

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('all');

  // Modal States
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  // Category Form State
  const [categoryName, setCategoryName] = useState('');

  // Product Form States
  const [prodName, setProdName] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodIsActive, setProdIsActive] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        supabase.from('products').select('*').order('name'),
        supabase.from('categories').select('*').order('name'),
      ]);

      if (pRes.error) throw pRes.error;
      if (cRes.error) throw cRes.error;

      setProducts((pRes.data || []) as Product[]);
      setCategories((cRes.data || []) as Category[]);
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal memuat data produk & kategori');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Category CRUD
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    try {
      if (editingCategory) {
        const { error } = await supabase
          .from('categories')
          .update({ name: categoryName.trim() })
          .eq('id', editingCategory.id);
        if (error) throw error;
        toast.success('Kategori berhasil diperbarui');
      } else {
        const { error } = await supabase
          .from('categories')
          .insert({ name: categoryName.trim() });
        if (error) throw error;
        toast.success('Kategori berhasil ditambahkan');
      }

      setCategoryName('');
      setEditingCategory(null);
      setIsCategoryModalOpen(false);
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal menyimpan kategori');
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!confirm(`Hapus kategori "${name}"? Produk dalam kategori ini akan kehilangan relasinya.`)) return;

    try {
      const { error } = await supabase.from('categories').delete().eq('id', id);
      if (error) throw error;
      toast.info('Kategori telah dihapus');
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal menghapus kategori');
    }
  };

  // Image Upload Handler
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
      const filePath = `product-images/${fileName}`;

      // Upload file to Supabase product-images storage bucket
      const { error: uploadError } = await supabase.storage
        .from('products')
        .upload(filePath, file);

      if (uploadError) {
        // Fallback or explain
        console.warn('Storage bucket might not exist yet:', uploadError.message);
        toast.info('Bucket storage belum aktif. Menggunakan url default.');
        
        // Let's generate a beautiful food photo placeholder from Unsplash
        const fallbackPhotos = [
          'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=500&auto=format&fit=crop&q=60',
          'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=500&auto=format&fit=crop&q=60',
          'https://images.unsplash.com/photo-1510707577719-07f13625edd0?w=500&auto=format&fit=crop&q=60',
          'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=500&auto=format&fit=crop&q=60'
        ];
        setProdImageUrl(fallbackPhotos[Math.floor(Math.random() * fallbackPhotos.length)]);
      } else {
        const { data } = supabase.storage.from('products').getPublicUrl(filePath);
        setProdImageUrl(data.publicUrl);
        toast.success('Gambar berhasil diunggah!');
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal mengunggah gambar');
    } finally {
      setUploadingImage(false);
    }
  };

  // Product CRUD
  const openProductModal = (product: Product | null) => {
    if (product) {
      setEditingProduct(product);
      setProdName(product.name);
      setProdBarcode(product.barcode || '');
      setProdCategoryId(product.category_id || '');
      setProdPrice(String(product.price));
      setProdStock(String(product.stock));
      setProdDescription(product.description || '');
      setProdImageUrl(product.image_url || '');
      setProdIsActive(product.is_active);
    } else {
      setEditingProduct(null);
      setProdName('');
      setProdBarcode('');
      setProdCategoryId(categories[0]?.id || '');
      setProdPrice('');
      setProdStock('');
      setProdDescription('');
      setProdImageUrl('');
      setProdIsActive(true);
    }
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodPrice || !prodStock) {
      toast.error('Lengkapi kolom yang wajib diisi');
      return;
    }

    const price = Number(prodPrice);
    const stock = Number(prodStock);

    if (isNaN(price) || price < 0) {
      toast.error('Harga harus berupa angka valid');
      return;
    }
    if (isNaN(stock) || stock < 0) {
      toast.error('Stok harus berupa angka valid');
      return;
    }

    const productPayload = {
      name: prodName.trim(),
      barcode: prodBarcode.trim() || null,
      category_id: prodCategoryId || null,
      price,
      stock,
      description: prodDescription.trim() || null,
      image_url: prodImageUrl.trim() || null,
      is_active: prodIsActive,
    };

    try {
      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update(productPayload)
          .eq('id', editingProduct.id);
        
        if (error) throw error;
        toast.success('Produk berhasil diperbarui');
      } else {
        const { error } = await supabase
          .from('products')
          .insert(productPayload);

        if (error) throw error;
        toast.success('Produk berhasil ditambahkan');
      }

      setIsProductModalOpen(false);
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.code === '23505' ? 'Barcode sudah digunakan produk lain' : 'Gagal menyimpan produk');
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus produk "${name}"?`)) return;

    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      toast.info('Produk telah dihapus');
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error('Gagal menghapus produk');
    }
  };

  const filteredProductsList = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (p.barcode && p.barcode.includes(searchQuery));
    const matchesCategory = selectedCategoryFilter === 'all' || p.category_id === selectedCategoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-coffee-950 flex items-center gap-2">
            <Package className="w-6 h-6 text-coffee-700" />
            Produk & Kategori
          </h1>
          <p className="text-sm text-stone-500">Kelola daftar produk kopi, makanan, dan kategori menu di coffee shop Anda.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setEditingCategory(null);
              setCategoryName('');
              setIsCategoryModalOpen(true);
            }}
            className="flex items-center gap-2 py-2 px-4 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl font-bold text-xs shadow-sm transition-colors"
          >
            <Layers className="w-4 h-4 text-coffee-600" />
            Kategori Baru
          </button>

          <button
            onClick={() => openProductModal(null)}
            className="flex items-center gap-2 py-2 px-4 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl font-bold text-xs shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            Produk Baru
          </button>
        </div>
      </div>

      {/* Main Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* LEFT WORKSPACE: Categories List Panel */}
        <div className="lg:col-span-1 bg-white border border-stone-200/60 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="font-bold text-coffee-950 text-sm border-b border-stone-100 pb-2.5 flex items-center gap-2">
              <Layers className="w-4 h-4 text-coffee-600" />
              Daftar Kategori
            </h3>

            {categories.length === 0 ? (
              <p className="text-stone-400 text-xs text-center py-6">Belum ada kategori.</p>
            ) : (
              <div className="space-y-1">
                {categories.map((cat) => (
                  <div 
                    key={cat.id} 
                    className="flex items-center justify-between p-2 rounded-xl text-xs font-semibold hover:bg-stone-50 text-stone-700 group transition-colors"
                  >
                    <span className="truncate">{cat.name}</span>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => {
                          setEditingCategory(cat);
                          setCategoryName(cat.name);
                          setIsCategoryModalOpen(true);
                        }}
                        className="p-1 hover:bg-stone-200 rounded text-stone-500"
                        title="Edit Kategori"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteCategory(cat.id, cat.name)}
                        className="p-1 hover:bg-rose-100 rounded text-rose-600"
                        title="Hapus Kategori"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT WORKSPACE: Products Database List */}
        <div className="lg:col-span-3 bg-white border border-stone-200/60 rounded-2xl p-4 shadow-sm flex flex-col gap-4">
          {/* Controls: Search and filter category */}
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search */}
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Cari nama produk atau barcode..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-xs font-medium"
              />
            </div>
            
            {/* Filter Category */}
            <div className="relative flex-shrink-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400 pointer-events-none">
                <Filter className="w-4 h-4" />
              </span>
              <select
                value={selectedCategoryFilter}
                onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                className="pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-coffee-500/20 focus:border-coffee-700 transition-all text-xs font-bold appearance-none text-stone-700"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Products Table */}
          <div className="overflow-x-auto border border-stone-100 rounded-xl">
            <table className="w-full text-left border-collapse text-xs font-medium">
              <thead>
                <tr className="bg-stone-50 text-stone-500 border-b border-stone-100">
                  <th className="p-3">Produk</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3 text-right">Harga</th>
                  <th className="p-3 text-center">Stok</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-700">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center">
                      <span className="inline-block w-6 h-6 border-2 border-coffee-200 border-t-coffee-700 rounded-full animate-spin"></span>
                    </td>
                  </tr>
                ) : filteredProductsList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-stone-400">
                      Tidak ada produk ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredProductsList.map((p) => {
                    const category = categories.find((c) => c.id === p.category_id);
                    return (
                      <tr key={p.id} className="hover:bg-stone-50/50 transition-colors">
                        {/* Name & Photo */}
                        <td className="p-3 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-stone-100 flex-shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={p.image_url || 'https://images.unsplash.com/photo-1510707577719-07f13625edd0?w=500&auto=format&fit=crop&q=60'}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-bold text-coffee-950 truncate max-w-44 leading-tight">{p.name}</h4>
                            <p className="text-[10px] text-stone-400 font-semibold mt-0.5">{p.barcode || 'No Barcode'}</p>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-600 font-bold text-[10px]">
                            {category ? category.name : 'Uncategorized'}
                          </span>
                        </td>

                        {/* Price */}
                        <td className="p-3 text-right font-bold text-coffee-950">
                          Rp {Number(p.price).toLocaleString('id-ID')}
                        </td>

                        {/* Stock */}
                        <td className="p-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            {p.stock <= 5 && p.is_active && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            )}
                            <span className={`font-bold ${
                              p.stock === 0 ? 'text-red-600' : p.stock <= 5 ? 'text-amber-600' : 'text-stone-700'
                            }`}>
                              {p.stock}
                            </span>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="p-3 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            p.is_active 
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                              : 'bg-stone-100 text-stone-400 border border-stone-200'
                          }`}>
                            {p.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => openProductModal(p)}
                              className="p-1.5 hover:bg-stone-100 text-stone-500 rounded-lg transition-colors"
                              title="Edit Produk"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteProduct(p.id, p.name)}
                              className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                              title="Hapus Produk"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CATEGORY DIALOG MODAL */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm bg-white border border-stone-200 rounded-2xl shadow-xl p-5">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3 mb-4">
              <h3 className="font-bold text-coffee-950 text-sm">
                {editingCategory ? 'Edit Kategori' : 'Kategori Baru'}
              </h3>
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 p-0.5 rounded-lg hover:bg-stone-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-2">
                  Nama Kategori
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Coffee, Pastry"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-lg text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-coffee-700 hover:bg-coffee-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRODUCT DIALOG MODAL */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-stone-200 rounded-2xl shadow-xl p-6 relative">
            <button
              onClick={() => setIsProductModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 hover:bg-stone-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-stone-100 pb-3 mb-5">
              <h3 className="font-bold text-coffee-950 text-base">
                {editingProduct ? 'Edit Informasi Produk' : 'Tambah Produk Baru'}
              </h3>
              <p className="text-xs text-stone-400 mt-0.5">Isi detail produk untuk memperbarui database POS.</p>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Product Name */}
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Nama Produk <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Cappuccino Hot L"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>

                {/* Category Selector */}
                <div>
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Kategori Menu
                  </label>
                  <select
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 appearance-none font-bold text-stone-700"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Barcode Input */}
                <div>
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Kode Barcode (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Scan atau ketik barcode..."
                    value={prodBarcode}
                    onChange={(e) => setProdBarcode(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>

                {/* Price */}
                <div>
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Harga Jual (Rp) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="25000"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>

                {/* Stock */}
                <div>
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Stok Tersedia <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="100"
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>

                {/* Description */}
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Deskripsi Singkat
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detail bahan atau catatan produk..."
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                  />
                </div>

                {/* Image Upload / URL input */}
                <div className="sm:col-span-2 space-y-2">
                  <label className="block text-[10px] font-semibold text-stone-600 uppercase tracking-wider">
                    Foto Produk
                  </label>
                  <div className="flex gap-4">
                    {/* File Input upload button */}
                    <div className="flex-1">
                      <div className="relative border-2 border-dashed border-stone-200 hover:border-coffee-500 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer transition-colors bg-stone-50">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                          disabled={uploadingImage}
                        />
                        <Upload className="w-5 h-5 text-stone-400" />
                        <span className="text-[10px] font-bold text-stone-500 mt-1">
                          {uploadingImage ? 'Mengunggah...' : 'Unggah File Foto'}
                        </span>
                      </div>
                    </div>

                    {/* Image URL Direct Input */}
                    <div className="flex-[2] flex flex-col justify-end">
                      <input
                        type="text"
                        placeholder="Atau tempel Link URL gambar..."
                        value={prodImageUrl}
                        onChange={(e) => setProdImageUrl(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-coffee-500 font-medium"
                      />
                    </div>
                  </div>

                  {/* Thumbnail Preview */}
                  {prodImageUrl && (
                    <div className="flex items-center gap-3 p-2 bg-stone-50 border border-stone-100 rounded-xl">
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-stone-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={prodImageUrl} alt="preview" className="w-full h-full object-cover" />
                      </div>
                      <span className="text-[10px] font-semibold text-stone-500 truncate max-w-xs">{prodImageUrl}</span>
                      <button
                        type="button"
                        onClick={() => setProdImageUrl('')}
                        className="ml-auto p-1 hover:bg-stone-200 rounded-md text-stone-400 hover:text-stone-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Active Switch */}
                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="prodIsActive"
                    checked={prodIsActive}
                    onChange={(e) => setProdIsActive(e.target.checked)}
                    className="w-4 h-4 text-coffee-700 focus:ring-coffee-500 border-stone-300 rounded"
                  />
                  <label htmlFor="prodIsActive" className="text-xs font-semibold text-stone-700 cursor-pointer">
                    Produk Aktif (Tampilkan di POS & QR Menu)
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-stone-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-600 rounded-xl text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-coffee-700 hover:bg-coffee-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
