# Kahraman Mezatı

2-5 kişilik, tek cihazda oynanan Marvel / DC açık artırma kart oyunu. Kartlar sırayla açılır, oyuncular parayla teklif verir; en güçlü 5'li desteyi kuran kazanır. Güç puanları varsayılan olarak gizlidir: kimin güçlü olduğunu bilmek oyuncuya kalır.

**Oyna:** https://esware.github.io/hero-auction/

## Evrenler
Marvel · DC · MCU · DCEU · X-Men Filmleri · Arrowverse · Spider-Man Filmleri · Batman Filmleri

İstenen evrenler birlikte seçilip karıştırılabilir (ör. MCU + DCEU).

## Kurallar
- Herkes 100 altınla başlar. Taban fiyat tüm kartlarda 10'dur.
- Sırası gelen oyuncu açılan karta ilk fiyatı verir ya da pas geçer; pas geçerse hak sıradakine geçer.
- Rakipler sırayla artırır ya da çekilir; son teklifi veren kartı alır. Kimse istemezse kart yanar.
- **Mecburi kart:** parası taban fiyata yetmeyen oyuncunun sırasında açılan kartı rakipler almazsa, kart bedavaya ona kalır.
- Herkesin destesi 5 kart olunca ya da kartlar bitince güçler açıklanır; toplam gücü en yüksek deste kazanır (eşitlikte kalan para).
- Güçler kurulumda "Açık" seçilerek ya da oyun içi menüden görünür yapılabilir.

## Güç puanları (kaynak)
Veri: [Superhero API](https://akabab.github.io/superhero-api/) (kaynağı [SuperHeroDB](https://www.superherodb.com/)). Her karakterin altı özelliği vardır; genel güç bunların ağırlıklı ortalamasıdır:
zeka %12, kuvvet %18, hız %14, dayanıklılık %18, güç %22, dövüş %16. Puan 100 üzerinden bir ondalıklıdır ve hiçbir karakterin puanı eşit değildir (eşit çıkanlar 0.1'lik adımlarla ayrılır).

## Geliştirme
Build adımı yok; statik dosyalar.

```bash
npx http-server . -p 8765      # yerelde çalıştır
node tools/build-data.mjs      # veriyi ve görselleri yeniden üret (Python + Pillow gerekir)
node tools/sim-test.mjs        # oyun motoru testleri
```

Karakter ve evren listeleri `tools/curation.mjs` içinde düzenlenir.

## Telif
Ticari olmayan hayran projesidir. Karakterler ve görseller ilgili hak sahiplerine (Marvel, DC Comics) aittir; görseller Superhero API üzerinden alınmıştır.
