import { useEffect, useState } from 'react';
import { X, Globe, Terminal } from 'lucide-react';
import { APP_CATEGORIES, DRIVER_CATEGORIES } from '../data/catalog';
import type { CatalogItem, ItemCategory, ItemKind } from '../types';
import { sanitizeExternalUrl } from '../utils/system';

interface AddItemModalProps {
  open: boolean;
  defaultKind: ItemKind;
  editingItem?: CatalogItem | null;
  onClose: () => void;
  onSave: (item: CatalogItem) => void;
}

export function AddItemModal({
  open,
  defaultKind,
  editingItem,
  onClose,
  onSave,
}: AddItemModalProps) {
  const [kind, setKind] = useState<ItemKind>(defaultKind);
  const [name, setName] = useState('');
  const [publisher, setPublisher] = useState('');
  const [category, setCategory] = useState<ItemCategory>(
    defaultKind === 'driver' ? 'Ekran Kartı' : 'Yardımcı'
  );
  const [officialUrl, setOfficialUrl] = useState('');
  const [wingetId, setWingetId] = useState('');
  const [versionNote, setVersionNote] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setKind(editingItem.kind);
      setName(editingItem.name);
      setPublisher(editingItem.publisher);
      setCategory(editingItem.category);
      setOfficialUrl(editingItem.officialUrl);
      setWingetId(editingItem.wingetId || '');
      setVersionNote(editingItem.versionNote || '');
      setDescription(editingItem.description);
    } else {
      setKind(defaultKind);
      setName('');
      setPublisher('');
      setCategory(defaultKind === 'driver' ? 'Ekran Kartı' : 'Yardımcı');
      setOfficialUrl('');
      setWingetId('');
      setVersionNote('');
      setDescription('');
    }
    setError(null);
  }, [open, defaultKind, editingItem]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const categories: ItemCategory[] = kind === 'driver' ? DRIVER_CATEGORIES : APP_CATEGORIES;

  function handleKindChange(nextKind: ItemKind) {
    setKind(nextKind);
    const nextList = nextKind === 'driver' ? DRIVER_CATEGORIES : APP_CATEGORIES;
    if (!nextList.includes(category as never)) {
      setCategory(nextList[0]);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Lütfen uygulama veya sürücü adını girin.');
      return;
    }
    const cleanUrl = sanitizeExternalUrl(officialUrl);
    if (!cleanUrl) {
      setError('Geçerli bir resmi indirme bağlantısı girin (https://...).');
      return;
    }
    const item: CatalogItem = {
      id: editingItem ? editingItem.id : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      publisher: publisher.trim() || 'Özel Kaynak',
      kind,
      category,
      officialUrl: cleanUrl,
      wingetId: wingetId.trim() || undefined,
      versionNote: versionNote.trim() || undefined,
      description:
        description.trim() ||
        `${name.trim()} için kullanıcı tarafından eklenen resmi indirme bağlantısı.`,
      isCustom: editingItem ? editingItem.isCustom : true,
    };
    onSave(item);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-backdrop-fade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#141416] hairline shadow-2xl overflow-hidden animate-modal-enter">
        <div className="flex items-center justify-between px-6 py-4 hairline-b">
          <div>
            <h2 id="add-item-title" className="text-lg font-semibold text-[#f5f5f7]">
              {editingItem ? 'Öğeyi Düzenle' : 'Yeni Uygulama veya Sürücü Ekle'}
            </h2>
            <p className="text-xs text-[#a1a1a6] mt-0.5">
              Kendi resmi bağlantılarınızı ve Winget kimliklerinizi kaydedin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#a1a1a6] hover:text-white hover:bg-[#252529] apple-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0b0b0d] hairline">
            <button
              type="button"
              onClick={() => handleKindChange('app')}
              className={`py-2 px-3 rounded-lg text-sm font-medium whitespace-nowrap apple-press ${
                kind === 'app'
                  ? 'bg-[#1c1c1e] text-[#f5f5f7] shadow-sm'
                  : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
              }`}
            >
              Uygulama
            </button>
            <button
              type="button"
              onClick={() => handleKindChange('driver')}
              className={`py-2 px-3 rounded-lg text-sm font-medium whitespace-nowrap apple-press ${
                kind === 'driver'
                  ? 'bg-[#1c1c1e] text-[#f5f5f7] shadow-sm'
                  : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
              }`}
            >
              Sürücü
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#a1a1a6]">Ad *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={kind === 'driver' ? 'Örn: ASUS Anakart LAN' : 'Örn: Obsidian'}
                className="w-full h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none transition-colors"
                autoFocus
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#a1a1a6]">Yayıncı</span>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder={kind === 'driver' ? 'Örn: ASUSTeK' : 'Örn: Dynalist Inc.'}
                className="w-full h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none transition-colors"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#a1a1a6]">Kategori</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] focus:border-[#0a84ff] focus:outline-none transition-colors"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#141416] text-[#f5f5f7]">
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#a1a1a6]">Sürüm / Not</span>
              <input
                type="text"
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                placeholder="Örn: x64 / v2.4 / WHQL"
                className="w-full h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none transition-colors"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#a1a1a6] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#76767d]" />
              Resmi İndirme Sitesi *
            </span>
            <input
              type="text"
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://ornek.com/indir"
              className="w-full h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] font-mono placeholder:text-[#76767d] placeholder:font-sans focus:border-[#0a84ff] focus:outline-none transition-colors"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#a1a1a6] flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#76767d]" />
              Winget Paket Kimliği (İsteğe bağlı)
            </span>
            <input
              type="text"
              value={wingetId}
              onChange={(e) => setWingetId(e.target.value)}
              placeholder="Örn: Obsidian.Obsidian"
              className="w-full h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] font-mono placeholder:text-[#76767d] placeholder:font-sans focus:border-[#0a84ff] focus:outline-none transition-colors"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#a1a1a6]">Kısa Açıklama</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bu uygulama veya sürücünün ne işe yaradığını kısaca yazın."
              className="w-full px-3 py-2 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none transition-colors resize-none"
            />
          </label>

          {error && (
            <p className="text-xs text-[#ff453a]" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-4 rounded-xl text-sm font-medium text-[#a1a1a6] hover:text-white hover:bg-[#252529] whitespace-nowrap apple-press"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="py-2 px-5 rounded-xl text-sm font-medium text-white bg-[#0a84ff] hover:bg-[#3399ff] whitespace-nowrap apple-press"
            >
              {editingItem ? 'Değişiklikleri Kaydet' : 'Listeye Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
