# Changelog

All notable changes to **Tab Zen** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.0] - 2026-12-01

### Added

- **リンクで開いた新タブを Ctrl+Q の次の切替先にする** — ページ内リンクをバックグラウンドの新タブで開いても、そのタブは一度アクティブにするまで MRU に入らず、Ctrl+Q で直接移動できなかった。リンク由来の新タブを MRU の opener (開いた元のタブ) の直後に差し込み、Ctrl+Q を 1 回押せば移れるようにした。オプション画面 > 一般 の「リンクで開いた新タブをすぐ切り替えられるようにする」で切り替えられる (デフォルト ON)。Cmd+T などリンク以外で開いたタブは対象外。

### Changed

- **サムネイルを tabId ごとのキーに分割** — サムネイルは全件を単一キー `thumbnails` に詰めていたため、1 枚撮る・読むたびに全件 (環境によっては数 MB) の読み書きが発生していた。タブごとの独立したキー (`thumb:<tabId>`) に分け、件数上限・TTL・容量表示は軽量な index で管理する。旧形式のサムネイルは引き継がずに破棄するため、更新直後は各タブを一度アクティブにするまでサムネイルが表示されない。検索パレットはサムネイルを使わないので受け渡しをやめた。
- **サムネイルを縮小して保存** — `captureVisibleTab` は device pixel で返るため、Retina では表示枠 (最大 180px 幅) の約 25 倍の画像を storage 書き込み・SW→CS の IPC・ページ側の JPEG デコードに通しており、Ctrl+Q 初回の表示が重かった。撮影後に幅 384px (DPR 2 相当) まで縮小してから保存する。縮小に失敗した場合はフル解像度で保存せず、そのタブのサムネイルを撮らない。

### Internal

- **リリースの自動化** — `package.json` の version を上げた PR を main にマージすると、`vX.Y.Z` タグ + GitHub Release の作成から Chrome Web Store API (v2) での審査提出 (通過後に自動公開) までを `release.yml` が行うようにした。従来はマージ後に手でタグを push し、zip をデベロッパーダッシュボードから手動アップロードしていた。Web Store の認証情報は依存パッケージのコードを実行するビルド job とは別ランナーの job (environment `chrome-web-store`) だけに渡す。あわせて CI で現在の version の CHANGELOG セクション / リンク参照を検証し、書き漏れたままマージされて自動リリースが走るのを防ぐ。手順は `RELEASING.md`。

## [1.1.0] - 2026-06-14

### Added

- **MRU タブスイッチャーの横レイアウト** — Ctrl+Q のオーバーレイを、サムネイル上・タイトル下のカードで横並び表示する「横レイアウト」を追加した (macOS Cmd+Tab 風)。折り返しの ON/OFF と 1 行あたりの列数 (2〜8) を選べ、オプション画面 > 一般 にライブプレビューを用意。従来の縦リストとはトグルで切り替えられる (デフォルトは縦)。

### Fixed

- **アドレスバーにフォーカスがある状態で MRU オーバーレイが出ない / 消えない問題** — アドレスバー (omnibox) にフォーカスがあると Web ページ側は system キーボードフォーカスを持たず (`document.hasFocus() === false`)、修飾キーの keydown / keyup が Content Script に届かない。このためオーバーレイが表示されない、または表示されても Ctrl を離して閉じられず (commit されないのでタブ移動も起きない) ことがあった。`chrome.commands` 起点のメッセージでは修飾キー押下を前提にオーバーレイを表示し (`assumeModifierDown`)、さらにページがフォーカスを持てない間 (`document.hasFocus() === false`) は一定時間 (約 1 秒) 操作が無ければ現在の選択で自動確定して閉じる time-based フォールバックを追加した (SW 側 `tickDirectCycle` と同じ発想)。ページにフォーカスがある通常時は従来どおり keyup で即確定し、タイマーは張らない。

## [1.0.3] - 2026-05-11

### Changed

