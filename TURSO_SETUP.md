# Turso Database Setup (for Render deployment)

The bot uses local SQLite in development and Turso in production (Render).

## Setup Steps

### 1. Install Turso CLI
```bash
curl -sSfL https://get.tur.so/install.sh | bash
```

### 2. Create Turso Account & Database
```bash
# Sign up (opens browser)
turso auth signup

# Create database
turso db create koth-bot

# Get database URL
turso db show koth-bot --url

# Create auth token
turso db tokens create koth-bot
```

### 3. Add to Render Environment Variables

In your Render dashboard, add these environment variables:
- `TURSO_DATABASE_URL` - from `turso db show` command
- `TURSO_AUTH_TOKEN` - from `turso db tokens create` command

### 4. Deploy to Render

The bot will automatically detect Turso credentials and use it in production.

## Local Development

Leave `TURSO_DATABASE_URL` unset in your local `.env` file to use local SQLite (`koth.db`).

## Database Management

```bash
# Open Turso shell
turso db shell koth-bot

# View tables
.tables

# Query games
SELECT * FROM games;

# View database info
turso db show koth-bot
```
