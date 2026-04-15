# Suggested Commands
## App run
- `python server/app.py`
- ブラウザで `http://127.0.0.1:8000` を開く

## Basic verification
- `python -m py_compile server/app.py`
- `node --check client/assets/js/app.js`
- `node --check client/assets/js/router.js`
- `Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/projects`
- `Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/expenses`

## DB checks
- `Get-Content database/schema.sql`
- SQLite の確認は Python 経由で実施するのが安全

## File locations
- Frontend entry: `client/index.html`
- Frontend app logic: `client/assets/js/app.js`
- API layer: `client/assets/js/api.js`
- Server entry: `server/app.py`
- DB schema: `database/schema.sql`
- Design docs: `Docs/Client_App_Design.md`, `Docs/DB_Docs`
