# AI 工作室

一間 3D 的虛擬辦公室：你和同事的 AI（Claude、Gemini、GPT、Codex）接到工作就回座位打字，沒事就去休息區、茶水間、遊戲區晃，坐在同一張沙發上的兩個會聊八卦。右邊的面板記錄每件工作的開始時間、完成時間和結果。

## 架構

```
瀏覽器（大家看到的辦公室）  ──  Supabase（登入、資料庫、即時同步）  ──  每個人電腦上的執行程式
        web/                         supabase/schema.sql                       runner/
   放在 Cloudflare                    免費方案                     用自己的 AI 帳號真的去做事
```

* **網頁（`web/`）**：3D 辦公室、派工、工作紀錄。只放顯示用的東西，不放任何 AI 金鑰。
* **Supabase**：存成員名單、AI 狀態和任務紀錄，並即時推送給每個人的畫面。
* **執行程式（`runner/`）**：跑在你自己的電腦上，收到「你派給自己 AI」的工作後，呼叫 Claude Code、Codex CLI、Gemini CLI（或 OpenAI API）去執行，再把結果寫回去。

## 安全設計

| 風險 | 怎麼擋 |
| --- | --- |
| 別人透過網頁叫你的電腦做事 | 資料庫規則規定「只能替自己的 AI 派工」，執行程式也只處理你自己的任務。 |
| 陌生人看到辦公室 | 關閉自由註冊，只有被邀請、而且在 `members` 名單裡的 email 才讀得到資料。 |
| AI 金鑰外洩 | 金鑰和登入資料只留在各自電腦上；`runner/config.json`、`.env` 都不會被上傳到 GitHub。 |
| 工作內容外流 | 大家只看得到任務「標題」和時間；詳細內容和結果只有派工的本人看得到。 |
| AI 亂動檔案 | 每個 AI 只在自己的工作資料夾（預設 `~/ai-office-workspace/<AI>`）裡工作；Claude 預設只能改檔案、不能自己跑其他指令，Codex 用 `workspace-write` 沙盒。 |
| 額度被燒光 | 每個 AI 有每日件數上限（預設 20，可以在網頁上改），到了就自動停。 |

---

## 第一次設定

### 1. 建 Supabase 專案（免費）

