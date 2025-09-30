# Nastavení Cloudflare R2 a D1

Tento dokument popisuje, jak nastavit Cloudflare R2 a D1 pro ukládání uživatelských dat místo lokálních souborů.

## 1. Vytvoření Cloudflare účtu

1. Přejděte na [cloudflare.com](https://cloudflare.com)
2. Zaregistrujte se nebo se přihlaste
3. Ověřte svůj účet

## 2. Nastavení R2 Storage

### Vytvoření R2 bucketu

1. Přejděte do **R2** v Cloudflare dashboard
2. Klikněte na **Create bucket**
3. Zadejte název bucketu: `instascrapper-data`
4. Vyberte region (doporučujeme `WEUR` pro Evropu)

### Vytvoření R2 API tokenu

1. Přejděte do **R2** -> **API Tokens**
2. Klikněte na **Create API token**
3. Zadejte název tokenu: `Instagram Scraper R2`
4. Vyberte bucket: `instascrapper-data`
5. Nastavte oprávnění:
   - **Object Read & Write**
   - **Bucket Read & Write**
6. Klikněte na **Create token**
7. **DŮLEŽITÉ**: Uložte si `Access Key ID` a `Secret Access Key`

### Nastavení veřejného přístupu (volitelné)

Pokud chcete, aby obrázky byly veřejně dostupné:

1. Přejděte do **R2** -> váš bucket
2. Klikněte na **Settings** -> **Public Access**
3. Povolte **Allow public access**
4. Získejte **Public bucket URL**

## 3. Nastavení D1 Database

### Vytvoření D1 databáze

1. Přejděte do **D1** v Cloudflare dashboard
2. Klikněte na **Create database**
3. Zadejte název: `instascrapper`
4. Vyberte region (stejný jako R2)

### Vytvoření databázového schématu

Spusťte následující SQL příkazy v D1 konzoli:

```sql
-- Tabulka uživatelů
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_login DATETIME
);

-- Tabulka uživatelských nastavení
CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY,
  theme TEXT DEFAULT 'dark',
  language TEXT DEFAULT 'cs',
  notifications BOOLEAN DEFAULT 1,
  auto_save BOOLEAN DEFAULT 1,
  max_history_items INTEGER DEFAULT 50,
  max_saved_items INTEGER DEFAULT 100,
  auto_download BOOLEAN DEFAULT 1,
  image_quality TEXT DEFAULT 'high',
  show_notifications BOOLEAN DEFAULT 1,
  save_history BOOLEAN DEFAULT 1,
  use_custom_apify_token BOOLEAN DEFAULT 0,
  apify_token TEXT,
  fast_mode BOOLEAN DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Tabulka historie vyhledávání
CREATE TABLE history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  url TEXT NOT NULL,
  username TEXT DEFAULT 'Unknown',
  caption TEXT,
  images TEXT NOT NULL,
  searched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Tabulka uložených příspěvků
CREATE TABLE saved_posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  image_url TEXT NOT NULL,
  caption TEXT,
  likes TEXT DEFAULT '0',
  saved_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Indexy pro lepší výkon
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_history_user_id ON history(user_id);
CREATE INDEX idx_history_searched_at ON history(searched_at);
CREATE INDEX idx_saved_posts_user_id ON saved_posts(user_id);
CREATE INDEX idx_saved_posts_saved_at ON saved_posts(saved_at);
CREATE INDEX idx_user_settings_user_id ON user_settings(user_id);
```

## 4. Nastavení environment proměnných

Zkopírujte `.env.example` do `.env` a vyplňte následující hodnoty:

```bash
# Cloudflare Configuration
CLOUDFLARE_ACCOUNT_ID=vase-account-id

# R2 Storage Configuration
CLOUDFLARE_R2_ACCESS_KEY=vas-r2-access-key-id
CLOUDFLARE_R2_SECRET_KEY=vas-r2-secret-access-key
CLOUDFLARE_R2_BUCKET_NAME=instascrapper-data

# R2 Public Bucket URL (pokud používáte veřejný přístup)
CLOUDFLARE_R2_PUBLIC_BUCKET=vase-public-bucket-url

# D1 Database Configuration (pro development)
CLOUDFLARE_D1_DATABASE_PATH=./data/cloudflare-d1.db
```

### Získání Account ID

1. Přejděte do Cloudflare dashboard
2. Vlevo dole klikněte na váš účet
3. Zkopírujte **Account ID**

## 5. Migrace existujících dat

Po nastavení Cloudflare spusťte migration skript:

```bash
node tests/migrate-to-cloudflare.js
```

Tento skript:
- Přenese uživatele z `users.json` do D1
- Přenese uživatelská nastavení do D1
- Přenese historii vyhledávání do D1
- Přenese uložené příspěvky do D1
- Přenese obrázky do R2 bucketu

## 6. Produkční nasazení

### Wrangler konfigurace

Vytvořte `wrangler.toml` v kořenovém adresáři:

```toml
name = "instagram-scraper"
main = "app.js"
compatibility_date = "2024-01-01"

[env.production]
routes = [
  { pattern = "api.yourdomain.com/*", zone_name = "yourdomain.com" }
]

[[d1_databases]]
binding = "DB"
database_name = "instascrapper"
database_id = "vas-database-id"

[[r2_buckets]]
binding = "R2_BUCKET"
bucket_name = "instascrapper-data"
```

### Deployment

```bash
# Nainstalujte wrangler globálně
npm install -g wrangler

# Přihlaste se
wrangler auth login

# Deploy
wrangler deploy
```

## 7. Troubleshooting

### R2 nejde připojit
- Zkontrolujte Access Key a Secret Key
- Ověřte Account ID
- Zkontrolujte, zda bucket existuje

### D1 nejde připojit
- Zkontrolujte cestu k databázi
- Ověřte, zda databáze existuje
- Zkontrolujte oprávnění

### Migration selže
- Zkontrolujte, zda existují zdrojové soubory
- Ověřte oprávnění k zápisu
- Zkontrolujte velikost dat (D1 má limity)

## 8. Limity a ceny

### R2 Storage
- **Free tier**: 10GB storage, 1GB egress/měsíc
- **Placené**: $0.015/GB/měsíc storage, $0.055/GB egress

### D1 Database
- **Free tier**: 500k rows, 1GB storage
- **Placené**: $0.001/100k rows read, $1/GB storage

### Doporučení
- Pravidelně mažte starou historii (nad 50 položek)
- Komprimujte obrázky před uploadem
- Implementujte cache layer pro často čtená data

## 9. Monitoring

Po nasazení sledujte:
- R2 storage utilization
- D1 query performance
- API response times
- Error rates

Použijte Cloudflare dashboard pro monitoring a analytics.
