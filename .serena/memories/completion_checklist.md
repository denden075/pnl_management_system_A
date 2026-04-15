# Completion Checklist
作業完了前に最低限確認すること:
- `python -m py_compile server/app.py` が通ること
- 必要に応じて `node --check client/assets/js/app.js` と関連 JS が通ること
- `python server/app.py` でサーバーが起動すること
- 主要 API (`/api/dashboard`, `/api/projects`, `/api/projects/{id}`, `/api/expenses`) が応答すること
- 画面で対象機能の導線がつながっていること
  - 案件: 一覧、詳細、登録、編集、削除
  - 費用: 一覧、登録、編集、削除
- DB スキーマ変更があれば `database/schema.sql` と実 DB の整合を確認すること
- ドキュメントや Serena メモが古くなった場合は更新すること
