# 網站 SEO 維護指南

呢份文件講點樣維護 `tzero-jp.com` 嘅 SEO。
每樣嘢都由 script 生成，唔好手改生成出嚟嘅嘢 —— 手改嘅話下次跑 script 就會蓋返。

---

## 一眼睇晒

| 做咗啲乜 | 喺邊 |
|---|---|
| 每件貨一個實體頁（4 個） | `product-extra-lub.html` / `product-extended.html` / `product-studded.html` / `product-ultra-thin.html` |
| 三種語言各自一條 URL（10 頁 × 3 = 30 頁） | `scripts/gen-lang-pages.mjs` → `en/` `ja/` |
| 全文翻譯嘅細則頁（三種語言） | `assets/data/terms.json` |
| Search Console / Bing 驗證（一條命令） | `scripts/set-verification.mjs` |
| IndexNow —— 自動話俾 Bing 同 Yandex 知啲頁改咗 | `scripts/indexnow.mjs` |
| 全站共用一張 OG 圖（1200×630 PNG） | `assets/images/og-image.png` |
| 每個產品頁有 Product + Breadcrumb 結構化資料 | `scripts/gen-product-pages.mjs` |
| 常見問題寫死喺 HTML 入面（crawler 唔使跑 JS 都讀到） | `scripts/gen-faq-html.mjs` |
| 結構化資料寫死喺 HTML 入面（唔係靠 JS 補上） | `scripts/gen-jsonld.mjs` |
| FAQ 同 Products / LocalBusiness 結構化資料 | `assets/js/data.js`（`faqPage()`、`seo.jsonld.home`） |
| 最新動態嘅 ItemList | `scripts/sync-news-jsonld.mjs` |
| 每頁新聞嘅貼文寫死入 HTML（爬蟲唔使跑 JS） | `scripts/gen-lang-pages.mjs` |
| sitemap + 自動 lastmod | `scripts/update-sitemap.mjs` |
| 圖片壓縮（38 MB → 9 MB） | `scripts/compress-images.py` |
| 防漂移測試 | `scripts/lib/seo.test.mjs`、`scripts/lib/lang.test.mjs`、`scripts/lib/guide.test.mjs`、`scripts/lib/submit.test.mjs` |

---

## 一、隨時可以跑嘅命令

```bash
npm run gen:products   # 4 個產品頁
npm run gen:faq        # index.html 入面嘅常見問題
npm run gen:jsonld     # 各頁嘅結構化資料
npm run gen:lang       # 英文版同日文版嘅每一頁（en/ 同 ja/）
npm run gen:guides     # 5 篇選購指南，三種語言（15 個頁）
npm run seo:sync       # 最新動態嘅 ItemList
npm run sitemap        # sitemap.xml + lastmod
npm run seo:idempotent # 跑多次生成器，睇下會唔會變
npm run indexnow       # 話俾 Bing 同 Yandex 知啲頁改咗
npm run seo:check      # 上面全部 + 跑晒所有測試
```

`npm run seo:check` 係最值得跑嗰條 —— 一句就做晒所有生成，再跑 128 個測試，
最後仲會確認生成器跑兩次出嚟嘅嘢一模一樣。
改完任何 SEO 相關嘅嘢，跑一次佢。

**次序好緊要**：`gen:lang` 要喺 `gen:products` 同 `gen:jsonld` 之後，
因為語言頁係攞嗰啲生成好嘅最終 markup 去做翻譯。

> Deploy workflow 每次都會自動跑一次 `gen:products`、`gen:faq`、`gen:jsonld`、
> `gen:lang`、`gen:guides` 同 `sitemap`，所以就算邊次 commit 唔小心漏咗生成，
> 線上版本都唔會過期。

---

## 二、四個產品頁

以前全部貨都係 `product.html?id=xxx`。四條 URL 有同一個 canonical link，
crawler 分唔出係四件唔同嘅貨 —— 佢只會收一件，其餘三件當 duplicate 掉。

而家每件貨一個檔案：

```
product-ultra-thin.html    ← 超薄
product-studded.html       ← 顆粒
product-extended.html      ← 持久
product-extra-lub.html     ← 潤滑
```

