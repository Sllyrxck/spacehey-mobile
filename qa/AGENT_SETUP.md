# Yapay Zeka Ajanı İçin Otomatik Android QA Kurulum ve Çalışma Rehberi

> **Bu dosya herhangi bir yapay zeka kodlama ajanı (Antigravity, Claude Code, Cursor, Codex, Windsurf vb.) tarafından okunmak üzere hazırlanmıştır.**
> Kullanıcı senden *"qa/AGENT_SETUP.md dosyasını oku ve bu projeye QA sistemini kur"* dediğinde aşağıdaki **Faz 1** adımlarını sırayla uygula. Kurulum bittikten sonra her geliştirme turunda **Faz 2** kurallarını izle.

---

## Faz 1: Projeye İlk Kurulum (Ajanın Yapacağı İşler)

### 1. Proje Yapısını Otomatik Tespit Et
Proje kök dizinini incele ve aşağıdakileri kaynak koddan çıkar:
- **Çatı (Framework):**
  - Android Native (Kotlin/Java/Compose/XML): `app/build.gradle.kts` veya `app/build.gradle` → `applicationId`, `AndroidManifest.xml` içindeki `MAIN` + `LAUNCHER` Activity.
    - Windows'ta `gradlew.bat`, Linux/macOS'ta `./gradlew` kullan.
  - Flutter: `android/app/build.gradle*` → `applicationId`, `unit_test_cmd`: `flutter test`, `debug_build_cmd`: `flutter build apk --debug`, `debug_apk_path`: `build/app/outputs/flutter-apk/app-debug.apk`.
  - React Native: `android/app/build.gradle` → `applicationId`, `debug_build_cmd`: `cd android && ./gradlew assembleDebug`.
- **Cihaz / Emülatör:**
  - `adb devices` ile bağlı gerçek telefon veya açık emülatör var mı kontrol et.
  - `emulator -list-avds` ile kurulu AVD isimlerini listele. Hiç AVD yoksa kullanıcıya Android Studio Device Manager'dan bir AVD oluşturmasını öner.
- **Ana Ekranlar ve Kritik Akışlar:**
  - Navigasyon dosyasından (BottomBar, NavHost, Routes vb.) uygulamanın ana sekmelerini ve önemli buton etiketlerini (`text` veya `contentDescription`) çıkar.

### 2. `qa/qa_config.json` Dosyasını Oluştur
`qa/qa_config.example.json` dosyasını kopyalayıp `qa/qa_config.json` olarak bu projeye özel doldur:
- `app.name`, `app.package_name`, `app.main_activity`
- `build.*` komutları ve APK yolları (işletim sistemine uygun!)
- `emulator.avd_name` (mevcut AVD adı) ve `gpu_mode` (Linux KVM'de genelde `"auto"` veya `"guest"`, Windows/macOS'ta `"auto"` veya `"host"`)
- `gates`: makul `max_ttid_ms` (örn. `3000`) ve `max_pss_mb` (örn. `350`), `zero_crash_anr: true`
- `flows`: Uygulamanın 3–8 arası temel ekran gezintisi adımı (`screenshot`, `tap_any`, `tap_text`, `tap_desc`, `tap_id`, `swipe`, `text_input`, `rotate`, `back`, `deeplink`, `wait`).
  - Giriş (login) gerektiren ekranlar varsa, kullanıcıdan test hesabı veya emülatör snapshot'ı (`auth_ready` gibi) iste; şifreleri **asla** `qa_config.json` veya repoya yazma.

### 3. `.gitignore` Güncellemesi
Projenin `.gitignore` dosyasına şu satırı ekle (ekran görüntüleri ve loglar git'e girmesin):
```gitignore
qa/reports/
```

### 4. Kuru Koşu ve İlk Gerçek Doğrulama
1. Önce araç ve config doğrulaması yap:
   ```bash
   python3 qa/run_qa.py --dry-run
   ```
2. Ardından ilk gerçek QA koşusunu çalıştır:
   ```bash
   python3 qa/run_qa.py
   ```
3. Koşu bittiğinde `qa/reports/<son_klasor>/report.md` dosyasını oku ve üretilen `.png` ekran görüntülerini görsel olarak incele.
   - Bir akış adımı butonu bulamazsa, ilgili `*_layout.json` dosyasındaki gerçek `text`, `desc` veya `resource_id` değerlerine bakarak `qa/qa_config.json` dosyasını düzelt ve tekrar doğrula.

---

## Faz 2: Her Geliştirmede QA Çalışma Kuralları

Bu kuralları projenin kendi `AGENTS.md` / `CLAUDE.md` / `.cursorrules` dosyasına da ekleyebilirsin:

1. **Ölçeğe Göre Doğrulama:**
   - **Küçük hata düzeltmeleri / mantık değişiklikleri:** İlgili birim testlerini çalıştır. UI veya yaşam döngüsü etkileniyorsa `python3 qa/run_qa.py --skip-unit` ile hızlı emülatör doğrulaması yap.
   - **Büyük özellik / yeni ekran / sürüm öncesi:** Tam QA koşusu (`python3 qa/run_qa.py` veya `--release`) çalıştır. Tüm kapılar (`unit_tests`, `build_apk`, `cold_start_ttid`, `flow:*`, `memory_pss`, `zero_crash_anr`) yeşil (`PASS`) olmadan işi "tamamlandı" sayma.
2. **Görsel İnceleme & Referans Kıyası:**
   - Büyük UI değişikliklerinde üretilen `qa/reports/<ts>/*.png` ekran görüntülerini mutlaka açıp incele (taşma, kesilme, karanlık/aydınlık tema okunurluğu, hizalama).
   - `qa/references/` klasöründe tasarım/referans görselleri varsa onlarla kıyasla.
3. **Canlı Hata Ayıklama (Opsiyonel `mobile-mcp`):**
   - Otomatik scriptin yakalayamadığı etkileşimli bir sorun olursa, `--keep-emulator` ile emülatörü açık bırakıp `mobile-mcp` (kuruluysa) veya `adb` üzerinden adım adım incele.
4. **Kaynak Temizliği:**
   - Test bittiğinde emülatörün kapandığından emin ol (`run_qa.py` varsayılan olarak kendisi kapatır). Arka planda unutulan emülatör süreçleri yüksek RAM tüketir.

---

## `flows` Adım Referansı (`qa_config.json`)

| Alan | Açıklama |
|------|----------|
| `name` | Adım adı (ekran görüntüsü dosya adında kullanılır) |
| `action` | `screenshot`, `tap_any`, `tap_text`, `tap_desc`, `tap_id`, `tap_coords`, `swipe`, `text_input`, `back`, `rotate`, `deeplink`, `wait` |
| `target` | Tıklanacak metin/desc/id, yazılacak metin, `"landscape"`/`"portrait"` veya deeplink URI |
| `wait_sec` | Aksiyon sonrası bekleme süresi (varsayılan: `2.0`) |
| `optional` | `true` ise hedef bulunamazsa kapı `FAIL` yerine `SKIP` olur |
| `exact` | `true` ise tam metin eşleşmesi arar (varsayılan: alt dize / case-insensitive) |
| `assert_text_present` | Ekranda mutlaka görünmesi gereken metinler listesi |
| `assert_text_absent` | Ekranda kesinlikle görünmemesi gereken metinler listesi (örn. `"has stopped"`, `"Error"`) |
