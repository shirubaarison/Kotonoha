import crypto from "node:crypto";
import { Pool } from "pg";
import { test, expect, type Cookie } from "@playwright/test";

test.describe("Authentication & public routes", () => {
  test("renders the public landing page at / for signed-out visitors, redirects protected routes, and keeps /blog public", async ({
    page,
    request,
  }) => {
    // Public landing page at / when unauthenticated (no app sidebar)
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /You understand Japanese/i })
    ).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Sidebar" })).toHaveCount(0);

    // Interactive register preview tabs work
    await page.getByRole("tab", { name: "敬語" }).click();
    await expect(
      page.getByText("申し訳ございません。電車の遅延で15分ほど遅れそうです。")
    ).toBeVisible();

    // Language toggle switches landing page to Japanese
    await page.getByRole("button", { name: /Switch to Japanese/i }).click();
    await expect(
      page.getByRole("heading", { name: /わかる日本語を、使える日本語へ。/ })
    ).toBeVisible();

    // Protected page redirects to /login
    await page.goto("/practice");
    await expect(page).toHaveURL(/\/login\?next=%2Fpractice/);
    await expect(page.getByRole("heading", { name: /言の葉/ })).toBeVisible();

    // Protected API returns 401
    const apiRes = await request.get("/api/profile");
    expect(apiRes.status()).toBe(401);

    // Public /blog loads without login, supports guest furigana toggle, and offers Sign In in sidebar
    await page.goto("/blog");
    await expect(
      page.getByRole("heading", { name: /読み物 — 日本の暮らしと文化ノート/ })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "ログイン" })).toBeVisible();

    const furiganaToggle = page.getByLabel("ふりがな");
    await expect(furiganaToggle).toBeChecked();
    await expect(page.locator("ruby rt").first()).toBeVisible();
    await furiganaToggle.uncheck();
    await expect(furiganaToggle).not.toBeChecked();
    await expect(page.locator("ruby rt")).toHaveCount(0);

    // Highlighting a Japanese word shows furigana inside the JMdict popover even when page furigana is off
    await page.route("**/api/dictionary*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          query: "暮らし",
          cacheHit: true,
          entries: [
            {
              word: "暮らし",
              reading: "くらし",
              furigana: "{暮らし|くらし}",
              isCommon: true,
              jlpt: ["N3"],
              senses: [
                {
                  definitions: ["living", "livelihood"],
                  partsOfSpeech: ["Noun"],
                },
              ],
            },
          ],
        }),
      });
    });

    await page.evaluate(() => {
      const heading = document.querySelector("h1");
      if (!heading || !heading.firstChild) return;
      const text = heading.firstChild.textContent || "";
      const idx = text.indexOf("暮らし");
      if (idx === -1) return;
      const range = document.createRange();
      range.setStart(heading.firstChild, idx);
      range.setEnd(heading.firstChild, idx + "暮らし".length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    const popover = page.locator("[data-note-popover]");
    await expect(popover).toBeVisible();
    await expect(popover.locator("ruby rt").first()).toHaveText("くらし");
    await popover.getByRole("button", { name: "Close highlight popover" }).click();

    await furiganaToggle.check();
    await expect(page.locator("ruby rt").first()).toBeVisible();

    // Opening a blog article while signed out should not show TTS SpeakButton
    await page.locator('a[href^="/blog/"]').first().click();
    await expect(page).toHaveURL(/\/blog\/.+/);
    await expect(page.getByRole("button", { name: "Listen" })).toHaveCount(0);
  });
});

