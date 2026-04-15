# Style And Conventions
- フロントエンドはフレームワークなしの Vanilla JavaScript で、`client/assets/js/` に責務を分割している。
- API 呼び出しは `client/assets/js/api.js` にまとめ、画面状態は `store.js` の共有ストアで持つ。
- 画面遷移は単一 HTML (`client/index.html`) 上でビュー切り替えを行う。
- CSS は `reset.css`, `variables.css`, `layout.css`, `components.css`, `pages.css` に分割している。
- サーバーは `server/app.py` 単体で、Python 標準ライブラリ中心のシンプルな実装。
- 金額表示はフロントで `Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" })` を使う。
- HTML へ文字列を差し込む箇所では `escapeHtml` を使う前提。
- 日本語 UI を採用しているが、PowerShell 表示は文字化けしやすいため、確認時は API 応答や UTF-8 ファイル内容も併用して判断する。
