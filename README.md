# SQUAD.IO — Ordu Arenası (Web & Mobil Uyumlu)

Agar.io mantığında **2.5D Ordu / Squad Arenası** web ve mobil uyumlu çok oyunculu oyun. 3 farklı oyun modu, 3 kahraman sınıfı, kurulabilir savunma kuleleri, Altın + Güçlendirme Puanı (GP) yükseltme sistemi, 10 dakikalık maç döngüsü ve canlı Admin Paneli içerir!

## Oyun Modları
- **⚔️ Klasik Arena (10 Dk):** Serbest büyüme, iskelet kampları, savunma kuleleri, liderlik yarışı ve maç sonu Şampiyon Podyumu.
- **🔥 Battle Royale:** Harita kenarlarından daralan kızıl fırtına çemberi, yeniden doğuş yok — son hayatta kalan ordu kazanır!
- **🏰 Kule Savunma (10 Kişilik Co-op):** 10 kişilik takım halinde haritanın merkezindeki **Kutsal Kale**'yi 15 dalga boyunca iskeletlere, dev zırhlı iskeletlere ve Altın Boss'lara karşı savun!

## Yeni Sistemler
- **3 Kahraman Sınıfı:** Şövalye Kral (yakın kılıç), Okçu Komutan (hızlı + uzun menzil), Baş Büyücü (alan hasarı).
- **Kule Kurma (`4` / `5`):** Stratejik noktalara **Okçu Kulesi (80g)** ve alan hasarlı **Top Kulesi (130g)** kur.
- **Gold + Güçlendirme Puanı (GP) & Seviye 1→5 Yükseltme (`U`):** Kahraman, Şövalye (**Lv 3+ Altın Paladin görünümü!**), Okçu, Büyücü ve Kule yükseltmeleri + kalıcı kariyer istatistikleri.
- **Admin Sistemi (`F2` veya `🛡️ Admin`):** Varsayılan şifre `admin123` (Node.js sunucuda `ADMIN_KEY` ortam değişkeniyle değiştirilebilir).
- **Tam Mobil Uyum:** Dokunmatik cihazlarda ve dar ekranlarda otomatik **Sanal Joystick**, sağ el Dash/Kule/Yükselt butonları ve kompakt arayüz (`📱` butonuyla masaüstünde de açılıp kapanabilir).

## Çalıştırma
### 1. Kurulumsuz Yerel Oynama (Windows)
```powershell
powershell -ExecutionPolicy Bypass -File .\start-local.ps1
```
Tarayıcıdan `http://localhost:3000` adresini aç.

### 2. Gerçek Çok Oyunculu Sunucu (Node.js — 3 Eş Zamanlı Oda)
```bash
npm install
npm start
```
İstemci WebSocket sunucusunu otomatik algılar ve seçilen modun canlı çok oyunculu odasına bağlanır.