每頁自己帶 title、description、canonical、`og:url`、hreflang，
同埋 Product 結構化資料（sku、價錢、貨架狀態、麵包屑）。
頁面上亦都有一行看得見嘅麵包屑（首頁 / 全部產品 / 產品名），
唔止係喺結構化資料入面。

`product.html` 本身仲喺度 —— 舊連結（`product.html?id=`）唔會死，
但佢而家係 `noindex,follow`，亦唔喺 sitemap 入面，避免同四個新頁重複。

**加新產品**：喺 `assets/js/data.js` 嘅 `products` 加一個 object，然後

```bash
node scripts/gen-product-pages.mjs
```

新頁會自動出現，sitemap 亦會自己更新。

---

## 三、常見問題（FAQ）

之前個 FAQ 係 JavaScript 先畫出嚟，一個唔跑 script 嘅 crawler 只會見到一個空盒；
而結構化資料入面嘅問題同頁面顯示嘅亦唔一樣。

而家：

- 問題寫死喺 `index.html` 入面（`scripts/gen-faq-html.mjs` 生成）
- 頁面載入之後用 JavaScript 換返做訪客嗰種語言
- 結構化資料嘅 `FAQPage` 由 `data.js` 嘅 `faqs` 直接生成

**三邊都係同一份 `faqs`**，所以佢哋冇可能「漂移」。
改問題 → 改 `assets/js/data.js` 嘅 `faqs` → 跑 `npm run gen:faq`。

---

## 四、點樣話俾搜尋引擎知

分成兩件事：**證明個站係你嘅**（驗證 token），同**話畀佢知啲頁改咗**（IndexNow）。

### 4.1 驗證 token

`index.html` 入面 `<meta name="robots">` 下面有兩行註釋咗嘅 meta tag：

```html
<!-- <meta name="google-site-verification" content="PASTE_TOKEN_HERE"> -->
<!-- <meta name="msvalidate.01" content="PASTE_TOKEN_HERE"> -->
```