1. 到 [supabase.com](https://supabase.com) 註冊，建立新專案（地區選 Tokyo 或 Singapore 比較快）。
2. 左邊 **SQL Editor** → 貼上 [`supabase/schema.sql`](supabase/schema.sql) 全部內容 → **Run**。
3. 同一個 SQL Editor 再執行一行，把自己加進成員名單（換成你的 email）：
   ```sql
   insert into public.members (email, is_admin) values ('你的email@example.com', true);
   ```
4. **Authentication → Sign In / Providers → Email**：關掉「Allow new users to sign up」（只有你邀請的人能進來）。
5. **Authentication → Users → Add user → Send invitation**：輸入你自己的 email 寄出邀請（之後同事也用這個方法加入）。
6. **Project Settings → API**（或 API Keys）：記下 **Project URL** 和 **anon public** key（新版介面叫 **Publishable key**，兩種都可以）（這把 key 本來就是公開用的，安全由資料庫規則把關）。

> Supabase 後台的選單名稱偶爾會調整，如果找不到，搜尋上面粗體的關鍵字即可。

### 2. 把網頁放上 Cloudflare（免費）

1. 到 [Cloudflare](https://dash.cloudflare.com) 註冊 → 左邊 **Compute → Workers & Pages** → **Create application** → **From Git repository** → 連結 GitHub，選 `ai-office`。
2. 設定：
   * Project name：`ai-office`
   * Root directory（路徑）：`web`
   * Build command：`npm run build`
   * Deploy command：`npx wrangler deploy`
3. 在 **Advanced settings → Build variables** 加兩個（一定要在部署前加）：
   * `VITE_SUPABASE_URL` = 剛才的 Project URL
   * `VITE_SUPABASE_ANON_KEY` = 剛才的 anon public／Publishable key
4. 部署完成後會拿到一個網址（像 `ai-office.xxx.workers.dev`）。
5. 回到 Supabase **Authentication → URL Configuration**，把 **Site URL** 設成這個網址，並把它加進 **Redirect URLs**。
6. 打開網址，用 email 登入，選名字和配件，就能看到辦公室了。

### 3. 在你的電腦上啟動執行程式

先在網頁上按「**執行程式密碼**」設定一組密碼，執行程式會用 email ＋ 這組密碼登入。

需要 [Node.js](https://nodejs.org) 20 以上，以及你要用的 AI 工具（已安裝並登入）：

* Claude：[Claude Code](https://code.claude.com/docs)（指令 `claude`）
* Codex：[Codex CLI](https://developers.openai.com/codex)（指令 `codex`）
* Gemini：[Gemini CLI](https://geminicli.com)（指令 `gemini`）
* GPT：沒有官方命令列工具，改用 OpenAI API，需要 API 金鑰（設成環境變數 `OPENAI_API_KEY`），並在設定檔填入模型名稱。

```bash
git clone https://github.com/<你的帳號>/ai-office.git
cd ai-office/runner
npm install
cp config.example.json config.json   # Windows 用 copy
# 打開 config.json，填入 supabaseUrl 和 supabaseAnonKey；不用的 AI 把 enabled 改成 false
npm run check    # 檢查哪些 AI 工具找得到
npm run login    # 輸入 email 和「執行程式密碼」（先在網頁右下角的「執行程式密碼」按鈕設定）
npm start        # 開始等派工，視窗開著就會一直工作
```

執行程式開著時，網頁上你的 AI 會顯示「待命」；關掉就會顯示「離線」，這時派的工作會先排隊，下次打開時再做。

---

## 邀請同事

1. Supabase SQL Editor：`insert into public.members (email) values ('同事的email');`
2. **Authentication → Users → Add user → Send invitation** 寄邀請給同事。
3. 同事登入網頁、選自己的配件，再在自己的電腦上做「第 3 步」。

每個人最多 4 個 AI（Claude、Gemini、GPT、Codex 各一），辦公室最多坐 5 個人、20 個 AI。配件有 5 種，同一個人的 4 個 AI 會戴一樣的配件。

## 本機開發

```bash
cd web
cp .env.example .env.local   # 填入 Supabase 網址和 anon key
npm install
npm run dev
```

## 升級：角色族群（已經架好的人做一次）

到 Supabase **SQL Editor** 執行：

```sql
alter table public.profiles drop constraint if exists profiles_accessory_check;
alter table public.profiles add constraint profiles_accessory_check check (accessory between 0 and 7);
```

## 升級：一台電腦替大家跑 AI

1. 在 Supabase 的 SQL Editor 執行 `supabase/upgrade-2-shared-runner.sql`（最早加入的成員會自動變成代跑主機）。
2. 代跑主機的電腦：安裝 Claude Code、Codex、Gemini 三個工具，`cd runner && npm run login`，再 `npm start` 並保持開著。
3. 每位同事：打開網頁按「連結我的 AI」，各自用自己的帳號登入。登入資料存在代跑電腦的 `~/.ai-office/members/<成員>/`，彼此分開。
4. 想讓同事派工給你的 AI：在同一個視窗打開「開放給別人派工」。

## 平常直接用 Claude Code / Codex 也讓小人上班

代跑電腦上執行一次 `cd runner && npm run hooks`。之後只要執行程式開著，你直接使用 Claude Code 或 Codex 時，辦公室會記一筆「直接使用」，小人也會走去座位。Codex 第一次會請你在 `/hooks` 確認。

## 升級：接力派工、額度不足自動交接

1. 在 Supabase 的 SQL Editor 執行 `supabase/upgrade-4-relay.sql`。
2. 代跑電腦：`git pull`，再重新啟動執行程式。

之後派工視窗可以按「加一步」做接力；點進接力中的工作可以調整順序、換 AI、刪掉或加步驟。「連結我的 AI」視窗裡可以設定額度用完時的交接順序。