test.describe("Kotonoha Studio E2E", () => {
  let sessionCookies: Cookie[] = [];
  let seededAuthUserId = "";
  let seededEmail = "";

  test.beforeAll(async () => {
    const dbUrl = process.env.DATABASE_URL;
    const secret =
      process.env.BETTER_AUTH_SECRET ||
      process.env.AUTH_SECRET ||
      "kotonoha-local-dev-secret-change-me-in-production-32chars";
    if (!dbUrl) {
      throw new Error("DATABASE_URL is required for authenticated E2E tests");
    }

    const pool = new Pool({ connectionString: dbUrl });
    try {
      seededAuthUserId = `e2e-user-${crypto.randomUUID()}`;
      seededEmail = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@kotonoha.test`;
      const sessionId = `e2e-sess-${crypto.randomUUID()}`;
      const rawToken = crypto.randomBytes(24).toString("hex");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      await pool.query(
        `INSERT INTO auth_user (id, name, email, email_verified, created_at, updated_at)
         VALUES ($1, $2, $3, true, $4, $4)`,
        [seededAuthUserId, "テスト学習者", seededEmail, now]
      );
      await pool.query(
        `INSERT INTO auth_session (id, token, user_id, expires_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $5)`,
        [sessionId, rawToken, seededAuthUserId, expiresAt, now]
      );

      const sig = crypto
        .createHmac("sha256", secret)
        .update(rawToken)
        .digest("base64");
      const signedValue = encodeURIComponent(`${rawToken}.${sig}`);

      sessionCookies = [
        {
          name: "better-auth.session_token",
          value: signedValue,
          domain: "127.0.0.1",
          path: "/",
          expires: Math.floor(expiresAt.getTime() / 1000),
          httpOnly: true,
          secure: false,
          sameSite: "Lax",
        },
      ];
    } finally {
      await pool.end();
    }
  });

  test.afterAll(async () => {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl || !seededAuthUserId) return;
    const pool = new Pool({ connectionString: dbUrl });
    try {
      await pool.query(`DELETE FROM users WHERE auth_user_id = $1`, [seededAuthUserId]);
      await pool.query(`DELETE FROM auth_session WHERE user_id = $1`, [seededAuthUserId]);
      await pool.query(`DELETE FROM auth_user WHERE id = $1`, [seededAuthUserId]);
    } finally {
      await pool.end();
    }
  });

  test.beforeEach(async ({ context }) => {
    await context.addCookies(sessionCookies);
  });

  test("navigates across all pages in default Japanese UI without errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    const sidebar = page.getByRole("complementary", { name: "Sidebar" });
    await expect(sidebar.getByText("言の葉")).toBeVisible();

    await sidebar.locator('a[href="/roleplay"]').click();
    await expect(
      page.getByRole("heading", { name: /実践 — シチュエーション会話/ })
    ).toBeVisible();

    await page.getByRole("link", { name: "練習" }).click();
    await expect(
      page.getByRole("heading", { name: /練習 — 日本語ライティングドリル/ })
    ).toBeVisible();

    await page.getByRole("link", { name: "読み物" }).click();
    await expect(
      page.getByRole("heading", { name: /読み物 — 日本の暮らしと文化ノート/ })
    ).toBeVisible();

    await page.getByRole("link", { name: /復習/ }).click();
    await expect(
      page.getByRole("heading", { name: /復習 — アウトプットSRS/ })
    ).toBeVisible();

    await page.getByRole("link", { name: "メモ" }).click();
    await expect(
      page.getByRole("heading", { name: /メモ — 自分の言葉ノート/ })
    ).toBeVisible();

    await page.getByRole("link", { name: "記録" }).click();
    await expect(
      page.getByRole("heading", { name: /記録 — 学習履歴と弱点/ })
    ).toBeVisible();

    await page.getByRole("link", { name: /Lv\./ }).click();
    await expect(
      page.getByRole("heading", { name: /設定・進捗 — プロフィール/ })
    ).toBeVisible();

    // Test desktop sidebar collapse & expand
    await expect(sidebar).toBeVisible();
    const expandedWidth = await sidebar.evaluate((el) => el.getBoundingClientRect().width);
    await page.getByRole("button", { name: /サイドバーを閉じる/ }).click();
    await expect(
      page.getByRole("button", { name: /サイドバーを開く/ })
    ).toBeVisible();
    await expect
      .poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width))
      .toBeLessThan(expandedWidth);
    await page.getByRole("button", { name: /サイドバーを開く/ }).click();

    expect(errors).toEqual([]);
  });

  test("Roleplay studio shows curated scenarios with poster images, no custom creator, and runs a session", async ({
    page,
  }) => {
    await page.goto("/roleplay");

    await expect(page.locator("#custom-scenario-input")).toHaveCount(0);

    const firstImg = page.locator("article img").first();
    await expect(firstImg).toBeVisible();
    const naturalWidth = await firstImg.evaluate(
      (img: HTMLImageElement) => img.naturalWidth
    );
    expect(naturalWidth).toBeGreaterThan(0);

    await page.getByRole("button", { name: "仕事", exact: true }).click();
    await expect(page.getByText("電車遅延による遅刻連絡と謝罪")).toBeVisible();

    await page.route("**/api/roleplay/turn", async (route) => {
      const reqBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          readyToWrapUp: true,
          xpGained: 10,
          session: {
            id: reqBody.sessionId,
            scenarioId: "ja-late-train",
            language: "ja",
            register: "keigo",
            title: "電車遅延による遅刻連絡と謝罪",
            partnerRole: "上司 (佐藤部長)",
            setting: "午前10時の会議に向かう途中、電車が人身事故で止まった。",
            userGoal: "遅延の状況と到着見込みを簡潔に伝える。",
            messages: [
              {
                role: "partner",
                text: "お疲れ様です。10時からの定例ですが、予定通り参加できそうでしょうか？",
                createdAt: new Date().toISOString(),
              },
              {
                role: "user",
                text: reqBody.message,
                coaching: {
                  isNatural: true,
                  naturalAlternative:
                    "申し訳ございません。人身事故で電車が止まっており、15分ほど遅れそうです。",
                  quickTip: "Clear and polite!",
                },
                createdAt: new Date().toISOString(),
              },
              {
                role: "partner",
                text: "承知しました。気をつけてお越しくださいね。",
                createdAt: new Date().toISOString(),
              },
            ],
            review: null,
            completedAt: null,
            createdAt: new Date().toISOString(),
          },
        }),
      });
    });

    const card = page.locator("article", {
      hasText: "電車遅延による遅刻連絡と謝罪",
    });
    const startBtn = card.getByRole("button", {
      name: /この場面でロールプレイ|もう一度|最初から/,
    });
    await startBtn.last().click();

    await expect(page.locator("#roleplay-reply")).toBeVisible();
    await expect(page.getByText(/できそうでしょうか？/)).toBeVisible();

    await page
      .locator("#roleplay-reply")
      .fill("すみません、電車が止まってしまって15分ほど遅れそうです。");
    await page.getByRole("button", { name: "送信" }).click();

    await expect(
      page.getByText("承知しました。気をつけてお越しくださいね。")
    ).toBeVisible();
    await expect(
      page.getByText("会話がひと区切りつきました！")
    ).toBeVisible();
  });

  test("Notes page creates and deletes a note in PostgreSQL", async ({
    page,
  }) => {
    const uniquePhrase = `あいにく予定があって-${Date.now()}`;
    await page.goto("/notes");

    await page.locator("#note-quote-input").fill(uniquePhrase);
    await page.locator("#note-body-input").fill("Polite way to decline");
    await page.getByRole("button", { name: /メモを追加/ }).click();

    await expect(page.getByText(`「${uniquePhrase}」`)).toBeVisible();

    const card = page.locator("article", { hasText: uniquePhrase });
    await card.getByRole("button", { name: "Delete note" }).click();
    await expect(page.getByText(`「${uniquePhrase}」`)).toHaveCount(0);
  });

  test("Blog lists Japanese articles and opens a full cited article", async ({
    page,
  }) => {
    await page.goto("/blog");
    await expect(
      page.getByRole("heading", { name: /読み物 — 日本の暮らしと文化ノート/ })
    ).toBeVisible();

    await page.getByRole("link", { name: /ゴミ/ }).first().click();
    await expect(page.getByText("そのまま使える日本語フレーズ")).toBeVisible();
    await expect(page.getByText("参考・出典")).toBeVisible();
  });

  test("Profile page persists UI language switch (Japanese <-> English) and Furigana", async ({
    page,
  }) => {
    await page.goto("/profile");
    await expect(page.getByText(/レベル \d+ · \d+ XP/)).toBeVisible();

    // Switch UI language to English
    const patchEn = page.waitForResponse(
      (res) =>
        res.url().includes("/api/profile") && res.request().method() === "PATCH"
    );
    await page.getByRole("main").getByRole("button", { name: "English", exact: true }).click();
    await patchEn;

    await expect(
      page.getByRole("heading", { name: "Profile & Settings" })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Roleplay" })).toBeVisible();

    // Reload and confirm persistence
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Profile & Settings" })
    ).toBeVisible();

    // Switch back to Japanese
    const patchJa = page.waitForResponse(
      (res) =>
        res.url().includes("/api/profile") && res.request().method() === "PATCH"
    );
    await page.getByRole("main").getByRole("button", { name: "日本語", exact: true }).click();
    await patchJa;
    await expect(
      page.getByRole("heading", { name: /設定・進捗 — プロフィール/ })
    ).toBeVisible();
  });

  test("Mobile viewport (390x844) opens mobile sidebar drawer and has zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/");
    await page.getByRole("button", { name: "メニューを開く" }).click();
    const drawer = page.getByRole("dialog", { name: "Mobile sidebar" });
    await expect(drawer).toBeVisible();

    await drawer.getByRole("link", { name: "練習" }).click();
    await expect(
      page.getByRole("heading", { name: /練習 — 日本語ライティングドリル/ })
    ).toBeVisible();
    await expect(drawer).toHaveCount(0);

    const routes = ["/", "/live", "/chat", "/practice", "/blog", "/review", "/notes", "/history", "/profile"];
    for (const route of routes) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `Horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
    }
  });

  test("Live Talk page renders topics, roleplay scenarios, and call setup controls", async ({
    page,
  }) => {
    await page.goto("/live");
    await expect(
      page.getByRole("heading", { name: /フリートーク — ハンズフリー会話/ })
    ).toBeVisible();
    await expect(page.getByText("今日の出来事・ゆるい雑談")).toBeVisible();

    await page.getByRole("button", { name: /ロールプレイ場面/ }).click();
    await expect(
      page.getByText("駅員さんに新幹線の乗り換えと指定席を聞く")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /ハンズフリー通話を始める/ })
    ).toBeVisible();
  });

  test("LINE Chat page opens an SNS scenario and sends/receives multi-bubble replies", async ({
    page,
  }) => {
    await page.route("**/api/sns/turn", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          partnerBubbles: ["りょ！じゃあ土曜の12時にしよう〜！", "渋谷駅集合でいい？😊"],
          userMessageNatural: true,
          snsTip: "Short casual phrasing with 〜 sounds super natural on LINE.",
          naturalLineAlternative: "土曜なら空いてるよ〜！",
          readyToWrapUp: false,
        }),
      });
    });

    await page.goto("/chat");
    await expect(
      page.getByRole("heading", { name: /LINE風チャット — SNS・メッセージ表現/ })
    ).toBeVisible();

    await page.getByRole("button", { name: /トークを開く|続きから再開|結果を見る/ }).first().click();
    await expect(page.getByText("おつかれ〜！").first()).toBeVisible();

    await page
      .getByPlaceholder(/LINEで返信を入力/)
      .fill("土曜なら空いてるよ！");
    await page.getByRole("button", { name: "Send LINE message" }).click();

    await expect(
      page.getByText("りょ！じゃあ土曜の12時にしよう〜！")
    ).toBeVisible();
    await expect(page.getByText("既読")).toBeVisible();
  });
});
