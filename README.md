# Kahraman Mezatı

2-5 kişilik, tek cihazda oynanan Marvel / DC açık artırma kart oyunu. Kartlar sırayla açılır, oyuncular parayla teklif verir; en güçlü 5'li desteyi kuran kazanır.

**Oyna:** https://esware.github.io/hero-auction/

## Modlar
Marvel · DC · Crossover · MCU · DCEU · X-Men Filmleri

## Kurallar
- Herkes 1000 altınla başlar.
- Sırası gelen oyuncu açılan karta ilk fiyatı verir (taban fiyat karta göre değişir) ya da pas geçer.
- Rakipler sırayla artırır ya da çekilir; son teklifi veren kartı alır.
- Herkesin destesi 5 kart olunca ya da kartlar bitince toplam gücü en yüksek deste kazanır (eşitlikte kalan para).

## Güç puanları
Puanlar [Superhero API](https://akabab.github.io/superhero-api/) (SuperHeroDB kökenli) verisindeki altı özelliğin ağırlıklı ortalamasıdır:
zeka %12, kuvvet %18, hız %14, dayanıklılık %18, güç %22, dövüş %16. Puan 100 üzerinden bir ondalıklıdır ve hiçbir karakterin puanı eşit değildir (eşit çıkanlar 0.1 kaydırılır).

## Geliştirme
Build adımı yok; statik dosyalar.

```bash
npx http-server . -p 8765      # yerelde çalıştır
node tools/build-data.mjs      # veriyi ve görselleri yeniden üret (Python + Pillow gerekir)
node tools/sim-test.mjs        # oyun motoru testleri
```

Karakter listeleri `tools/curation.mjs` içinde düzenlenir.

## Telif
Ticari olmayan hayran projesidir. Karakterler ve görseller ilgili hak sahiplerine (Marvel, DC Comics) aittir; görseller Superhero API üzerinden alınmıştır.
