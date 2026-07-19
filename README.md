# 🔮 Creator SNS Studio

占い・スピリチュアル×心理カウンセリング事業のためのSNS投稿管理・AI生成ツール。
claude.aiのアーティファクトとして作成したプロトタイプ(snspostmanagerv6)を、自分のマシン/サーバで動くウェブアプリとして移植したものです。

## 機能

- **投稿管理** — 下書き/予定/投稿済みのステータス管理、ターゲット層・投稿種別・コンテンツ軸によるフィルタリング。データはサーバ(`data/posts.json`)に自動保存(旧localStorageデータは初回起動時に自動引き継ぎ)
- **AI生成** — ターゲット層×投稿種別×コンテンツ軸の設定から、タイトル・本文・制作メモをClaudeで一括生成(本文のみの再生成も可)
- **予約投稿キュー** — ステータス「予定」+ 投稿予定日時を設定すると、サーバのスケジューラ(毎分チェック)が時刻到来時に自動投稿。失敗時は最大3回リトライし、結果を投稿詳細に表示
- **Instagram自動投稿** — Graph APIで単一画像・カルーセル(画像スライド、最大10枚)・リール動画(.mp4/.mov)に対応。詳細画面の「今すぐ投稿」で即時投稿も可能。X / TikTok はパブリッシャー登録制の基盤のみ用意(今後追加)
- **カルーセル画像の自動生成** — 本文から「悩み提示→共感→気づき→まとめ→CTA」の5枚構成をClaudeが作り、ブラウザのCanvasで1080×1350のスライド画像に描画。プレビュー確認後、ワンクリックでアップロードしてメディアに追加
- **メディアアップロード** — 画像/動画をフォームから直接アップロード(`data/media/`に保存、`/media/...`で配信)。アップロードしたメディアをInstagramへ投稿するには`.env`の`PUBLIC_BASE_URL`にサーバの公開URLを設定(Instagram側がURLへ取得しに来るため)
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

## Instagram連携のセットアップ

1. Instagramアカウントを**ビジネス/クリエイターアカウント**に切り替え、**Facebookページ**と連携する
2. [developers.facebook.com](https://developers.facebook.com) でアプリを作成し、`instagram_content_publish` 等の権限つき長期アクセストークンを取得(自分用アプリならMetaの審査は不要)
3. `.env` に `IG_USER_ID`(InstagramビジネスアカウントID)と `IG_ACCESS_TOKEN` を設定
4. 投稿フォームの「メディアURL」に**公開URL**の画像/動画を入力(Instagram側がURLから取得するため、ローカルファイルは不可。1行=1メディア、複数行でカルーセル、`.mp4`/`.mov`はリール動画)

投稿予定日時が過ぎた「予定」ステータスの投稿は毎分のスケジューラが自動投稿します(旧データの日付のみ指定は朝9時扱い)。トークンは約60日で失効するため、失効時は再取得してください(投稿詳細のエラー表示で気づけます)。

## 構成

```
index.html / src/        React フロントエンド (Vite)
  App.jsx                メインUI (プロトタイプ移植 + 自動投稿パネル)
  api.js                 バックエンド呼び出しクライアント
  carousel.js            カルーセルスライドのCanvas描画 (1080×1350)
server/index.js          Express APIサーバ (Anthropic SDK, 投稿CRUD, メディアアップロード)
server/scheduler.js      予約投稿スケジューラ (毎分チェック・リトライ制御)
server/publishers/       プラットフォーム別の投稿実装 (instagram.js)
server/store.js          投稿データの永続化 (data/posts.json)
shared/constants.js      フロント/サーバ共有の定数 (ターゲット層・投稿種別など)
```

## プロトタイプからの変更点

- **APIキーの保護**: ブラウザから直接 `api.anthropic.com` を叩く構成をやめ、Expressサーバ経由に変更。キーはサーバの環境変数にのみ置く
- **モデル更新**: 非推奨の `claude-sonnet-4-20250514` から `claude-opus-4-8` へ(`.env` の `ANTHROPIC_MODEL` で変更可)
- **構造化出力**: JSON返却の生成(投稿一括生成・Suno素材)は `output_config.format` のJSONスキーマ指定に変更し、パース失敗をなくした
- **ストレージ**: アーティファクト専用の `window.storage` を `localStorage` に置き換え

## 今後の拡張候補

- X API / TikTok Content Posting API 連携(`server/publishers/` にパブリッシャーを追加するだけで組み込める構造)
- カルーセルテンプレートのバリエーション(配色・レイアウトの選択)
- JSONファイル → DB化(マルチデバイス/将来のSaaS化)

## 制約・注意

- シングルユーザー前提。複数ブラウザで同時編集すると後勝ちで上書きされます
- Instagram APIの投稿上限は1アカウントあたり24時間で約50件(個人利用では問題なし)
