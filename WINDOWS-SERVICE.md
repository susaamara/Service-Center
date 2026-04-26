# POS Server – Windows Startup Service

Server එක Windows start වෙනකොටම තමන් ආපහු start වෙන්න (service එකක් විදිහට) set කරන්න.

## පියවර

### 1. Dependencies install කරන්න

```bash
npm install
```

### 2. Client build කරන්න (පළමු වතාවට හෝ client වෙනස් කළා නම්)

```bash
npm run build
```

### 3. Service install කරන්න (Administrator ලෙස)

- **Command Prompt හෝ PowerShell** “Run as administrator” කරලා open කරන්න.
- Project folder එකට යන්න:
  ```bash
  cd E:\prasanka
  ```
- Service install කරන්න:
  ```bash
  npm run service:install
  ```

මේකෙන් **POS-Server** නම් Windows service එක install වෙලා, PC restart කළත් server එක තමන් ආපහු start වෙයි.

### 4. Service එක ඉවත් කරන්න (අවශ්‍ය නම්)

Administrator command prompt එකෙන්:

```bash
cd E:\prasanka
npm run service:uninstall
```

## සේවාව (Service) කළමනාකරණය

- **Services** open කරන්න: `Win + R` → `services.msc` → Enter  
- **POS-Server** සෙවීම → Right‑click → Start / Stop / Restart

## සටහන්

- `.env` එකේ `PORT=5050` (හෝ ඔබ use කරන port) set කරලා තියෙන්න.
- Service එක **server.js** විතරයි run කරනවා (backend). Frontend එක `client/build` එකෙන් server එකම serve කරනවා.
- Install / uninstall කරන වෙලාවේ **Run as administrator** අනිවාර්යයි.
