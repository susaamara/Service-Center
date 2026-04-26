# e-prasanka POS – Amazon Free Tier එකේ Run කරන්න

මේ guide එකෙන් **AWS Free Tier** භාවිතා කරලා මේ project එක EC2 එකක run කරන හැටි කියලා දෙනවා. Database එකත් එක් EC2 එකේම (PostgreSQL) run කරනවා.

---

## Free Tier එකේ ලැබෙන දේ (සාමාන්යයෙන්)

- **EC2:** t2.micro හෝ t3.micro – මාස 750 hours (12 months)
- **Storage:** 30 GB
- තවත් සේවා (RDS, S3, etc.) – මේ setup එකට අපි **එක EC2 එකක්** විතරයි use කරනවා (රුපියල් 0)

---

## පියවර 1: AWS Account එක හදන්න

1. [aws.amazon.com](https://aws.amazon.com) → **Create an AWS Account**
2. Email, password, ක්‍රෙඩිට් කාඩ් එක (verification එකට) දාන්න
3. Free tier එකට sign up වෙන්න

---

## පියවර 2: EC2 Instance එක Create කරන්න

1. AWS Console එකෙන් **EC2** search කරන්න → **Launch Instance** click කරන්න

2. **Name:** `e-prasanka-pos` (ඕනෙ නමක්)

3. **AMI:** **Ubuntu Server 22.04 LTS** තෝරන්න

4. **Instance type:** **t2.micro** (Free tier eligible) තෝරන්න

5. **Key pair:** **Create new key pair**
   - Name: `e-prasanka-key`
   - Type: RSA, Private key: .pem
   - Download කරලා `.pem` file එක safe තැනක තියන්න (SSH එකට ඕනෙ)

6. **Network settings:**
   - **Allow SSH** (port 22) – Your IP එකෙන්
   - **Allow HTTP** (port 80) – Anywhere 0.0.0.0/0 (browser එකෙන් access කරන්න)
   - **Allow HTTPS** (443) – ඕනෙ නම්
   - **Custom TCP** – Port **5050** (ඔබේ app එක) – Anywhere 0.0.0.0/0  
     (හෝ ඉහත එකට පස්සේ Nginx use කරලා 80 → 5050 කරන්න පුළුවන්)

7. **Storage:** 20–30 GB (default 8 GB එකත් පුළුවන්)

8. **Launch instance** click කරන්න

---

## පියවර 3: EC2 එකට Connect වෙන්න

1. EC2 Console එකෙන් ඔබේ instance එක select කරන්න
2. **Connect** click කරන්න → **SSH client** tab එක
3. එහෙ **Example** එකේ command එක copy කරන්න. එය මේ වගේ තියෙන්න පුළුවන්:

```bash
ssh -i "e-prasanka-key.pem" ubuntu@ec2-XX-XX-XX-XX.compute-1.amazonaws.com
```

4. Terminal/PowerShell (local PC එකේ) open කරලා `.pem` file එක තියෙන folder එකට යන්න. ඉහත command එක run කරන්න.  
   (Windows එකේ **WSL** හෝ **Git Bash** use කරන්න පුළුවන්.)

පළමු වතාවට `Are you sure you want to continue connecting?` එනවා නම් **yes** ලියලා Enter එක දාන්න.

---

## පියවර 4: Server එකේ Project එක Setup කරන්න

EC2 එකට SSH කරලා connect වුණාට පස්සේ:

**කෙටි මාර්ගය (setup script එකක් run කරන්න):**

Project එක clone කරලා (හෝ upload කරලා) folder එකට ගිහින්:

```bash
cd ~/prasanka   # හෝ ඔබ project එක තියෙන තැන
bash scripts/aws-setup-ubuntu.sh
```

Script එක Node.js, PostgreSQL, database, npm install, client build, PM2 එකට දක්වා දෙනවා. ඉතිරි වෙන්නේ `.env` එකේ password එක හොඳට මාරු කරලා, Security Group එකේ **5050** port එක open කරලා browser එකෙන් `http://EC2_IP:5050` open කරන්න.

---

**අතින් කරන්න ඕනෙ නම්** – පියවර 4.1 එකෙන් පටන් ගන්න:

### 4.1 Node.js සහ Git install කරන්න

```bash
sudo apt update
sudo apt install -y git curl

# Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

node -v   # v20.x එකක් පෙන්වයි
```

### 4.2 PostgreSQL install කරන්න

```bash
sudo apt install -y postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

### 4.3 Database එක හදන්න

```bash
sudo -u postgres psql -c "CREATE USER newpos WITH PASSWORD 'ඔබේ_රහස්_පදය';"
sudo -u postgres psql -c "CREATE DATABASE newpos OWNER newpos;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE newpos TO newpos;"
```

`ඔබේ_රහස්_පදය` යටින් ශක්තිමත් password එකක් දාන්න.

### 4.4 Project එක Clone කරන්න (GitHub එකෙන්)

ඔබේ repo එක GitHub එකේ තියෙනවා නම්:

```bash
cd ~
git clone https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git prasanka
cd prasanka
```

(YOUR_USERNAME, YOUR_REPO_NAME ඔබේ ඒවා දාන්න.)

**හෝ** – Git නැති නම්: local PC එකෙන් project එක zip කරලා **SCP** use කරලා server එකට යවන්න:

```bash
# Local PC එකේ (PowerShell/WSL) – project folder එකෙන්
scp -i "e-prasanka-key.pem" -r E:\prasanka ubuntu@ec2-XX-XX-XX-XX.compute-1.amazonaws.com:~/prasanka
```

පස්සේ EC2 එකේ:

```bash
cd ~/prasanka
```

### 4.5 Environment file එක හදන්න

```bash
cp .env.example .env
nano .env
```

`.env` එකේ මේක වගේ තියෙන්න ඕනෙ (ඔබේ password එක දාන්න):

```
PORT=5050
NODE_ENV=production

DB_HOST=localhost
DB_PORT=5432
DB_NAME=newpos
DB_USERNAME=newpos
DB_PASSWORD=ඔබේ_රහස්_පදය
```

Save: **Ctrl+O**, Enter, **Ctrl+X**.

### 4.6 Dependencies Install කරලා Build කරන්න

```bash
npm install
cd client && npm install && npm run build && cd ..
```

### 4.7 App එක හිටියට Run කරන්න (PM2)

```bash
sudo npm install -g pm2
pm2 start server.js --name "e-prasanka"
pm2 save
pm2 startup
```

අවසානයේ `sudo env PATH=...` එකක් දෙනවා නම් ඒ command එක copy කරලා run කරන්න (reboot එකෙන් පස්සේත් app එක ආපහු start වෙන්න).

---

## පියවර 5: Browser එකෙන් Open කරන්න

1. EC2 Console එකෙන් ඔබේ instance එකේ **Public IPv4 address** එක copy කරන්න.
2. Browser එකෙන් යන්න: **http://YOUR_EC2_IP:5050**

උදා: `http://54.123.45.67:5050`

**Security Group** එකේ **Inbound** එකේ port **5050** open කරලා තියෙනවාද බලන්න (පියවර 2).

---

## තවත් දේවල්

### App එක Restart / Stop

```bash
pm2 restart e-prasanka
pm2 stop e-prasanka
pm2 logs e-prasanka
```

### Domain එකක් දාන්න (optional)

- **Route 53** හෝ අන්තිමේ ඕනෙ domain එකක් EC2 **Public IP** එකට point කරන්න.
- Port 80 use කරන්න ඕනෙ නම් Nginx install කරලා proxy කරන්න: `80 → localhost:5050`.

### Backup

- Database: `pg_dump` use කරලා backup එකක් ගන්න.
- Code: GitHub එකට push කරලා තියන්න.

---

## කෙටි සාරාංශය

| කාරණය        | අගය |
|----------------|------|
| OS             | Ubuntu 22.04 LTS |
| Instance       | t2.micro (Free tier) |
| App port       | 5050 |
| Database       | PostgreSQL (same EC2) |
| Process manager| PM2 |

මේකෙන් ඔබේ e-prasanka POS app එක Amazon Free Tier EC2 එකේ run වෙනවා. ප්‍රශ්න තියෙනවා නම් ඒ කොටස කියන්න.