- **除外ドメインをドメインルールに統合** — 「除外ドメイン (allowlist)」は「ドメインルール」の `クローズしない` モードと機能が同一だったため、設定 UI / スキーマから廃止し、ドメインルールに一本化した。既存の `settings.allowlist` は読み込み時に `domainRules` 先頭の `neverClose` ルールへ自動マイグレーションされるため、ユーザー操作は不要 (バックアップ JSON のインポート時も同じ経路を通る)。
- **Popup stats labels** — `タブ数` / `クローズ候補` / `サスペンド済` の意味が一目で伝わらないため、各セルにホバー (またはキーボードフォーカス) で説明を表示するツールチップを追加した。
- **Options > Shortcuts** — デフォルトキー未設定のショートカット (`現在のウィンドウの全タブをクローズ` と `MRU タブ切替 (前へ)`) について、コマンド説明文に括弧書きで埋めていた理由を、キー側の `未設定` バッジに付くツールチップへ移動した。本文がすっきりし、未設定の理由 (危険性 / Chrome のキー数上限) もホバーで確認できる。

### Fixed

- **MRU タブ切替オーバーレイがページによって縮む / 位置ずれする問題** — ページ側 (`<html>` 等) に `transform` / `filter` / `contain` 等が当たっていると、`position: fixed` の containing block が viewport から外れてしまい、オーバーレイが小さく表示される / 位置がずれることがあった (Notion / Linear / 一部 Next.js サイト等)。Content Script のホスト要素を `popover="manual"` + `showPopover()` で **Top Layer** に載せ、ページ側の CSS から完全に独立させて常に viewport 全体にフィットするようにした。`showPopover` 非対応の古い Chrome (<114) は従来通りの動作にフォールバック。
- **MRU 履歴が 1〜2 件しかない時に切替オーバーレイが極端に小さくなる問題** — カードに `min-h-[280px]` を追加し、件数が少なくても一定の高さを保つようにした。併せて狭い viewport で 720px がはみ出さないよう `max-w-[92vw]` も追加 (検索パレットと同じガード)。
- **YouTube などページが `<html>` の `font-size` を変更しているサイトでオーバーレイが縮む問題** — Shadow DOM 内でも CSS の `rem` は document root (`<html>`) の `font-size` を参照する仕様のため、YouTube (`<html> { font-size: 10px }`) では Tailwind v4 の `--spacing` / `--text-*` / `--radius-*` が rem 由来で 62.5% に縮んでいた。`:host` セレクタ (Shadow DOM 限定) でこれらを px に固定し、ページ font-size に依存しないようにした。popup / options 側は `:host` にマッチする要素が無いため影響なし。
- **MRU オーバーレイ表示直後のホバー誤選択** — Ctrl+Q でオーバーレイを開いた瞬間、画面中央のカーソル直下にあるタブが `mouseenter` で即座に選択され、キーボードで決めた選択 (selected = 1) が上書きされる問題があった (Chrome は静止カーソル下に DOM が出現したときも `mouseover/mouseenter` を発火する)。VS Code コマンドパレットと同じパターンで、ユーザーが意図して 5px 以上マウスを動かしたあとでのみホバー選択が有効になるようにした。
- **統計グラフが縦に引き伸ばされる問題** — オプション画面の「統計」タブで、棒グラフ SVG が横幅に応じて縦方向にも伸び、ウィンドウを広げると全体が見えなくなっていた。`<svg>` の表示高さを CSS で固定し、`preserveAspectRatio="none"` でも縦横比に引きずられないようにした。合わせて高さを 160px → 140px に下げ、全体をややコンパクトに。

### Internal

- **Supply-chain hardening** — `.npmrc` の `minimum-release-age` を 3 日 → 7 日に延長し、`ignore-scripts=true` (依存パッケージの postinstall を全面 block) と `trust-policy=no-downgrade` (downgrade attack 阻止) を追加。Dependabot 側も `cooldown.default-days=7` を追加し、公開直後の version への自動 PR を抑止。`pnpm.onlyBuiltDependencies` 経由で esbuild は引き続きビルドされるため、build への影響はない。

## [1.0.2] - 2026-04-25

### Fixed

- **Options > About tab** — License field showed the placeholder "未定（リリース前に決定予定）" left over from pre-release. Now correctly displays "MIT License" with a link to the LICENSE file.

### Added

- **Options > About tab** — Repository link and privacy-policy link added so users can quickly find the source and privacy details from inside the extension.

### Internal

