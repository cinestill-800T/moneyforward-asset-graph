# Chrome Web Store Listing - MoneyForward Asset Graph

> Last Updated: 2026-12-12

## Store Listing

**Extension Name**
資産推移グラフ for マネーフォワード ME

**Short Description**
マネーフォワード MEの資産推移をグラフで表示する非公式の拡張機能です。毎月の指定日の資産額、内訳、前回からの増減を確認できます。CSV保存にも対応しています。

**Detailed Description**
マネーフォワード MEのWeb版「資産推移」にグラフを追加する、非公式のChrome拡張機能です。資産額を毎月同じ日で並べたり、内訳や前回からの増減を確認したりできます。

たとえばグラフの下で抽出日を「毎月15日」にすると、各月の15日の資産額を比較できます。1〜31日のほか、「月末」「全日」も選べます。指定日やその日のデータがない月は、別の日で補いません。

画面上部で「合計」「内訳」「増減」を切り替えられます。グラフの点にマウスを合わせるか、グラフにフォーカスを移して左右の矢印キーを押すと、日付と金額を1円単位で確認できます。増減には入出金も含まれるため、運用益や利回りとは異なります。

前年の資産総額を重ねて見るには、「合計」で「1年」「指定年」「日次」のいずれかを選び、「前年と比較」をオンにしてください。前年の同じ日に記録がない場合、その日の比較点は表示しません。「月末」では前年同月の最後の記録と比べます。

その他の機能
・今年（1月1日から今日まで）・1年・3年・5年・10年・全期間（最大20年）の表示
・年や開始日・終了日を指定した絞り込み、ドラッグによる拡大
・選んだ月の日次表示、月次・年次サマリー
・10日・20日・1ヶ月（30日）・3ヶ月（90日）の移動平均
・表示中のデータのCSV保存・CSVコピー
・グラフと一緒に資産総額、期間中の増減額・増減率、対象期間を画像としてコピー。「1年」などの期間名を大きく表示し、その下に開始日と終了日を表示します。
・画面右上でのライト／ダークの切り替え、設定画面での配色の変更

使い方
インストール後、マネーフォワード MEにログインして、次のページを開いてください。
https://moneyforward.com/bs/history

ページに追加された「グラフを表示」を押すと開きます。期間や抽出日を選び、必要に応じて「エクスポート」からCSVを保存してください。

データと利用条件
資産データの取得には、マネーフォワード MEのアカウントと、資産推移のCSVを取得できる環境が必要です。表示できる期間は、アカウントから取得できるデータの範囲に限られます。

取得したデータの計算・表示・キャッシュ保存はブラウザ内で行います。拡張機能から開発者や第三者へ資産データを送信することはありません。広告やアクセス解析も入れていません。

本拡張機能は株式会社マネーフォワードの公式製品ではなく、同社とは関係ありません。サービス側の仕様変更により動作しなくなる場合があります。旧名称は「MoneyForward Asset Graph」です。掲載画像には架空のデータを使用しています。

**Category**
Tools（現在のストア設定）

**Single Purpose**
マネーフォワード ME の資産推移画面から取得した資産データをローカルでグラフ化し、CSVとして保存できるようにします。

**Primary Language**
Japanese

## Graphics & Assets

生成物は `release/store-assets/` に保存します。`node design-assets/generate.js` で現行のデバッグビルドから再生成し、`node design-assets/check-sizes.js` で寸法とアルファ有無を検証します。

| Asset | Dimensions | Filename |
| --- | --- | --- |
| Store Icon | 128×128 RGBA PNG | store-icon-128.png |
| 指定日での月次推移 | 1280×800 RGB PNG | screenshot-01-monthly.png |
| 資産の内訳 | 1280×800 RGB PNG | screenshot-02-breakdown.png |
| 前回からの増減 | 1280×800 RGB PNG | screenshot-03-change.png |
| 日次と20日移動平均 | 1280×800 RGB PNG | screenshot-04-daily.png |
| 前年との比較と画像コピー | 1280×800 RGB PNG | screenshot-05-light-export.png |
| Small Promo Tile | 440×280 RGB PNG | promo-small-440x280.png |
| Marquee Promo Tile | 1400×560 RGB PNG | promo-marquee-1400x560.png |

