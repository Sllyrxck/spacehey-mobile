# SpaceHey Mobile — Geliştirme Günlüğü (DEVLOG)

Bu dosya yalnızca **SpaceHey Mobile** (`/home/slyrack/Belgeler/.claude/Spacehey`) projesinin geliştirme geçmişini, mimari kararlarını ve sürüm notlarını tutar.

---

## v1.1.3 — 2027-01-02 (Gizli Uygulama İçi Raporlama & Hata Düzeltmeleri)
- **Doğrudan & Gizli Hata Bildirimi (`BugReportModal.tsx`, `SettingsModal.tsx`):** Artık tarayıcıda GitHub sayfası açılmıyor; raporlar uygulama içinden tek dokunuşla doğrudan özel (`private`) `Sllyrxck/spacehey-reports` deposuna GitHub REST API + Actions Secret (`EXPO_PUBLIC_REPORT_TOKEN`) ile gizli olarak iletiliyor.
- **Blog Arama Klavye Kapanması Düzeltildi (`BlogsScreen.tsx`):** `FlatList` `ListHeaderComponent` satır içi fonksiyon olmaktan çıkarılıp React öğesine dönüştürüldü; her harfte klavyenin kapanması tamamen giderildi.
- **Blog Kategori Değiştirme Takılması Düzeltildi (`BlogsScreen.tsx`, `spaceheyApi.ts`):** `AbortController` + istek sıra kontrolü (`requestSeqRef`), 60 sn kategori önbelleği, kategori geçişinde satır içi yükleme göstergesi ve hata/yenileme bandı eklendi.
- **Klavyenin Yazı Alanını Kapatması Düzeltildi (`BugReportModal.tsx`, `MessagesScreen.tsx`, `app.json`):** `softwareKeyboardLayoutMode: "resize"`, Android dinamik klavye yüksekliği desteği ve tüm `TextInput` / modal alanlarında `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"` düzenlemesi yapıldı.

---

## v1.1.1 — 2027-01-01 (Hata Düzeltme Güncellemesi)
- **Mesaj Gönderme Düzeltmesi (`MessagesScreen.tsx`):** `im.spacehey.com` mesaj gönderme köprüsü (`findSendButton`, `InputEvent`, `MouseEvent` + `click` + `requestSubmit` + `Enter`) kurşun geçirmez hale getirildi.
- **HTTP 429 (Too Many Requests) Koruması (`spaceheyApi.ts`, `App.tsx`):** 16 paralel profil isteği kaldırıldı; sıralı 600ms aralıklı nazik kontrol + 5 dakikalık önbellek + 429 durumunda otomatik 90 sn geri çekilme (backoff) eklendi.

---

## v1.1.0 — 2027-01-01 (İlk Resmi Android APK + iOS IPA Sürümü)
- **Sohbet Odası Gerçek Aktif / Son Görülme Durumu (`MessagesScreen.tsx`, `spaceheyApi.ts`):** Sohbet başlığında kişinin gerçek SpaceHey durumu (`Şu an aktif` + yeşil nokta veya `X dk/saat/gün önce aktifti`) gösteriliyor; isme/avatara dokununca özel CSS profili açılıyor.
- **iOS Yapılandırması (`app.json`):** `buildNumber: "3"` ve `NSAppTransportSecurity.NSAllowsArbitraryLoads: true` eklendi (iPhone'da da eski `http://` SpaceHey profil GIF/blinkie'leri sorunsuz açılır).
- **Kurulum & Güncelleme Rehberi (`README.md`):** Android (APK) ve iOS (AltStore / SideStore / Sideloadly / TrollStore IPA) kurulum ve otomatik güncelleme rehberi eklendi.

---

## v1.0.1 — 2027-01-01
- **Üst Bar Güncelleme Denetle Butonu (`TopBar.tsx`):** Tema değiştiricinin hemen yanına tek dokunuşluk `Güncellemeleri Denetle` ikonu eklendi (`404` henüz sürüm yok durumu temiz yönetiliyor).
- **Sola Kaydırarak Kalıcı Bildirim Silme & Arkadaşlık İsteği Kabul/Red (`NotificationsScreen.tsx`, `spaceheyApi.ts`):** Bildirimlerde kişi profil fotoğrafı, gerçek `POST /notifications` (`action=delete`) ile kalıcı silme ve gerçek `POST /requests` (`decision=accept|decline`) ile arkadaşlık isteği yanıtlama eklendi.
- **Gerçek Aktif Arkadaşlar & Instagram DM Stabilitesi (`MessagesScreen.tsx`):** `spacehey.com/friends` + profil `ONLINE!` kontrolü ile gerçekten çevrimiçi arkadaşlar Notlar şeridinde yeşil noktayla gösteriliyor; sekme geçişlerinde sohbet kaybolması (`opacity: 0` + `zIndex: -10`), ilk açılış yükleme takılması, sahte eski mesaj bildirimleri ve aşağı çekip yenileme giderildi.
- **Özel CSS Profil & Blog Görselleri (`ProfileScreen.tsx`, `BlogDetailScreen.tsx`):** `mixedContentMode="always"` ile eski `http://` GIF/blinkie'ler açıldı, ölü/404 kırık görsel ikonları otomatik gizlendi.
- **Performans & Pil Optimizasyonu:** `fetchHtml` 10 sn zaman aşımı (`AbortController`), avatar + online arkadaş TTL önbelleği, `useMemo` + 60fps `FlatList` (`removeClippedSubviews`, `windowSize`) ayarları ve IM köprü tarama optimizasyonu eklendi.
- **GitHub Actions CI & iOS IPA Desteği (`.github/workflows/build-apk.yml`):** `ubuntu-latest` üzerinde Android `.apk` ve `macos-15` üzerinde imzasız iOS `.ipa` (AltStore / SideStore / Sideloadly / TrollStore uyumlu) otomatik derleme ve çift platformlu GitHub Releases güncelleyici (`updateService.ts`) eklendi.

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
