# MoneyForward Asset Graph

[![Version](https://img.shields.io/badge/version-2.9.0-2563eb)](manifest.json)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-16a34a)](manifest.json)
[![Chrome](https://img.shields.io/badge/Browser-Google%20Chrome-4285f4)](https://www.google.com/chrome/)
[![Privacy](https://img.shields.io/badge/privacy-local%20only-0f766e)](PRIVACY_POLICY.md)
[![License](https://img.shields.io/badge/license-MIT-111827)](#ライセンス)

マネーフォワード ME の資産推移画面に、見やすいグラフ表示とCSV保存機能を追加するChrome拡張機能です。

資産総額の推移、資産カテゴリ別の内訳、前回からの増減をブラウザ上で確認できます。データ処理はローカルのブラウザ内で完結し、外部サーバーへ資産情報を送信しません。

## 現在のバージョン

- Extension version: `2.9.0`
- Manifest: `Manifest V3`
- 対象ページ: `https://moneyforward.com/bs/history*`
- 利用権限: `storage`
- データ処理: ブラウザ内で完結し、外部サーバーへ送信しません

## 主な機能

- 資産総額の推移を折れ線グラフで表示
- 預金、株式、投資信託などの内訳を積み上げグラフで表示
- 前回との差分を増減グラフで表示
- 縦グリッドの表示切り替え
- 期間指定、年指定、日付抽出、月末抽出に対応
- 日次データと月次データの切り替え
- 移動平均、サマリー表示、未来予測表示
- グラフデータのCSV保存、CSVコピー、画像コピー
- 複数テーマによる表示切り替え
- 取得データの一時キャッシュによる再表示の高速化

## 対応環境

- Google Chrome
- Manifest V3対応のChromium系ブラウザ
- マネーフォワード ME の資産推移ページ

## インストール

### Chrome Web Store 掲載準備

Chrome Web Store への掲載準備情報は [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md) にまとめています。ストア掲載前または審査中の場合は、次の開発用ビルドを読み込んで利用できます。

### 開発用ビルドを読み込む

```bash
scripts/build_extension.sh debug
```

Chromeで `chrome://extensions/` を開き、デベロッパーモードを有効にしてから、次のフォルダを「パッケージ化されていない拡張機能」として読み込みます。

```text
debug/moneyforward-asset-graph/
```

### リリース用ビルドを作成する

```bash
scripts/build_extension.sh release
```

生成物はリポジトリ直下の `release/` に配置されます。

```text
release/moneyforward-asset-graph/
release/moneyforward-asset-graph.zip
```

ビルドにはBash、Python 3、releaseではzipが必要です。スクリプト自身の位置からリポジトリを解決するため、別の作業ディレクトリからも実行できます。出力前にmanifestのバージョン形式と参照ファイルを検証します。

ZIPには拡張機能として必要なファイルのみを含め、`.DS_Store` や `__MACOSX` は除外されます。

## 使い方

1. マネーフォワード ME の資産推移画面を開きます。
2. 画面上に追加される「グラフを表示」ボタンをクリックします。
3. 表示期間、抽出条件、グラフ形式を選びます。条件に応じて自動的に表示を更新します。
4. 「更新」でキャッシュを含めて取得し直します。
5. 必要に応じてCSV保存、CSVコピー、画像コピーを実行します。

グラフ上をドラッグすると一時的に拡大表示できます。ズーム解除で元の期間表示に戻り、CSVやサマリーには影響しません。

表示期間は「1年・3年・5年・10年・全期間」を維持し、初期値は10年です。全期間は従来通り最大20年です。指定年・任意期間は「詳細設定」から選べます。

移動平均は「なし・10日・20日・1ヶ月・3ヶ月」から選択でき、初期状態では無効です。1ヶ月は30日、3ヶ月は90日として、表示日を含む直近の日次資産総額を平均します。月末・特定日の抽出前のデータを使うため、表示点の間隔を変えても計算期間は変わりません。欠損日は除外し、期間に満たない場合は取得済みデータで計算します。日次表示では必要な前月以前のデータも取得し、取得に失敗した月を含む区間の移動平均は非表示にして通知します。

## 開発計画と検証

- [採用済みの最適化・リファクタリング計画](docs/refactoring-plan.md)
- [実装したデザインとスクリーンショットの生成方法](docs/design-refresh.md)

日付・CSV・移動平均・予測・期間・取得・キャッシュ・設定移行のテストは、Node.js 24で実行できます。

```bash
TZ=Asia/Tokyo node --test --test-isolation=none tests/*.test.mjs
```

LinuxのChromiumと `design-assets` の依存関係がある環境では、ビルド済みコードのブラウザ検証も実行できます。

```bash
scripts/build_extension.sh debug
node tests/browser-smoke.cjs
```

この検証は架空のCSVと保存領域を使い、期間の維持、移動平均の4期間、月をまたぐ計算、積み上げ・増減・予測、連続操作、取得中止、部分失敗、CSV、ズーム、テーマ、小さい画面での表示を確認します。`debug/design-desktop.png`、`debug/design-light.png`、`debug/design-mobile.png`に実画面を保存します。実際の拡張機能インストール、ログイン、MoneyForwardからの取得は別途確認が必要です。

## プロジェクト構成

```text
moneyforward-asset-graph/
├── manifest.json              # Chrome拡張機能の定義
├── loader.js                  # コンテンツスクリプトの読み込み
├── style.css                  # 拡張UIのスタイル
├── src/
│   ├── api/                   # 月別データ取得、キャッシュ
│   ├── domain/                # 日付、CSV、資産計算・抽出・出力
│   ├── core/                  # 初期化、設定
│   ├── features/              # グラフ表示機能
│   ├── ui/                    # パネル、モーダル
│   └── assets/                # Chart.js、アイコン
├── scripts/
│   └── build_extension.sh     # debug/releaseビルド
├── CHROMEWEBSTORE.md          # Chrome Web Store 掲載準備メモ
└── PRIVACY_POLICY.md
```

## プライバシー

この拡張機能は、資産データを外部サーバーへ送信しません。画面から取得したデータはブラウザ内で処理され、表示や保存のために使用されます。

詳細は [PRIVACY_POLICY.md](PRIVACY_POLICY.md) を参照してください。

## リリース手順

1. `manifest.json` のバージョンを更新します。UIは`chrome.runtime.getManifest()`から参照します。
2. `CHROMEWEBSTORE.md` の Version History と掲載情報を更新します。
3. `scripts/build_extension.sh release` を実行します。
4. `release/moneyforward-asset-graph.zip` をChrome Web Store Developer Dashboardへアップロードします。

## 注意事項

- 本拡張機能はマネーフォワード ME の非公式ツールです。
- 株式会社マネーフォワードとは関係ありません。
- マネーフォワード ME の画面構造が変更された場合、正常に動作しない可能性があります。
- 利用は自己責任で行ってください。

## ライセンス

MIT License
