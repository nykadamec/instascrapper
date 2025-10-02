# Plán refaktorování architektury projektu

## Cíle refaktorování
- Zlepšit organizaci složek a souborů pro lepší udržovatelnost
- Standardizovat názvy souborů
- Zajistit bezpečnost dat a konfigurací
- Umožnit postupné testování změn

## Fáze refaktorování (postupné, s testováním)

### Fáze 1: Příprava prostředí (priority: high)
- Ověřit aktuální stav projektu (spuštění testů, kontrola funkcionalit)
- Vytvořit bezpečnostní zálohu celého projektu (git branch nebo kopie)
- Identifikovat kritické závislosti

### Fáze 2: Analýza závislostí (priority: high)
- Zmapovat importy a závislosti mezi soubory v backendu
- Zmapovat importy v frontendu
- Identifikovat potenciální konflikty při přesouvání souborů

### Fáze 3: Backend refaktor (priority: medium)
- **3.1 Seskupit routes podle funkcionalit**
  - Vytvořit podsložky v `backend/src/routes/`: `auth/`, `posts/`, `users/`, atd.
  - Přesunout související soubory
  - Aktualizovat importy v ostatních souborech
- **3.2 Standardizovat názvy souborů**
  - Změnit `userModel.js` → `User.js` (model)
  - Použít PascalCase pro komponenty/modely
- **3.3 Vytvořit lib/ složku**
  - Přesunout sdílené utilities do `backend/src/lib/`

Po každé subfázi: spustit testy, ověřit funkcionalitu aplikace

### Fáze 4: Frontend refaktor (priority: medium)
- **4.1 Přesunout templates do ui/**
  - Integrovat `frontend/src/templates/` jako komponenty v `frontend/src/modules/ui/`
- **4.2 Restrukturovat modules/**
  - Přejít na feature-based strukturu: `auth/`, `scraping/`, `history/`, atd.

Po každé subfázi: spustit build, ověřit UI funkcionalnost

### Fáze 5: Bezpečnost a konfigurace (priority: high)
- **5.1 Aktualizovat .gitignore**
  - Přidat `data/`, `logs/`, `ssl/` do .gitignore
- **5.2 Vytvořit config/ složku**
  - Přesunout konfigurační soubory do `config/`

### Fáze 6: Scripts a dokumentace (priority: low)
- Vytvořit `scripts/` složku pro build a maintenance skripty
- Aktualizovat README s novou strukturou
- Přidat dokumentaci ke změnám

### Fáze 7: Finální validace (priority: high)
- Spustit všechny testy
- Ověřit funkčnost aplikace end-to-end
- Zkontrolovat výkon a bezpečnost
- Sloučit bezpečnostní zálohu

## Rizika a mitigace
- Zálohování před každou fází
- Testování po každé změně
- Možnost rollback při problémech

## Očekávané výhody
- Lepší organizace kódu
- Snadnější navigace a údržba
- Zvýšená bezpečnost
- Příprava pro budoucí rozšíření