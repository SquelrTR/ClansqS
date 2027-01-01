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
    const trimmedWinget = wingetId.trim();
    if (trimmedWinget && !/^[A-Za-z0-9._+-]+$/.test(trimmedWinget)) {
      setError('Winget paket kimliği yalnızca harf, rakam ve . _ + - karakterlerinden oluşabilir.');
      return;
    }
    const item: CatalogItem = {
      id: editingItem ? editingItem.id : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      publisher: publisher.trim() || 'Özel Kaynak',
      kind,
      category,
      officialUrl: cleanUrl,
      wingetId: trimmedWinget || undefined,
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
      <div className="w-full max-w-lg rounded-[26px] kp-panel shadow-2xl overflow-hidden animate-modal-enter">
        <div className="flex items-center justify-between px-6 py-4 hairline-b">
          <div>
            <h2 id="add-item-title" className="text-lg font-semibold text-[#f5f5f7]">
              {editingItem ? 'Öğeyi Düzenle' : 'Yeni Uygulama veya Sürücü Ekle'}
            </h2>
            <p className="text-xs text-[#98989d] mt-0.5">
              Kendi resmi bağlantılarınızı ve Winget kimliklerinizi kaydedin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#98989d] hover:text-white hover:bg-[#2c2c2e] apple-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black hairline">
            <button
              type="button"
              onClick={() => handleKindChange('app')}
              className={`py-2 px-4 rounded-full text-sm font-medium whitespace-nowrap apple-press ${
                kind === 'app'
                  ? 'bg-[#0a84ff] text-white shadow-sm'
                  : 'text-[#98989d] hover:text-[#f5f5f7]'
              }`}
            >
              Uygulama
            </button>
            <button
              type="button"
              onClick={() => handleKindChange('driver')}
              className={`py-2 px-4 rounded-full text-sm font-medium whitespace-nowrap apple-press ${
                kind === 'driver'
                  ? 'bg-[#0a84ff] text-white shadow-sm'
                  : 'text-[#98989d] hover:text-[#f5f5f7]'
              }`}
            >
              Sürücü
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#98989d]">Ad *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={kind === 'driver' ? 'Örn: ASUS Anakart LAN' : 'Örn: Obsidian'}
                className="w-full h-10 px-4 rounded-full bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none transition-colors"
                autoFocus
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#98989d]">Yayıncı</span>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder={kind === 'driver' ? 'Örn: ASUSTeK' : 'Örn: Dynalist Inc.'}
                className="w-full h-10 px-4 rounded-full bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none transition-colors"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#98989d]">Kategori</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full h-10 pl-4 rounded-full bg-black hairline kp-select text-sm text-[#f5f5f7] focus:border-[#0a84ff] focus:outline-none transition-colors cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#141416] text-[#f5f5f7]">
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#98989d]">Sürüm / Not</span>
              <input
                type="text"
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                placeholder="Örn: x64 / v2.4 / WHQL"
                className="w-full h-10 px-4 rounded-full bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none transition-colors"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#98989d] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#636366]" />
              Resmi İndirme Sitesi *
            </span>
            <input
              type="text"
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://ornek.com/indir"
              className="w-full h-10 px-4 rounded-full bg-black hairline text-sm text-[#f5f5f7] font-mono placeholder:text-[#636366] placeholder:font-sans focus:border-[#0a84ff] focus:outline-none transition-colors"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#98989d] flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#636366]" />
              Winget Paket Kimliği (İsteğe bağlı)
            </span>
            <input
              type="text"
              value={wingetId}
              onChange={(e) => setWingetId(e.target.value)}
              placeholder="Örn: Obsidian.Obsidian"
              className="w-full h-10 px-4 rounded-full bg-black hairline text-sm text-[#f5f5f7] font-mono placeholder:text-[#636366] placeholder:font-sans focus:border-[#0a84ff] focus:outline-none transition-colors"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#98989d]">Kısa Açıklama</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bu uygulama veya sürücünün ne işe yaradığını kısaca yazın."
              className="w-full px-4 py-2.5 rounded-2xl bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none transition-colors resize-none"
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
              className="h-10 px-5 rounded-full text-sm font-medium text-[#98989d] hover:text-white hover:bg-[#2c2c2e] whitespace-nowrap apple-press"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="h-10 px-6 rounded-full text-sm font-semibold text-white bg-[#0a84ff] hover:bg-[#409cff] whitespace-nowrap apple-press shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
            >
              {editingItem ? 'Değişiklikleri Kaydet' : 'Listeye Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
