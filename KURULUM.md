# bulten.ccemboz.com — Bağımsız & Tam Otomatik Yayın Kurulum Rehberi

Bu paket, **ChatGPT Sites**'a bağımlı kalmadan `bulten.ccemboz.com` sitesini **GitHub Pages + GitHub Actions** üzerinde ücretsiz ve tam otomatik yayınlaman için hazırlandı.

## Neler İçeriyor?
* `index.html`, `assets/styles.css`, `assets/app.js`: Mevcut tasarım dilini koruyan; **arşivde anlık arama**, **yapışkan kategori kısayolları**, **boş bölümleri gizleme**, **tıklanabilir logo**, **yalnız geçmiş sayılarda görünen arşiv bandı**, **TR/ENG/JP**, **açık/koyu tema** ve **Aa−/Aa+** özellikli arayüz.
* `b/2026-12-18.json`: Drive'daki en güncel sayı doğrudan içine eklendi (site açıldığı anda dolu gelir).
* `scripts/sync_drive.py`: Google Drive'daki `YYYY-MM-DD.json` dosyalarını okuyup `b/index.json`, `b/search-index.json` ve `feed.xml` (RSS) dosyalarını otomatik günceller.
* `.github/workflows/sync-and-deploy.yml`: Her gece **01:15 TRT (22:15 UTC)**'de otomatik çalışır, yeni JSON'ları Drive'dan çeker ve GitHub Pages'te yayınlar.
* `CNAME`: `bulten.ccemboz.com` özel alan adı tanımı.

## 5 Adımda Kurulum

### 1. GitHub Deposu Oluştur ve Yükle
1. GitHub'da yeni bir depo aç (ör. `ccemboz-bulten`).
2. Bu paketteki tüm dosya ve klasörleri (`.github/` klasörü dahil) deponun ana dalına (`main`) yükle.
3. İstersen geçmiş günlerin `YYYY-MM-DD.json` dosyalarını ilk aşamada `b/` klasörüne ekleyebilirsin; Google Drive bağlantısı kurulduktan sonra betik kalanları otomatik çekecektir.

### 2. GitHub Pages'i Aç
* **Settings → Pages → Source:** `GitHub Actions` seç.
* `CNAME` dosyası hazır olduğu için özel alan adı alanında `bulten.ccemboz.com` otomatik algılanır.

### 3. DNS Yönlendirmesi (CNAME)
Alan adı sağlayıcında (Cloudflare, Natro, GoDaddy vb.) `bulten` alt alan adı için tek kayıt ekle / güncelle:
* **Tür:** `CNAME`
* **Ad:** `bulten`
* **Değer:** `<github-kullanici-adin>.github.io`
* *(Cloudflare kullanıyorsan ilk doğrulamada proxy'yi geçici olarak "DNS only / gri bulut" yap, HTTPS sertifikası çıkınca tekrar açabilirsin.)*

### 4. Google Drive Otomatik Senkronizasyon Anahtarları (Salt Okunur)
1. Google Cloud Console'da bir proje aç ve **Google Drive API**'yi etkinleştir.
2. **IAM & Admin → Service Accounts** üzerinden bir servis hesabı oluştur ve **JSON key** indir.
3. Servis hesabının e-posta adresine (`...@...iam.gserviceaccount.com`) JSON arşiv klasörünü (`1JfIhK_hlVkiw5KAcoOOatVygXqb97j8q`) **Görüntüleyen (Viewer)** olarak paylaş.
4. GitHub deposunda **Settings → Secrets and variables → Actions** altına şu iki gizli değişkeni ekle:
   * `GDRIVE_FOLDER_ID`: `1JfIhK_hlVkiw5KAcoOOatVygXqb97j8q`
   * `GDRIVE_SERVICE_ACCOUNT_JSON`: indirdiğin JSON anahtarının tüm içeriği

### 5. İlk Test Çalıştırması
GitHub'da **Actions → Sync Google Drive & Deploy to GitHub Pages → Run workflow** düğmesine tıkla. Bir dakika içinde Drive'daki tüm `YYYY-MM-DD.json` dosyaları çekilir, arama indeksi ve `feed.xml` (RSS) üretilir ve `bulten.ccemboz.com` yayına girer.

---

## İsteğe Bağlı: Eski Görseller ve Yarış Merkezi
`01-Kaynak-kodu.zip` (30 MB) ile `02..04-Arsiv-gorselleri-*.zip` içindeki eski görselleri ve MotoGP/WorldSBK kenar çubuğu verilerini taşımak istersen, o dosyaları bu depoda `assets/img/` ve `b/standings.json` altına ekleyip birlikte bağlayabiliriz.
