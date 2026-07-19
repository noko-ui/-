# 🔮 Creator SNS Studio

占い・スピリチュアル×心理カウンセリング事業のためのSNS投稿管理・AI生成ツール。
claude.aiのアーティファクトとして作成したプロトタイプ(snspostmanagerv6)を、自分のマシン/サーバで動くウェブアプリとして移植したものです。

## 機能

- **投稿管理** — 下書き/予定/投稿済みのステータス管理、ターゲット層・投稿種別・コンテンツ軸によるフィルタリング。データはブラウザのlocalStorageに自動保存
- **AI生成** — ターゲット層×投稿種別×コンテンツ軸の設定から、タイトル・本文・制作メモをClaudeで一括生成(本文のみの再生成も可)
- **Suno × TikTok素材生成** — 投稿からSuno用の曲タイトル/英語スタイルプロンプト/歌詞、スライダー推奨値(スタイルの影響・奇抜さ)、TikTokキャプション/ハッシュタグ/動画構成案を生成し、ワンクリックでコピー
- **分類マトリクス / 戦略マップ** — ターゲット×投稿種別の推奨マトリクス、認知→信頼→誘導のファネル整理

## セットアップ

```bash
npm install
cp .env.example .env   # ANTHROPIC_API_KEY を設定
```

### 開発

```bash
npm run dev
```

- フロントエンド: http://localhost:5173 (Vite、/api はサーバへプロキシ)
- APIサーバ: http://localhost:3001

### 本番

```bash
npm run build
npm start   # http://localhost:3001 でフロントエンドとAPIを配信
```

## 構成

```
index.html / src/        React フロントエンド (Vite)
  App.jsx                メインUI (プロトタイプ移植)
  api.js                 バックエンド呼び出しクライアント
server/index.js          Express APIサーバ (Anthropic SDK)
shared/constants.js      フロント/サーバ共有の定数 (ターゲット層・投稿種別など)
```

## プロトタイプからの変更点

- **APIキーの保護**: ブラウザから直接 `api.anthropic.com` を叩く構成をやめ、Expressサーバ経由に変更。キーはサーバの環境変数にのみ置く
- **モデル更新**: 非推奨の `claude-sonnet-4-20250514` から `claude-opus-4-8` へ(`.env` の `ANTHROPIC_MODEL` で変更可)
- **構造化出力**: JSON返却の生成(投稿一括生成・Suno素材)は `output_config.format` のJSONスキーマ指定に変更し、パース失敗をなくした
- **ストレージ**: アーティファクト専用の `window.storage` を `localStorage` に置き換え

## 今後の拡張候補

- 予約投稿キュー + Instagram Graph API / X API / TikTok Content Posting API 連携(各SNSへの自動投稿)
- カルーセル画像のテンプレート自動生成
- localStorage → DB化(マルチデバイス/将来のSaaS化)
