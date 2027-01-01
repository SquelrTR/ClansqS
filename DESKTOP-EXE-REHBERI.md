# Kurulum Pro — Windows Masaüstü Uygulaması (.exe) ve Güncelleme Rehberi

Bu proje **aynı arayüzü** kullanarak gerçek bir Windows masaüstü uygulamasına (**Electron**) ve kurulum dosyasına (**`Kurulum-Pro-Setup-1.1.0.exe`** + **`Kurulum-Pro-Portable-1.1.0.exe`**) derlenecek şekilde hazırlanmıştır.

## Seçenek 1: ZIP Paketini İndirip Windows’ta Otomatik Derleme
1. Uygulamadaki **Masaüstüne Kur → Kaynak Paketi İndir (.zip)** düğmesine tıklayın.
2. **Win + X → Terminal (PowerShell)** açın.
3. Uygulamadaki **Komutu Kopyala** düğmesiyle kopyaladığınız komutu yapıştırıp Enter’a basın (ZIP’i otomatik bulur, çıkarır, engeli kaldırır ve `EXE-OLUSTUR.ps1` betiğini aynı pencerede çalıştırır):

```powershell
$z=Get-ChildItem "$env:USERPROFILE\Downloads","$env:USERPROFILE\Desktop" -Filter "Kurulum-Pro-Windows-EXE-Kit*.zip" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if(-not $z){Write-Host "ZIP bulunamadi"; return}; $d="$env:USERPROFILE\Desktop\Kurulum-Pro-Build"; Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue; Expand-Archive -LiteralPath $z.FullName -DestinationPath $d -Force; Get-ChildItem $d -Recurse | Unblock-File -ErrorAction SilentlyContinue; Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force; & "$d\Kurulum-Pro\EXE-OLUSTUR.ps1"
```

## Seçenek 2: Otomatik Güncelleme Sistemi (GitHub Releases)
Kurulum Pro içinde **Güncellemeler** sekmesinden:
- **PC Uygulamaları**: Winget ile bilgisayarınızdaki tüm programların güncellemelerini tarayın ve tek tıkla güncelleyin.
- **Kurulum Pro Sürümü**: Kendi GitHub deponuzu (`kullanici/depo`) kaydedin; uygulama yeni sürümleri otomatik kontrol eder, `.exe` dosyasını indirir ve kurulum sihirbazını başlatır.

Yeni bir sürüm yayınlamak için:
1. `package.json` içindeki `version` değerini artırın (ör. `1.2.0`).
2. `git add . && git commit -m "v1.2.0" && git tag v1.2.0 && git push && git push --tags`
3. GitHub Actions `.exe` dosyalarını derleyip **Releases** sayfasına otomatik yükler.
