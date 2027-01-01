# Kurulum Pro — Windows Masaüstü Uygulaması (.exe) Derleme Rehberi

Bu proje **aynı arayüzü** kullanarak doğrudan gerçek bir Windows masaüstü uygulamasına (**Electron**) ve kurulum dosyasına (**`Kurulum-Pro-Setup-1.0.0.exe`** + **`Kurulum-Pro-Portable-1.0.0.exe`**) derlenecek şekilde hazırlanmıştır.

## Seçenek 1: GitHub Actions ile Bulutta Otomatik `.exe` Üretme (En Kolay)
Bilgisayarınıza herhangi bir geliştirme aracı kurmadan:
1. Projeyi kendi GitHub deponuza aktarın (AI Studio içinden GitHub’a eşitleyin).
2. GitHub’da **Actions** sekmesine girin → **Build Windows EXE Setup** iş akışını çalıştırın.
3. İşlem tamamlandığında **Artifacts → Kurulum-Pro-Windows-EXE** altında hazır:
   - `Kurulum-Pro-Setup-1.0.0.exe` (Türkçe NSIS kurulum sihirbazı, masaüstü kısayolu, Yönetici izni)
   - `Kurulum-Pro-Portable-1.0.0.exe` (kurulumsuz taşınabilir uygulama)
   dosyalarını indirin.

## Seçenek 2: Kendi Windows Bilgisayarınızda Derleme
Node.js 20+ kurulu bir Windows PC’de proje klasöründe şu komutları çalıştırın:

```powershell
npm install
npm install --no-save electron electron-builder
$env:ELECTRON_BUILD="true"
npm run build
npx electron-builder --config electron-builder.json --win --x64
```

Çıktı dosyaları `release\` klasöründe oluşturulur:
- `release\Kurulum-Pro-Setup-1.0.0.exe`
- `release\Kurulum-Pro-Portable-1.0.0.exe`

## Masaüstü Uygulamasında Ekstra Yerel Özellikler
`Kurulum Pro` `.exe` olarak çalıştırıldığında tarayıcı kısıtlamaları kalkar:
- **Gerçek Windows donanım raporu**: Anakart, BIOS, gerçek RAM kapasitesi, işlemci modeli, ekran kartı ve fiziksel disk sağlığı doğrudan okunur.
- **Doğrudan uygulama kurulumu**: Winget destekli tüm uygulama ve çalışma zamanları doğrudan uygulama içinden sessizce kurulur.
- **Doğrudan temizlik ve DNS uygulama**: Temizlik, performans ve DNS ayarları pencere içinden doğrudan uygulanır.
- **Yerel klasör tarayıcı**: Windows klasör seçici ve hızlı Node.js dosya/kopya tarayıcısı kullanılır.