スクリーンショットは実装をローカルで動かして撮影します。日付を固定した架空の資産データを使い、画像内にもサンプルであることを明記します。実サービスへの接続、個人の資産データの読み取り、実ブラウザのプロファイルの利用はしません。ロゴは採用済みのA案です。ストアとパッケージの128pxアイコンには16pxの透明余白を設けています。

画像仕様は [Chrome Web Store の公式ガイド](https://developer.chrome.com/docs/webstore/images) とダッシュボードの表示を確認しています。

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| storage | permissions | Stores fetched asset-history CSV data and UI preferences locally in the user's browser so graphs can reload faster and theme choices persist. Data is not sent to external servers. |
| https://moneyforward.com/bs/history* | content_scripts.matches | Runs the content script only on the MoneyForward ME asset history page, where the extension adds graph controls and reads the page's CSV endpoints for the signed-in user. |
| https://moneyforward.com/* | web_accessible_resources.matches | Allows the MoneyForward asset history page to load the extension's bundled modules and Chart.js asset required by the injected graph UI. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?**
No external collection. The extension reads asset-history data from MoneyForward pages for the current signed-in user, processes it locally, and may cache it locally in Chrome storage.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|------------|-------------------------|---------|----------------------------|
| Personally identifiable info | No | No | Not used | No |
| Health info | No | No | Not used | No |
| Financial info | Local processing only | No | Display asset trend graphs and export user-requested CSV/image output | No |
| Authentication info | No | No | Not used | No |
| Personal communications | No | No | Not used | No |
| Location | No | No | Not used | No |
| Web history | No | No | Not used | No |
| User activity | No | No | Not used | No |
| Website content | Local processing only on MoneyForward asset history pages | No | Read asset-history table/CSV data to render graphs | No |

### Data Use Certification

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**
https://github.com/cinestill-800T/moneyforward-asset-graph/blob/main/PRIVACY_POLICY.md

2026-10-10に公開状態を確認し、ダッシュボードの旧リポジトリ名（`moneyforward_asset_graph`）のURLを修正しました。ホスト権限の説明も、ログイン中の同サービスから月次CSVを取得してブラウザ内で処理する現在の実装に合わせました。

## Distribution

**Visibility**: Public
**Regions**: All regions
**Pricing**: Free

## Developer Info

**Publisher Name**
dev.cinestill800t（ダッシュボードで確認）

**Contact Email**
TBD

**Support URL**
https://github.com/cinestill-800T/moneyforward-asset-graph/issues

**Homepage URL**
https://github.com/cinestill-800T/moneyforward-asset-graph

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 2.11.0 | 2026-12-12 | グラフ画面の刷新、前年との比較、キーボードでの日付と金額の確認。権限の変更なし。 | 審査待ち（承認後に自動公開） |
| 2.10.1 | 2026-12-10 | コピー画像の期間名を資産総額と同じ大きさで表示。開始日と終了日をその下に配置。 | 2026-12-12に一般公開を確認 |
| 2.10.0 | 2026-12-10 | 画像コピーに資産総額、期間中の増減、対象期間を追加。「今年」で年初からの推移と増減を表示。 | 審査を取り消し、2.10.1に差し替え |
| 2.9.2 | 2026-10-15 | 説明を操作中心の文章に変更。掲載画像7点を実画面中心に作り直し。機能・権限の変更なし。 | Published（2026-12-10に管理画面で確認） |
| 2.9.1 | 2026-10-14 | 日本語の掲載名、用途を伝える説明・画像、専用ホームページとサポート先を更新。機能・権限は2.9.0と同じ。 | Published（2026-10-15公開ページで確認） |
| 2.9.0 | 2026-10-10 | 指定日の抽出とポイント金額表示を維持。UI・アイコン刷新、日次ベースの移動平均、未来予測削除。掲載文と画像を全面更新。 | Published（2026-10-14確認） |
| 2.8.2 | 確認日 2026-10-10 | Developer Dashboard で現在の公開版として確認。 | Published |
| 2.8.1 | 2026-06-12 | Rebuilt the Chrome Web Store package with a version greater than the published 2.8.0 release. Includes vertical grid toggle and horizontal drag zoom for graph ranges. | Draft |
| 2.8.0 | 2026-06-12 | Added vertical grid toggle and horizontal drag zoom for graph ranges. | Published |

## Review Notes

### 2.11.0 グラフ画面と掲載画像の更新

2026-12-12にChromeでローカル版2.11.0が有効であることを確認し、[実装と検証コード](https://github.com/cinestill-800T/moneyforward-asset-graph/commit/3add69d2e27a3004b8df1b0c08c6dd31be1beb94)をGitHubの `main` に反映しました。

同日、2.10.1を公開してから2.11.0をアップロードしました。説明文1,135文字、スクリーンショット5枚、大小の告知画像2枚を保存しました。ショップアイコンは変更していません。

審査合格後の自動公開を選んで提出し、管理画面で2.11.0の「審査待ち」と公開中の2.10.1を確認しました。14時58分（日本時間）時点の[公開ページ](https://chromewebstore.google.com/detail/idkhohlhofpiileljlfmhcbnbeojjibi?hl=ja)も2.10.1です。

単体テスト35件と架空データを使ったChromeの画面テストが通りました。掲載画像8点の形式、寸法、透過の有無を確認しました。拡張機能の権限と対象ページは従来どおりです。

配布用ZIPは118,739バイトです。29ファイルすべてがソースと一致しました。SHA-256は `415e6dc41159482f5f9e85108a55696532b60a73f67121fa7dc07c6eed6e3312` です。

### 2.10.1 コピー画像の期間名を拡大

2026-12-10に2.10.0の審査を取り消し、2.10.1のZIPをアップロードしました。掲載文に期間名と日付の表示を追記し、自動公開をオフにして審査に提出しました。管理画面で2.10.1の「審査待ち」と、公開版が2.9.2であることを確認しました。

2026-12-12に「公開の準備完了」を確認し、ユーザーの指示に従って2.10.1を手動で公開しました。管理画面とストアの公開ページの両方で2.10.1を確認しました。

提出したZIPは111,094バイト、29ファイルです。SHA-256は `f4c7e878ad7f5b3f301daea1acd467fe6feecc6c50135585a428152308ce2cbc` です。

### 2.10.0 画像コピーと「今年」の表示

2026-12-10に公開版2.9.2を確認し、2.10.0のパッケージと更新した説明文を審査に提出しました。管理画面で「このドラフトは審査待ちです。」と表示されたことを確認しました。自動公開はオフです。承認後30日以内に手動で公開します。

提出したZIPは111,037バイト、29ファイルです。SHA-256は `7df66eee6dcbf8e1d32eb5dd10dd6309b5929b9ef23456b9a06430dc6fcb9fc0` です。

### 2.9.2 説明文・画像の見直し

2026-10-16にユーザーから承認後の公開まで進める許可を受けました。同日の即時確認はChromeの別操作と重なり、最新の審査状態を確定できていません。1時間ごとに確認する定期処理（ID: `2-9-2`）を設定し、承認後に公開、公開反映を確認して停止するよう指定しました。 同日、その後のユーザー指示により予約を削除し、削除完了を確認しました。公開作業はユーザーが行います。

2026-10-15の「画像も文章も全体的にAIっぽい」「広告っぽい言い回しを減らして、実際の画面と機能が自然に伝わる感じに」という指示を反映しました。大きなキャッチコピー、強い影、装飾用のグラフを外しています。スクリーンショットは画面をほぼ全面に載せ、選択中の条件やメニューを下端で説明します。大小の告知画像にも実画面を使います。

短い概要の変更に伴い、パッケージを2.9.2へ更新しました。名称、機能、権限、採用済みロゴは維持しています。

管理画面で説明文900文字、新概要、スクリーンショット5枚、大小の告知画像2枚の保存と、ドラフトのバージョン2.9.2を確認しました。同日に審査へ提出し、「このドラフトは審査待ちです。」を確認済みです。自動公開は選択していません。承認後は30日以内に手動で公開する必要があります。公開中の版は2.9.1です。ローカル変更のコミット・pushはしていません。

検証：データ・状態のテスト24件、架空データのブラウザ検証、画像8点の寸法・透過条件と見た目を確認しました。撮影時に画面がスクロールで欠けないことも生成処理で検証します。日本語の静的検査では文長の均質さの指摘が1件ありましたが、操作説明と機能一覧の読みやすさを優先して残しました。煽る表現、抽象的な見出し、同じ型の宣伝文がないことを通読で確認しています。

ZIP内の28ファイルとソースの一致を確認しました。サイズは109,447 bytes、SHA-256は `6709670cc8cee1646c56cd08d6ccfe0526fc3e9a512c2c4f4dd5bd15693c7e40` です。実サービス上での動作とChromeへの拡張機能の読み込みは今回検証していません。

### 2.9.1 掲載改善の記録

2026-10-14に管理画面を確認し、日本語名、短い概要、説明文、見出し付きスクリーンショット5枚と大小のプロモーション画像を準備しました。名称・概要の変更はmanifestを含むパッケージの更新が必要なため、2.9.1に更新しています。

掲載名は「資産推移グラフ for マネーフォワード ME」です。「資産推移」と対象サービスを名前で伝え、画像の最初の1枚では毎月同じ日で比較する用途を示します。詳細説明には導入手順と対象ページのURLを追加しました。ホームページは個人プロフィールから専用リポジトリへ変更し、サポート先に同リポジトリのIssuesを設定しました。

2026-10-14にユーザーから旧画像7点の削除・差し替え・審査提出の承認を受け、削除の確定も含めて実行しました。管理画面で日本語名・概要・説明文・ホームページ・サポートURLと、新しいスクリーンショット5枚・大小のプロモーション画像の保存を確認しました。スクリーンショットは指定日での比較、内訳、増減、日次、CSV保存の順です。

2.9.1を審査へ提出し、ステータスページの「このドラフトは審査待ちです。」を確認しました。自動公開のチェックは外して提出しています。審査合格後に手動で公開する必要があり、提出時点の公開版は2.9.0でした。2026-10-15に公開ページで2.9.1の掲載を確認しました。READMEなどのローカル変更はコミット・pushしていません。

#### 検証

- データ・状態のテスト24件と、架空データによるブラウザ検証が通過しました。
- 画像8点の寸法・透過条件と表示を確認しました。採用済みのロゴは維持しています。
- リリースZIPは109,458 bytesです。全ファイルとローカルのソースの一致、ZIPの整合性を確認しました。
- SHA-256：`16699e61e668eb12b22774a759f432973dbdc12f5717e09dec64d2a7131b4cf4`。
- 実サービスでの取得と、実際の拡張機能の読み込みは今回検証していません。

### 2.9.0 Submission Record

- 2026-10-10に説明文、ショップアイコン、スクリーンショット5枚、大小のプロモーション画像を保存し、2.9.0を審査へ提出しました。ダッシュボードの「このドラフトは審査待ちです。」を確認済みです。
- 承認後は手動公開する設定です。ダッシュボードの案内では、承認から30日以内に公開する必要があります。
- パッケージ：`release/moneyforward-asset-graph.zip`（109,417 bytes、28 files）。SHA-256：`5d3da0a40b942d2f03c59c664678fcb110ece6fe62e2813dedc6b5853833c71e`。
- 検証：データ・状態のテスト24件、デバッグビルド、ブラウザ検証、画像8点の寸法・透過条件・表示、ZIPの整合性と収録ファイルを確認しました。
- ブラウザ検証と掲載画像には架空データを使いました。実サービス上での動作やChromeへの拡張機能の読み込みは未確認です。

### Reviewer Test Instructions

ダッシュボードの「テスト手順」に以下を登録しました。認証情報は登録していません。

本拡張機能には独自のログイン機能はありません。資産推移のCSVを取得できるマネーフォワード ME のアカウントが必要です。

1. 同サービスにログインし、https://moneyforward.com/bs/history を開きます。
2. 追加された「グラフを表示」をクリックします。
3. 期間を1年、抽出日を毎月15日にして、折れ線とポイント金額を確認します。
4. 合計・内訳・増減を切り替えます。日次表示では月を選び、移動平均を切り替えます。
5. 「エクスポート」からCSV保存・CSVコピー・画像コピーを確認します。
6. ダーク／ライト表示を切り替えます。

取得できる期間はアカウントのデータに依存します。掲載画像は架空データです。資産データの計算・保存はブラウザ内で行い、開発者や第三者のサーバーに送信しません。

### Known Issues / Limitations

- This is an unofficial extension and is not affiliated with Money Forward, Inc.
- The extension depends on the current MoneyForward ME asset history page structure and CSV endpoint behavior.
- Chrome Web Store upload requires a version greater than the version currently published in the Developer Dashboard.

### Rejection History

None recorded.
