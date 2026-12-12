# 資産推移グラフ for マネーフォワード ME

[![Version](https://img.shields.io/badge/version-2.11.0-2563eb)](manifest.json)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-16a34a)](manifest.json)
[![Chrome](https://img.shields.io/badge/Browser-Google%20Chrome-4285f4)](https://www.google.com/chrome/)
[![Privacy](https://img.shields.io/badge/privacy-local%20only-0f766e)](PRIVACY_POLICY.md)
[![License](https://img.shields.io/badge/license-MIT-111827)](#ライセンス)

マネーフォワード ME の資産推移画面に、見やすいグラフ表示とCSV保存機能を追加するChrome拡張機能です。

資産総額の推移、資産カテゴリ別の内訳、前回からの増減をブラウザ上で確認できます。データ処理はローカルのブラウザ内で完結し、外部サーバーへ資産情報を送信しません。

## 現在のバージョン

- Extension version: `2.11.0`
- Manifest: `Manifest V3`
- 対象ページ: `https://moneyforward.com/bs/history*`
- 利用権限: `storage`
- データ処理: ブラウザ内で完結し、外部サーバーへ送信しません

## 主な機能

- 資産総額の推移を折れ線グラフで表示
- 「1年」「指定年」「日次」で前年の資産総額と比較
- 預金、株式、投資信託などの内訳を積み上げグラフで表示
- 前回との差分を増減グラフで表示
- 縦グリッドの表示切り替え
- 期間指定、年指定、日付抽出、月末抽出に対応
- グラフのポイント付近に金額を表示し、ホバーで日付と正確な円金額を確認
- 日次データと月次データの切り替え
- 移動平均、サマリー表示
- グラフデータのCSV保存、CSVコピー、画像コピー
- 複数テーマによる表示切り替え
- 取得データの一時キャッシュによる再表示の高速化

## 対応環境

- Google Chrome
- Manifest V3対応のChromium系ブラウザ
- マネーフォワード ME の資産推移ページ

## インストール

[Chrome Web Storeでインストール](https://chromewebstore.google.com/detail/idkhohlhofpiileljlfmhcbnbeojjibi)

旧名称は「MoneyForward Asset Graph」です。不具合やご要望は[サポートページ](https://github.com/cinestill-800T/moneyforward-asset-graph/issues)へお寄せください。資産額・口座情報などの個人情報は記載しないでください。

### Chrome Web Store 掲載準備

Chrome Web Store の掲載情報・審査状況は [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md) にまとめています。開発中の版は、次の手順で読み込めます。

ストア画像と掲載文はデバッグビルド後に `node design-assets/generate.js` で生成し、`node design-assets/check-sizes.js` で確認します。出力先は `release/store-assets/` です。掲載文は `CHROMEWEBSTORE.md` の「Detailed Description」から `description-ja.txt` に書き出します。現在のUIを架空データで撮影し、実サービスや個人のブラウザプロファイルには接続しません。生成時にパッケージ用の128pxアイコンも更新するため、その後にリリースビルドを作成してください。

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
3. 上部で「合計」「内訳」「増減」と表示期間を選びます。グラフの下で抽出日や移動平均を変えると、その場でグラフに反映されます。右上の太陽・月のボタンでライトとダークを切り替えられます。
4. 右上の「データを更新」でデータを取得し直します。日付や合計額が不正な行があるときや、別の月の記録しか取得できなかったときは、該当する月をグラフの下に表示します。その月の正しく読み取れた行だけをグラフに表示し、キャッシュは上書きしません。
5. 「エクスポート」からCSVを保存・コピーできます。「画像コピー」では、グラフの上に資産総額、期間中の増減額と増減率、対象期間が入ります。「1年」などの期間名は資産総額と同じ大きさで表示し、その下に開始日と終了日を添えます。期間や抽出日の選択欄は画像に含まれません。

グラフ上をドラッグすると一時的に拡大表示できます。ズーム解除で元の期間表示に戻り、CSVやサマリーには影響しません。

表示期間は「今年・1年・3年・5年・10年・全期間」から選べます。初期値は10年で、全期間は最大20年です。指定年や任意の期間は「詳細設定」から選べます。

「合計」で「1年」「指定年」「日次」のいずれかを選び、「前年と比較」をオンにすると、前年の資産総額が破線で重なります。前年の同じ日に記録がない場合、その日の比較点は表示しません。月次の「月末」では前年同月の最後の記録と比べます。画面上部の集計、サマリー、CSVに含めるのは選択した期間のデータだけです。

「今年」を選ぶと、1月1日から今日までの資産推移を確認できます。グラフには抽出日で選んだ点に加え、1月1日と最新の記録を表示します。「期間中の増減」に表示する増減額と増減率は、1月1日の資産額が基準です。今日の記録がまだなければ、最新の記録日とその日までの増減を表示します。1月1日の記録がなければ、増減欄は「—」になります。

「抽出日」は常時表示され、初期値は当日の日です。「毎月15日」なら各月の15日の資産額を比較できます。1〜31日、全日、月末から選択でき、存在しない日は補完しません。日次表示では対象月の全日を表示し、月次に戻すと選択した抽出日を引き継ぎます。

「今年」以外の期間で実際の比較日が開始日や終了日と異なるときは、「期間中の増減」の下に比較日を表示します。該当する記録が1件だけの場合は記録日を表示し、増減は「—」になります。比較日と記録日はコピー画像でも確認できます。

各ポイント付近には万・億単位の金額を表示します。点が多い場合はラベルを間引き、ズーム時には表示範囲に応じて描き直します。点にマウスを合わせると、日付と金額を1円単位で確認できます。Tabキーでグラフを選べば、左右の矢印キーで前後の点に移れます。Homeキーで先頭、Endキーで最後の点に移ります。

移動平均は「なし・10日・20日・1ヶ月・3ヶ月」から選択でき、初期状態では無効です。1ヶ月は30日、3ヶ月は90日として、表示日を含む直近の日次資産総額を平均します。月末・特定日の抽出前のデータを使うため、表示点の間隔を変えても計算期間は変わりません。欠損日は除外し、期間に満たない場合は取得済みデータで計算します。日次表示では必要な前月以前のデータも取得し、取得に失敗した月を含む区間の移動平均は非表示にして通知します。

## 開発計画と検証

開発時の指示は [AGENTS.md](AGENTS.md)、引き継ぐ重要仕様は [重要仕様の記録](docs/important-requirements.md) を参照してください。新しい重要指示は記録と検証へ反映します。

- [採用済みの最適化・リファクタリング計画](docs/refactoring-plan.md)
- [実装したデザインとスクリーンショットの生成方法](docs/design-refresh.md)

日付・CSV・移動平均・期間・取得・キャッシュ・設定移行のテストは、Node.js 24で実行できます。

```bash
TZ=Asia/Tokyo node --test --test-isolation=none tests/*.test.mjs
```

LinuxのChromiumまたはmacOSのGoogle Chromeと `design-assets` の依存関係がある環境では、ビルド済みコードのブラウザ検証も実行できます。別のブラウザ実行ファイルを使う場合は `MF_CHROME_PATH` を指定してください。

```bash
scripts/build_extension.sh debug
node tests/browser-smoke.cjs
```

この検証は架空のCSVと保存領域を使い、期間の維持、抽出日の選択・保持、各点の金額表示とマウス・キーボードでの操作、移動平均の4期間、月をまたぐ計算、積み上げ・増減、連続操作、取得中止、部分失敗、CSV、ズーム、テーマ、小さい画面での表示を確認します。`debug/design-desktop.png`、`debug/design-light.png`、`debug/design-mobile.png`に実画面を保存します。実際の拡張機能インストール、ログイン、MoneyForwardからの取得は別途確認が必要です。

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

1. 公開中と審査中のバージョンを確認し、`manifest.json` のバージョンとこのページの表記を更新します。`CHROMEWEBSTORE.md` の掲載内容と変更履歴も更新します。
2. [開発計画と検証](#開発計画と検証)のテストを実行します。デバッグビルドから掲載画像と説明文を生成し、画像の寸法と実際の表示を確認します。
3. `scripts/build_extension.sh release` で配布用ZIPを作成します。内容をソースと照合し、バージョン、対象ページ、権限を確認します。
4. `chrome://extensions/` で開発用ビルドを再読み込みし、バージョンを確認します。対象の変更だけをコミットしてGitHubにpushし、リモートのコミットを照合します。
5. Chrome Web Storeの管理画面で既存の項目に `release/moneyforward-asset-graph.zip` をアップロードします。掲載文と該当する画像を更新し、承認後の自動公開を選んで審査に提出します。
6. 管理画面で審査状況を、[公開ページ](https://chromewebstore.google.com/detail/idkhohlhofpiileljlfmhcbnbeojjibi)で配布中のバージョンを確認します。各段階の確認日と結果を `CHROMEWEBSTORE.md` に記録します。

## 注意事項

- 本拡張機能はマネーフォワード ME の非公式ツールです。
- 株式会社マネーフォワードとは関係ありません。
- マネーフォワード ME の画面構造が変更された場合、正常に動作しない可能性があります。
- 利用は自己責任で行ってください。

## ライセンス

MIT License