- **CodeQL `js/incomplete-url-substring-sanitization` fix** — `thumbnail-capture.ts` now parses URLs with `new URL()` and matches by `hostname`, instead of `startsWith()` which could be bypassed by host-suffix tricks like `https://chromewebstore.google.com.evil.com`. No user-facing impact (the URL source was already trusted), but the check is now correct.
- **Workflow permissions hardening** — `release.yml` and `codeql.yml` use top-level `read-all` and per-job write elevation, satisfying OpenSSF Scorecard's `Token-Permissions` check.
- **`SECURITY.md`** added to declare the private vulnerability-reporting channel and SLA.

## [1.0.1] - 2026-04-25

First public release. The previous 1.0.0 submission was withdrawn before review completed; this release supersedes it with hardening improvements.

### Added

- **Manifest i18n** — `_locales/{en,ja}/messages.json` for the extension name, description, and command descriptions. The Web Store and `chrome://extensions/` now show localized text per the user's Chrome locale.
- **Explicit Content Security Policy** — `script-src 'self'; object-src 'self'` declared in the manifest. Equivalent to MV3 default but explicit, communicating the security stance to users and reviewers.

### Fixed

- **Tab switcher overlay broke after extension reload** — Existing tabs would only switch tabs without showing the centered overlay until the page was reloaded. The double-injection guard left a stale window flag that prevented the bridge listener from re-registering. Now tears down + re-initializes on every injection.

### Security

- **Build supply-chain hardening** — pnpm `minimum-release-age=4320` (3 days) blocks installation of recently-published packages that may be malicious. All GitHub Actions are pinned to commit SHAs (with version comment for Dependabot tracking) to defend against tag tampering. Workflow `permissions:` are minimized to `contents: read` for CI.
- **Static analysis on every PR** — CodeQL workflow added for JavaScript/TypeScript (queries: `security-and-quality`).
- **Resolved GHSA-mw96-cpmx-2vgc** (rollup < 2.80.0 path traversal, HIGH) — `@crxjs/vite-plugin` was bringing in vulnerable rollup 2.79.2 as a transitive dependency. `pnpm.overrides` forces it to rollup 4 (matching what Vite 6 already uses). Build-only impact; no runtime change for users.

## [1.0.0] - 2026-04-25

Initial public release submitted to the Chrome Web Store.

### Added

- **Auto-close inactive tabs** — Tabs are closed automatically once they exceed the configured idle threshold. Threshold is configurable in minutes / hours / days (up to 30 days).
- **Two-stage suspend → close** — Tabs are first discarded with `chrome.tabs.discard()` to free memory while keeping the UI; after a longer threshold they are fully closed.
- **Arc-style MRU tab switcher (Ctrl+Q)** — Centered overlay with thumbnails. Hold Ctrl and tap Q to step through, release Ctrl to confirm. `Ctrl+Shift+Q` reverses direction.
- **Restore history** — Auto-closed tabs can be reopened with one click. Persists across browser restarts (default 100 entries, configurable).
- **Smart exclusions** — Pinned tabs, audible tabs, the active tab, tabs with unsaved form input, and any domain on the user's allowlist are automatically excluded.
- **Duplicate detection** — Normalizes URLs (UTM stripping, trailing slash, fragments) to find duplicate tabs and closes all but the most recent.
- **Keyboard shortcuts**:
  - `Ctrl+Q` / `Ctrl+Shift+Q` — MRU switcher (next / prev)
  - `Alt+Shift+X` — Close all tabs that exceed the close threshold right now
  - `Alt+Shift+D` — Detect and close duplicate tabs (with confirmation)
- **Confirmations on destructive actions** — Bulk close and duplicate close show a count and a confirmation dialog.
- **Options page** — General settings, allowlist with wildcard support (`*.notion.so`), shortcut overview, restore-history search, thumbnail cache management.
- **Popup** — Tab stats, quick actions (close inactive / close duplicates / suspend all), recent restore-history (5 entries).
- **Privacy** — All data is stored locally in `chrome.storage`. No network requests are made and no personal data is collected.

[Unreleased]: https://github.com/minisera/tabzen/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/minisera/tabzen/releases/tag/v1.2.0
[1.1.0]: https://github.com/minisera/tabzen/releases/tag/v1.1.0
[1.0.3]: https://github.com/minisera/tabzen/releases/tag/v1.0.3
[1.0.2]: https://github.com/minisera/tabzen/releases/tag/v1.0.2
[1.0.1]: https://github.com/minisera/tabzen/releases/tag/v1.0.1
[1.0.0]: https://github.com/minisera/tabzen/releases/tag/v1.0.0