**Google**：
[search.google.com/search-console](https://search.google.com/search-console) →
設定 → 網域驗證 → HTML 標記驗證 → 貼 token 入去。

**Bing**：
[bing.com/webmasters](https://www.bing.com/webmasters) →
設定 → 網站驗證 → Meta 標記 → 貼 token 入去。

攞到 token 之後，**唔使自己貼** —— 一條命令：

```bash
node scripts/set-verification.mjs --google <token>    # Google
node scripts/set-verification.mjs --bing <token>      # Bing
node scripts/set-verification.mjs --google-file <token>   # Google 嘅「檔案」驗證法
node scripts/set-verification.mjs --show              # 睇下而家設定咗啲乜
```

佢會：

- 將 token 記低喺 `assets/data/site.json`（一個地方，改嘅時候只改一次）
- 將 meta tag 寫入 `index.html`、`en/index.html`、`ja/index.html` 三份主頁
  （Google 同 Bing 都係睇主頁，所以三份一樣就夠，唔使每頁都加）

> **呢個 token 唔係密碼。** 佢就係擺喺公開頁面畀搜尋引擎讀嘅，
> 公開咗冇問題。**真正唔可以公開嘅係 Facebook token 同 app secret** ——
  嗰啲只可以放 GitHub Secrets。

**DNS 驗證亦得，而且唔使郁任何檔案** —— 去 DNS 加一條 TXT 記錄就得，
適合同時想驗證多個子網域嘅情況。DNS 喺 GoDaddy。

### 4.2 IndexNow —— 自動話畾 Bing 同 Yandex 知

以前嘅「ping sitemap」endpoint 全部死咗：

| endpoint | 而家 |
|---|---|
| `bing.com/ping?sitemap=…` | **410 Gone** |
| `google.com/ping?sitemap=…` | **404** |
| `api.indexnow.org/indexnow` | **200** ✅ |

IndexNow 係而家唯一唔使帳戶、唔使登入、唔使 API key 就可以話「呢啲頁改咗」嘅辦法。
Bing 同 Yandex 讀佢（Google 暫時唔讀）。

**點樣行：**

```bash
node scripts/indexnow.mjs            # 上次 commit 之後改咗嘅頁
node scripts/indexnow.mjs --all      # 全部 30 條
node scripts/indexnow.mjs --dry-run  # 只睇會傳乜
```

**點解咁就夠：**

- 一個 key 喺 `assets/data/indexnow.json`
- 個 key 嘅檔案 `<key>.txt` 放喺**站嘅 root**。搜尋引擎會自己去
  `https://www.tzero-jp.com/<key>.txt` 讀，讀到先會信你。
  **冇呢個檔，IndexNow 會回 403。**
- 個檔案**唔入 git** —— 係部署嘅時候由 `node scripts/indexnow.mjs --write`
  寫出嚟（`deploy-pages.yml` 會自動行）。咁樣佢就唔會同
  `assets/data/indexnow.json` 入面個 key 脫節。
- 傳送嘅內容係「邊啲頁改咗」：
  改咗 `assets/data/news.json` → 新聞頁同主頁（三種語言）；
  改咗 `assets/js/data.js` → 產品頁同產品列表（三種語言）；
  改咗 CSS、JS 或者圖片 → **全部** 30 條（因為每一頁都靠佢哋）

**自動行：** `deploy-pages.yml` 有一個 `notify` job，喺部署**之後**行
`node scripts/indexnow.mjs --changed` —— 即係話，每次 push 完，
Bing 同 Yandex 即刻知新嘅英文版同日文版頁面出現咗，唔使等佢哋自己撞返嚟。

> 所以 `en/` `ja/` 呢啲新 URL，**push 完就已經自動報咗知 Bing**。
> Google 就要靠 sitemap —— 而 `robots.txt` 度已經有 `Sitemap:` 一行，
> Google 自己會去讀。

---

## 五、Sitemap 同 lastmod

`sitemap.xml` 由 `scripts/update-sitemap.mjs` 生成，**30 條 URL**（10 頁 × 3 種語言）：

```
/  products.html  product-extra-lub.html  product-extended.html
product-studded.html  product-ultra-thin.html  about.html
news.html  contact.html  terms.html

/en/  /en/products.html  /en/product-extra-lub.html  /en/product-extended.html
/en/product-studded.html  /en/product-ultra-thin.html  /en/about.html
/en/news.html  /en/contact.html  /en/terms.html

/ja/  /ja/products.html  /ja/product-extra-lub.html  /ja/product-extended.html
/ja/product-studded.html  /ja/product-ultra-thin.html  /ja/about.html
/ja/news.html  /ja/contact.html  /ja/terms.html
```

`lastmod` 係**最後一次改動嗰日**，由 git 歷史讀出嚟：

```bash
git log -1 --format=%cs -- index.html
```

所以要完整嘅 git history —— deploy workflow 嘅 `actions/checkout` 因此用咗
`fetch-depth: 0`。淺 clone 讀唔到日期。

> `en/` `ja/` 入面嘅生成檔**要 commit 入 repo**。日期係由 `git log` 讀返嚟，
> 冇 commit 嘅話佢哋嘅 `lastmod` 只會係「今日」，每次跑都唔同。
> （git 讀唔到日期嗰陣，script 會用今日做後備 —— 唔會壞，但日期唔准。）

每一條 URL 都仲帶住另外兩種語言嘅 `xhtml:link`，令爬蟲即刻知道三條地址
係同一頁：

```xml
<xhtml:link rel="alternate" hreflang="en" href="https://www.tzero-jp.com/en/terms.html"/>
```

`404.html` 同 `product.html` 唔喺 sitemap 入面（兩者都係 `noindex`），
`sync.test.mjs` 同 `seo.test.mjs` 會守住呢個規則。

---

## 六、三種語言，三條 URL

以前三種語言**共用同一條 URL**，只係喺瀏覽器入面用 `localStorage` 換。
爬蟲（Googlebot、Bingbot）唔跑 JavaScript、冇 localStorage、hash 又唔會傳去伺服器
—— 所以佢哋**永遠只見到中文版**，英文同日文版一次都收唔到。

更加糟嘅係 `hreflang`：四個 alternate 全部指向同一條 URL。
Google 要求 hreflang 指向**唔同** URL；全部指向同一條 = 互相矛盾 = 成組當冇，
仲等於話「呢一頁係英文版」但頁面其實係中文 —— 錯嘅訊號比完全冇 hreflang 更差。

### 而家

| 語言 | URL |
|---|---|
| 繁體中文 | `https://www.tzero-jp.com/`（維持不變） |
| English | `https://www.tzero-jp.com/en/` |
| 日本語 | `https://www.tzero-jp.com/ja/` |

中文留喺 root，所以現有 URL 一個都唔使改，唔會死任何一條舊連結。
GitHub Pages 自動用 `en/index.html` 應 `…/en/`，唔使改任何伺服器設定。

**每頁嘅文字都係 build 時間寫死落 HTML 嘅**，唔係靠 JavaScript 換。
爬蟲行唔行 JS 都見到同一份內容。

### 生成器

`scripts/gen-lang-pages.mjs` 擁有 `en/` 同 `ja/` 兩個目錄。佢每次由
**中文 source 頁**出發，依次做：

1. 換 `<html lang>` 加 `data-lang` 同 `data-lang-urls`
2. 換 `<title>` / `<meta name="description">`
3. 換 hreflang 四行（`zh-HK` / `en` / `ja-JP` / `x-default`；三種語言三條唔同嘅 URL，`x-default` 指向中文）
4. 換 JSON-LD
5. 語言掣由 `<button>` 變成 `<a href>`，指向**同一頁嘅下一種語言**
6. `data-i18n*` 標記 → 實字（跟 `assets/js/i18n.js` 嘅 `applyToDOM()` 語義）
7. 路徑改寫：`assets/…` → `../assets/…`

> **唔好手改 `en/` `ja/` 入面嘅檔。** 全部由 generator 產生，
> 跑一次 `npm run gen:lang` 就會蓋返。

### 語言掣

以前係一個 `<button>`，撳一下喺原地換文字。依家係 `<a href>` —— 撳一下真係去到
另一條 URL。兩個原因：分享出去嘅連結**一定**係同一個語言，
同埋搜尋引擎見得到三條唔同嘅頁。

### 舊嘅 `#lang=en` 連結

以前嘅分享連結係 `…/#lang=en`。而家 `assets/js/i18n.js` 見到 hash 入面有語言、
而同一頁嘅語言唔同，就會 `location.replace()` 跳去嗰個語言嘅真正 URL。
Google 唔理 hash，所以呢個改動對 SEO 冇影響。

**冇**加任何「有 cookie 就自動跳」嘅邏輯 —— 決定咗 URL 為準。
代價：之前撳過英文掣嘅訪客，下次返嚟會見返中文（要再撳一次）。

### 細則頁

`terms.html` 嘅內文原本係硬編碼中文，冇任何翻譯機制 ——
`en/terms.html` 會有 60 行中文。所以三種語言嘅法律文本搬咗去
`assets/data/terms.json`，由 `scripts/lib/terms.mjs` 砌成 HTML。

`assets/data/terms.json` **淨係喺 build 時間用**，瀏覽器唔會 load 佢。

### 守住唔會漂移

`scripts/lib/lang.test.mjs`（11 個測試）會捉住：

- 每頁喺每種語言都有版本，`data-i18n*` 一個都冇漏咗冇換
- 英文頁真係英文、日文頁真係日文（搵只有嗰種語言先有嘅字串）
- 三份法律頁形狀一樣（h2/h3/p/li 數目相同）
- canonical 指向自己、hreflang 三條 URL 各唔同
- 語言掣指向同一頁嘅下一種語言
- 頁面入面嘅連結唔會離開自己嘅語言資料夾
- 每個 `src` / `href` 指向嘅檔案真係喺度

`scripts/check-idempotent.mjs` 會跑多次生成器，確認輸出 byte-for-byte 一樣。

`scripts/lib/submit.test.mjs`（15 個測試）守住「搜尋引擎搵到個站」嗰部分：
key 檔真係喺站嘅 root、token 三份主頁一樣、sitemap 喺磁碟上同生成器會寫出嚟嘅一樣。

---

## 六之二、五篇選購指南

有啲問題係「買之前」先會問嘅：闊度點睇、膠係咩料、紋路有咩分別、
第一次買要買幾多、玻尿酸究竟做緊咩。五篇指南就係答呢五個問題。

```
guide-size.html         尺碼表 · Size chart · サイズ表
guide-material.html     材質比較 · Materials · 素材の比較
guide-texture.html      紋路種類 · Textures · テクスチャーの種類
guide-first-time.html   第一次購買 · First time buying · 初めての選び方
guide-hyaluronic.html   玻尿酸是什麼 · Hyaluronic acid · 玻尿酸とは
```

每篇三種語言，各有各嘅 URL（`/en/guide-size.html`、`/ja/guide-size.html`），
全部入 sitemap，每篇都帶 FAQPage 結構化資料。

### 指南嘅索引頁

```
guides.html               全部選購指南 · All buying guides · すべての購入ガイド
```

以前五篇指南**只喺產品頁**有連結 —— 其他每一頁（首頁、產品列表、
新聞、關於、聯絡）都搵唔到佢哋，爬蟲冇理由去撞見呢五頁。
而家 `guides.html` 列出全部五篇，並且喺**每一頁嘅選單同頁腳**都有連結，
所以成個指南群係連住嘅。

`guides.html` 帶 BreadcrumbList + CollectionPage + ItemList —— 搜尋引擎
睇得出佢係「一頁指南」而唔係又一篇指南，同埋知得入面有五篇。

**字喺 `scripts/lib/guides/*.mjs`** —— 一篇一個檔案，三種語言嘅字都喺度。
`scripts/gen-guide-pages.mjs` 會：

1. 寫出 15 個頁（正文、麵包屑、目錄、表格、常見問題、相關閱讀）
2. 寫出結構化資料（BreadcrumbList + WebPage + FAQPage）
3. 寫出 `guides.html`（指南列表頁）同埋佢嘅結構化資料
4. 寫出 `assets/js/guides.js` —— 搜尋框入面搵得到五篇指南

指南頁**唔會**有 banner 輪播 —— 四張圖成個 megabyte，喺一篇要讀嘅
文章上面只會拖慢第一個畫面。

頁面上面「最後更新」嘅日期**唔係手寫嘅**，係 git 話你知嗰日
（`git log -1 --format=%cs`），所以改完指南唔會有人記得去改日期，
頁面嘅日期同 sitemap 嘅 `lastmod` 亦都唔會爭。

產品頁底部亦都會列出五篇指南，指南之間互相連結，所以內部連結係雙向嘅。

### 指南嘅小圖示

每篇指南有一個**屬於自己嘅記號** —— 尺碼表係尺，材質比較係層，第一購買係袋，
玻尿酸係水滴。記號喺 `scripts/lib/guide-icons.mjs`，用同全站圖示一樣嘅
線條畫法（`viewBox="0 0 24 24"`、`stroke="currentColor"`）。

記號**放喺標題嘅字入面**（`<h1>` 嘅頭），唔係企喺旁邊 —— 因為指南正文
係一欄、由上而下讀嘅，企喺旁邊會把欄打斷。

### 中文用書面語，唔用口語

指南嘅中文係**書面語** —— 唔係「嘅 / 唔 / 喺 / 咗 / 咩」，而係
「的 / 不 / 在 / 了 / 什麼」。原因有兩個：搜尋嘅人打嘅係書面語，
同埋口語嘅中文讀落似譯文，唔似香港人寫嘅說明。

`scripts/lib/guide.test.mjs` 有一個測試會捉住呢類字，一旦有人改稿
寫咗口語入去，測試就會紅。

改完指南嘅字要跑：

```bash
npm run gen:guides
```

`scripts/lib/guide.test.mjs`（23 個測試）會捉住：頁面冇咗、連結指向唔存在嘅頁、
頁面問嘅問題同結構化資料唔一樣、日文入面有韓文或者英文指南入面有中文、
中文入面有口語、每一頁有冇連結去指南、指南頁面嘅日期同 git 話嘅日期一唔一致。

---

## 六之三、新聞頁嘅貼文

以前新聞頁嘅卡片淨係由 JavaScript 從 `news.json` 畫出嚟。爬蟲唔跑 script，
所以每一頁（`news.html`、`news-2.html`…，三種語言都係）見到嘅都係同樣四張
通用卡片 —— 每一頁都一樣、又薄又重複。Google 爬完之後就唔收錄佢哋
（「已檢索 - 目前尚未建立索引」）。

而家 `scripts/gen-lang-pages.mjs` 會將**嗰一頁應該顯示嘅貼文**寫入 HTML：
標題、摘要、日期、圖片、連結，用嗰一頁嘅語言。頁面載入之後 script 照樣
會從 feed 再畫一次，所以訪客睇到嘅冇變。

`news.html` 入面 `<!-- NEWS CARDS:START -->` 同 `<!-- NEWS CARDS:END -->`
之間就係貼文嘅位置；冇 feed 嗰陣會保留原本嗰四張手寫卡片。

日文頁嘅貼文標題係中文原文（feed 入面冇 `title_ja`），所以
`japanese.test.mjs` 同 `punctuation.mjs` 對呢一段有例外：卡片入面嘅文字
按佢自己嘅書寫判斷語言，唔跟頁面。想日文頁真正係日文，就要幫每篇貼文寫
`title_ja` / `excerpt_ja`。

`seo.test.mjs` 有一個測試守住：每頁嘅卡片數目同標題，同嗰一頁應該顯示嘅
貼文一致，而且冇混入其他頁嘅貼文。

---

## 七、圖片壓縮

原本成個網站 38 MB，最重嗰張 banner 5.6 MB。壓完之後 9 MB。

```bash
python scripts/compress-images.py --dry-run   # 只睇計劃，唔郁任何嘢
python scripts/compress-images.py --apply     # 真係做
```

`--dry-run` 會印出每個檔案改前改後大細、刪邊啲檔、HTML 入面啲引用點改。
**跑 `--apply` 之前先睇清楚嗰張清單。**

- 相片用 JPEG quality 82
- 有細字嘅圖表（`lubricant-comparison`、`hyaluronic-acid`）用 quality 90 + 4:4:4 ，
  免得細字變晒
- PNG 轉 JPEG 嘅話，script 會順手改返 HTML / CSS 入面嘅引用

`og-image.png` 唔會郁 —— 社交平台對分享圖嘅壓縮比較敏感。

---

## 八、結構化資料

> **呢一節最易整錯。** 之前啲頁面嘅 JSON-LD 係一個**空嘅** `<script>` tag，
> 內容由 JavaScript 執行時先填入。即係話：唔跑 script 嘅 crawler
> （大部分 crawler 都係咁，同埋所有睇 rich result 嘅都係咁）
> 見到嘅係**乜都冇** —— 一個空嘅 `ld+json` block仲比冇更差，
> 解析器讀唔到就可能成頁嘅結構化資料都唔要。
>
> 而家 `scripts/gen-jsonld.mjs` 會把中文版本寫死入 HTML 入面，
> 頁面載入之後照舊會換成訪客嗰種語言。爬蟲見到嘅係完整嘅嘢。

每一頁都有結構化資料：

| 頁 | 內容 |
|---|---|
| `index.html` | LocalBusiness、WebSite、BreadcrumbList、FAQPage |
| `products.html` | BreadcrumbList、ItemList（4 件貨） |
| `product-*.html` | BreadcrumbList、Product（sku、價錢、貨架） |
| `news.html` | BreadcrumbList、ItemList（最新貼文） |
| `about.html` | BreadcrumbList、WebPage |
| `contact.html` | BreadcrumbList、ContactPage（指返間舖） |
| `terms.html` | BreadcrumbList、WebPage |
| `guides.html` | BreadcrumbList、CollectionPage、ItemList（五篇指南） |
| `guide-*.html` | BreadcrumbList、WebPage、FAQPage |

`about` / `contact` / `terms` 嗰三頁嘅標題同描述係**直接由頁面自己讀出嚟**，
所以結構化資料唔可能同頁面講緊唔同嘅嘢。

`assets/js/data.js` 入面 `i18n.<lang>['seo.jsonld.home']` 同
`i18n.<lang>['seo.jsonld.news']` 兩個 graph：

- **LocalBusiness** —— 本身係做本地生意，記埋地址同營業時間：
  九龍觀塘海傍道 173 號 D.J. 大廈 5 樓，逢一至五 10:00–18:00
- **FAQPage** —— 由 `faqs` 生成
- **ItemList** —— 最新動態，每篇一條 `ListItem`，
  `itemListOrder` 用 `https://schema.org/ItemListOrderDescending`
  （schema.org 真正定義嘅係 `ItemListOrderDescending`，唔係 `itemListOrderDescending`）

`assets/js/news.js` 喺 runtime 亦會更新同一個 ItemList，
所以爬蟲行 JS 同唔行 JS 都見到同一份內容。

---

## 九、社交平台分享

`assets/images/og-image.png`（1200×630，PNG）係大部分頁面共用嘅品牌圖。

**唔好用 SVG 做 og:image** —— Facebook、X、LinkedIn、WhatsApp 全部讀唔到 SVG。
`seo.test.mjs` 會守住呢一點。

改品牌圖之後：

```bash
node scripts/gen-og-image.mjs
```

### 指南有自己嘅分享圖

五篇指南同一個「指南列表」頁，每頁每種語言都有自己嘅分享圖
（`assets/images/og/<page>-<lang>.png`，1200×630）—— 圖上面係嗰篇指南
自己嘅標題，用嗰種語言。所以分享一篇尺碼指南出 WhatsApp，見到嘅係
「安全套尺碼表」而唔係品牌 logo。

```bash
node scripts/gen-guide-og-images.mjs   # 18 張圖（6 頁 × 3 語言）
```

張圖係 headless Chrome 畫出嚟嘅（行一次就夠，圖會 commit 落 repo，
所以發佈唔使有瀏覽器）。改咗指南嘅標題要再跑一次。

`seo.test.mjs` 會守住：只有指南頁同指南列表頁可以用自己嘅圖，
其他每一頁都仍然用品牌圖。

---

## 十、仲未做嘅嘢

- **Google Business Profile** —— 上面有地址但冇 `geo` 座標（唔想亂填）。
  開咗 Business Profile 之後，可以拎返真實座標加落 `LocalBusiness`
- **真實用戶評價** —— 之前 Product 結構化資料入面嗰幾條「評價」其實係
  示範內容，而且頁面上寫住「真實評價」。Google 嘅結構化資料政策要求
  評價真係來自真實用戶先可以標記，寫住「真實評價」但冇真實評價更加唔可以。
  所以 markup 同字眼都拎走咗（`aggregateRating` 同 `review` 兩個 node 都冇咗，
  頁面亦都冇「真實評價」四隻字）。有咗真實評價之後，
  喺 `assets/js/data.js` 加返 `reviews` 再喺 `scripts/lib/product-page.mjs`
  加返兩個 node 就得 —— 而家 `seo.test.mjs` 會守住佢哋唔會無端端出現
- **新聞列表寫死入 HTML** —— 產品列表已經寫死咗（`products.html` 個
  grid 喺 HTML 入面，唔再淨係靠 JavaScript 畫），新聞頁而家都寫死咗
  （見「六之三」）。首頁嗰張「最新動態」卡片仲係由 JavaScript 畫
- **Core Web Vitals** —— banner 四張圖由 2658 闊壓到 1600（手機另外有
  800 闊嗰版，用 `srcset` 揀），四張加埋由 1170 KB 跌到 446 KB；
  手機上只會載 800 闊嗰版，得 147 KB。冇顯示嗰三張 slide 亦都降到低
  優先次序（`fetchpriority="low"`），等畫面最大嗰張（LCP）先到手。
  上線後可以用 PageSpeed Insights 實測
  （新圖用新檔名 `*-1600.jpg` / `*-800.jpg`，原本嗰四張原圖冇郁，
  留返喺度做源檔；`scripts/compress-carousel.py` 就係由佢哋再造新圖）
- **Search Console / Bing Webmaster 嘅帳戶** —— 兩邊都已經開通。Bing 用
  `index.html` 入面嘅 meta tag 驗證；Google 嗰邊網站本身冇驗證 token
  （repo 入面冇），即係用 DNS 或者其他方式驗證。想改用 HTML 標記驗證：
  `node scripts/set-verification.mjs --google <token>`。
  喺 Google 嗰邊要確認已經提交 sitemap（`https://www.tzero-jp.com/sitemap.xml`），
  不過 `robots.txt` 度已經有 `Sitemap:` 一行，Google 自己都會讀，
  手動提交只係快啲
- **Google 唔讀 IndexNow** —— 而家只有 Bing 同 Yandex 收到即時通知。
  Google 靠 `sitemap.xml` 同內部連結，大約幾日之後自己會發現新頁
