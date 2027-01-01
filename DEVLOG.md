# SpaceHey Mobile — Geliştirme Günlüğü (DEVLOG)

Bu dosya yalnızca **SpaceHey Mobile** (`/home/slyrack/Belgeler/.claude/Spacehey`) projesinin geliştirme geçmişini, mimari kararlarını ve sürüm notlarını tutar.

---

## v1.0.1 — 2027-01-01
- **Üst Bar Güncelleme Denetle Butonu (`TopBar.tsx`):** Tema değiştiricinin hemen yanına tek dokunuşluk `Güncellemeleri Denetle` ikonu eklendi.
- **Sola Kaydırarak Bildirim Silme (`NotificationsScreen.tsx`):** Bildirim kartlarına native `PanResponder` + kırmızı `Sil` arka planlı swipe-to-delete eklendi (SpaceHey üzerindeki silme bağlantısını da tetikler).
- **GitHub Actions CI Düzeltmesi (`.github/workflows/build-apk.yml`):** `ubuntu-latest` üzerindeki hazır Android SDK kullanılarak otomatik APK derleme ve Releases yayını düzeltildi.

---

## v1.0.0 — 2027-01-01 (İlk Tam Sürüm)

### Mimari & Teknoloji
- **Framework:** React Native + Expo SDK 58 (TypeScript)
- **Hedef Platform:** Android & iOS (Android 12 `SpaceHey_Pixel` emülatöründe canlı doğrulandı)
- **Hibrit Native Yaklaşım:**
  - **Bloglar, Keşfet, Bildirimler, Mesajlar Arayüzü:** %100 Native React Native kart/liste/sohbet arayüzü.
  - **Özel CSS Profiller & Özel Bloglar:** SpaceHey'in imza özelliği olan kullanıcı HTML/CSS tasarımlarını (arka plan, GIF, blinkie, müzik) bozmamak için üst/alt web barı gizlenmiş tam sadakatli WebView + tek tuşla `Sade` native görünüm geçişi.
  - **Canlı Mesajlar (IM):** Arka planda çalışan gizli headless `im.spacehey.com` WebSocket köprüsü ile beslenen %100 Native **Instagram DM + Instagram Notlar (Status)** arayüzü.

### Eklenen Özellikler
1. **Açılış Ekranı — Native Blog Akışı (`BlogsScreen.tsx` & `BlogDetailScreen.tsx`):**
   - SpaceHey hero kartı, dahili arama, `Öne Çıkanlar / En Yeniler` geçişi ve renkli kategori çipleri.
   - İçinde özel `<style>` veya `<iframe>` barındıran blogları otomatik algılayıp `Özel CSS` modunda açar; düz blogları sade native okuyucuda açar.
2. **Keşfet (`ExploreScreen.tsx`):**
   - `Popüler / Çevrimiçi / Yeni Üyeler` filtreli 2 sütunlu üye ızgarası ve arama; herhangi bir üyeye dokununca özel CSS profili açılır.
3. **Instagram DM + Notlar Tarzı Mesajlar (`MessagesScreen.tsx`):**
   - Üstte Instagram Notlar (Status) şeridi (sadece not koyan veya gerçekten çevrimiçi olan arkadaşlar; kendi notunu native pencereden paylaşma).
   - `Tüm Sohbetler / Favoriler`, sohbet arama, mavi/antrasit mesaj baloncukları, zaman etiketleri ve canlı mesaj gönderme.
4. **Bildirimler & Arkadaşlık İstekleri (`NotificationsScreen.tsx` & `notificationsService.ts`):**
   - `/requests` (gelen arkadaşlık istekleri + `Kabul Et / Reddet`) ve `/notifications` (gerçek kişi profil fotoğraflarıyla) tek ekranda.
   - `expo-notifications` ile arka planda yeni mesaj veya arkadaşlık isteği geldiğinde Android sistem bildirimi + uygulama içi üst bildirim bandı + alt sekme rozeti.
5. **Özel CSS Profiller (`ProfileScreen.tsx`):**
   - Herkesin kendi SpaceHey tasarımını tam genişlik + yakınlaştırma (pinch-to-zoom) ile gösterir; takılan uyarı/intro katmanları için üstte tek dokunuşluk **`İntro Geç`** butonu ve **`CSS / Sade`** geçişi.
6. **3 Tema (`themes.ts`):**
   - **Klasik 2006** (Orijinal mavi retro)
   - **Y2K Gece** (Koyu lacivert retro)
   - **AMOLED Siyah** (Saf `#000000` OLED siyahı)
7. **Tek Seferlik Hesap Bağlama (`LoginScreen.tsx`):**
   - Android CookieManager ile paylaşılan oturum; bir kez giriş yapınca tüm native sekmeler ve IM otomatik senkronlanır.
