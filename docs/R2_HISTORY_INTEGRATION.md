# Cloudflare R2 - Integrace pro History Images

## Přehled
Kompletní implementace Cloudflare R2 storage pro ukládání a načítání obrázků z historie. Všechny obrázky (nové i staré) se nyní načítají z R2 místo lokálního úložiště.

## Co bylo implementováno

### 1. Opravena URL generace pro R2 (`backend/src/utils/cloudflare.js`)

**Změna:**
```javascript
// Před:
return `https://${process.env.CLOUDFLARE_R2_PUBLIC_BUCKET}.r2.cloudflarestorage.com/${key}`;

// Po:
const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || 'instascrapper-data';
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
return `https://${accountId}.r2.cloudflarestorage.com/${bucketName}/${key}`;
```

**Důvod:** URL musí obsahovat Account ID pro správné generování veřejných R2 URL.

**Výsledný formát:**
```
https://fc177d2153a86a2a5b3f91eef89da2bc.r2.cloudflarestorage.com/instascrapper-data/userId/postCode/0.jpg
```

### 2. GET endpoint - Načítání historie s R2 URL (`backend/src/routes/history.js`)

**Nová funkcionalita:**
- Automatické generování R2 URL pro všechny položky v historii
- Podpora starých položek bez R2 URL
- Převod lokálních cest na R2 URL při načítání

**Proces:**
1. Načtení historie z databáze
2. Pro každou položku:
   - Extrahování post code z URL
   - Generování R2 URL pro všechny obrázky
   - Přidání `r2Url`, `r2Key` a `localPath` do každého obrázku
3. Vrácení historie s kompletními R2 URL

**Příklad response:**
```json
{
  "success": true,
  "history": [
    {
      "id": "...",
      "url": "https://www.instagram.com/p/ABC123/",
      "images": [
        {
          "r2Url": "https://fc177d2153a86a2a5b3f91eef89da2bc.r2.cloudflarestorage.com/instascrapper-data/user123/ABC123/0.jpg",
          "r2Key": "user123/ABC123/0.jpg",
          "localPath": "https://fc177d2153a86a2a5b3f91eef89da2bc.r2.cloudflarestorage.com/instascrapper-data/user123/ABC123/0.jpg",
          "caption": "..."
        }
      ]
    }
  ]
}
```

### 3. POST endpoint - Nahrávání nových obrázků do R2 (`backend/src/routes/history.js`)

**Přidané funkce:**
- Automatické stahování obrázků z Instagram URL
- Upload stažených obrázků do R2
- Ukládání R2 URL místo původních Instagram URL
- Kontrola duplicitních obrázků (cache)
- Statistiky uploadů

**Proces:**
1. Když uživatel přidá post do historie
2. Backend extrahuje post code z URL
3. Pro každý obrázek:
   - Stáhne obrázek z Instagram
   - Nahraje do R2: `userId/postCode/imageIndex.jpg`
   - Vygeneruje veřejnou R2 URL
   - Uloží R2 URL do databáze

**Response obsahuje uploadStats:**
```json
{
  "success": true,
  "message": "Položka přidána do historie",
  "item": { ... },
  "totalCount": 5,
  "uploadStats": {
    "total": 3,
    "uploaded": 3,
    "cached": 0,
    "failed": 0
  }
}
```

## Struktura úložiště v R2

```
instascrapper-data/
├── {userId}/
│   ├── {postCode}/
│   │   ├── 0.jpg
│   │   ├── 1.jpg
│   │   └── 2.jpg
│   └── {anotherPostCode}/
│       └── 0.jpg
└── {anotherUserId}/
    └── ...
```

## Environment proměnné

Zajistěte, že máte v `.env.local`:

```env
CLOUDFLARE_ACCOUNT_ID=fc177d2153a86a2a5b3f91eef89da2bc
CLOUDFLARE_R2_ACCESS_KEY=74ed26ca303ce1e01c3d12c4561a5b09
CLOUDFLARE_R2_SECRET_KEY=01dc27674c64020cea71fe59c7adb89c2e6c05b4e7889f2ce0837ec209f9249c
CLOUDFLARE_R2_BUCKET_NAME=instascrapper-data
```

## Výhody implementace

1. **Trvalé uložení**: Obrázky zůstávají dostupné i když Instagram URL expirují
2. **Rychlost**: Stahování z R2 je rychlejší než z Instagramu
3. **Cache**: Duplicitní obrázky se nestahují znovu
4. **Bezpečnost**: Nemusíme ukládat Instagram credentials
5. **Škálovatelnost**: R2 má neomezené úložiště

### 4. Frontend - Zobrazení placeholderů (`frontend/src/modules/HistoryManager.js`)

**Změna:** Obrázky v historii se nenačítají, místo toho se zobrazuje placeholder s ikonou a textem "Post Image".

**Důvod:** Optimalizace výkonu a snížení síťového provozu - obrázky se načítají pouze při kliknutí v modalu.

**Implementace:**
- Odstraněno lazy loading
- Odstraněny všechny `<img>` tagy z historie
- Nahrazeno statickým SVG placeholder s ikonou obrázku
- Zachovány funkcionality: kliknutí, hover efekty, informace o postu

## Závislosti

- `@aws-sdk/client-s3` - již nainstalováno
- Existující `imageDownloader` utility
- Existující `r2Utils` utility
- Existující `cloudflareUtils` utility

## Testování

Pro otestování:
1. Přihlaste se do aplikace
2. Přidejte Instagram post do historie
3. Zkontrolujte že v historii se zobrazuje placeholder (ikona + "Post Image")
4. Klikněte na post - měl by se otevřít modal s obrázkem z R2
5. Zkontrolujte logs pro upload statistiky při přidávání do historie

## Možná vylepšení

1. Paralelní upload obrázků (nyní sekvenční)
2. Optimalizace velikosti obrázků před uploadem
3. Automatické mazání starých obrázků
4. CDN integrace pro rychlejší doručování
5. Thumbnail generování

## Poznámky

- Obrázky se nahrávají sekvenčně s 500ms zpožděním mezi requesty
- Failed uploady neblokují přidání do historie
- Original Instagram URL se zachovává jako fallback
- R2 automaticky kontroluje duplicity

