import { chromium, firefox, webkit, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { clickZk, fillZk, selectCombobox, waitForZk, waitResponse } from "./zk.js";
import { optimizePng } from "./optimize.js";
import { screenshotFileName } from "../catalog/normalize-name.js";
import type { CatalogItem, LoginConfig, PageState, RunnerConfig, ScreenshotResult } from "../types.js";

const activeDesktopTab = "#desktop_tabbox_tabs .z-tab-selected";
const activeDesktopTabCloseButton = `${activeDesktopTab} .z-tab-button`;
const loginAttempts = 3;
const loginRetryDelayMs = 2000;

export async function runScreenshots(config: RunnerConfig, items: CatalogItem[]): Promise<ScreenshotResult[]> {
  await mkdir(config.output.dir, { recursive: true });
  const browser = await launchBrowser(config);

  try {
    const results: ScreenshotResult[] = new Array(items.length);
    const standardItems = indexedItems(items).filter(({ item }) => (item.loginMode ?? "standard") !== "system");
    const systemItems = indexedItems(items).filter(({ item }) => item.loginMode === "system");

    await runGroup(browser, config, config.login, "standard", standardItems, items.length, results);

    if (systemItems.length > 0) {
      await runGroup(browser, config, getSystemLogin(config), "system", systemItems, items.length, results);
    }

    return results;
  } finally {
    await browser.close();
  }
}

function indexedItems(items: CatalogItem[]): Array<{ item: CatalogItem; index: number }> {
  return items.map((item, index) => ({ item, index }));
}

async function runGroup(
  browser: Browser,
  config: RunnerConfig,
  loginConfig: LoginConfig,
  label: string,
  queue: Array<{ item: CatalogItem; index: number }>,
  totalItems: number,
  results: ScreenshotResult[]
): Promise<void> {
  if (queue.length === 0) {
    return;
  }

  const workerCount = Math.min(config.browser.concurrency, queue.length);
  let nextIndex = 0;

  console.log(`Starting ${workerCount} ${label} worker${workerCount === 1 ? "" : "s"} for ${queue.length} item(s).`);
  if (workerCount > 20) {
    console.log(`Warning: ${workerCount} workers is aggressive and can make browser sessions unstable.`);
  }

  await Promise.all(
    Array.from({ length: workerCount }, async (_, workerIndex) => {
      const workerId = `${label}-${workerIndex + 1}`;
      let session: WorkerSession | null = null;

      try {
        if (workerIndex > 0) {
          await new Promise((resolve) => setTimeout(resolve, workerIndex * 250));
        }

        while (true) {
          const queueIndex = nextIndex++;
          if (queueIndex >= queue.length) {
            break;
          }

          const { item, index } = queue[queueIndex];
          const current = index + 1;

          try {
            if (!session || session.page.isClosed()) {
              await session?.context.close().catch(() => undefined);
              console.log(`[worker ${workerId}] logging in`);
              session = await openWorkerSession(browser, config, loginConfig);
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.log(`[${current}/${totalItems}] [worker ${workerId}] LOGIN FAIL ${item.type}: ${item.name} - ${message}`);
            results[index] = createFailureResult(config, item, {
              error: `Login failed: ${message}`,
              failureCategory: "login",
              workerId,
              loginMode: label === "system" ? "system" : "standard",
              stage: "login"
            });
            session = null;
            continue;
          }

          console.log(`[${current}/${totalItems}] [worker ${workerId}] ${item.type}: ${item.name}`);
          const result = await captureItem(session.page, config, item, {
            workerId,
            loginMode: label === "system" ? "system" : "standard"
          });
          results[index] = result;

          if (result.ok) {
            console.log(`[${current}/${totalItems}] [worker ${workerId}] OK ${item.type}: ${item.name}`);
          } else {
            const firstLine = result.error?.split("\n")[0] ?? "unknown error";
            console.log(`[${current}/${totalItems}] [worker ${workerId}] FAIL ${item.type}: ${item.name} - ${firstLine}`);
            if (isClosedError(result.error)) {
              await session.context.close().catch(() => undefined);
              session = null;
            }
          }
        }
      } finally {
        await session?.context.close().catch(() => undefined);
      }
    })
  );

  for (const { item, index } of queue) {
    results[index] ??= createFailureResult(config, item, {
      error: "Item was not processed.",
      failureCategory: "not_processed",
      loginMode: item.loginMode ?? "standard"
    });
  }
}

interface WorkerSession {
  context: BrowserContext;
  page: Page;
}

async function openWorkerSession(
  browser: Browser,
  config: RunnerConfig,
  loginConfig: LoginConfig
): Promise<WorkerSession> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= loginAttempts; attempt++) {
    const context = await browser.newContext({
      viewport: config.browser.viewport,
      ignoreHTTPSErrors: true
    });
    const page = await context.newPage();
    page.setDefaultTimeout(config.browser.timeoutMs);

    try {
      await login(page, config, loginConfig);
      await applyCaptureStyles(page);
      return { context, page };
    } catch (error) {
      lastError = error;
      await context.close().catch(() => undefined);

      if (attempt < loginAttempts) {
        await new Promise((resolve) => setTimeout(resolve, loginRetryDelayMs * attempt));
      }
    }
  }

  throw lastError;
}

function createFailureResult(
  config: RunnerConfig,
  item: CatalogItem,
  details: {
    error: string;
    failureCategory?: string;
    workerId?: string;
    loginMode?: "standard" | "system";
    stage?: string;
    pageState?: PageState;
  }
): ScreenshotResult {
  return {
    item,
    ok: false,
    file: join(config.output.dir, screenshotFileName(item.name, item.type, config.output.systemName, config.output.version)),
    error: details.error,
    failureCategory: details.failureCategory ?? classifyFailure(details.error),
    workerId: details.workerId,
    loginMode: details.loginMode ?? item.loginMode ?? "standard",
    stage: details.stage,
    pageState: details.pageState
  };
}

function classifyFailure(error?: string): string {
  if (!error) {
    return "unknown";
  }
  if (error.includes("Target page, context or browser has been closed")) {
    return "closed_session";
  }
  if (error.includes("Timeout")) {
    return "timeout";
  }
  if (error.includes("Login failed")) {
    return "login";
  }
  if (error.includes("No matching global search result")) {
    return "not_found";
  }
  return "error";
}

function isClosedError(error?: string): boolean {
  return Boolean(error?.includes("Target page, context or browser has been closed"));
}

function getSystemLogin(config: RunnerConfig): LoginConfig {
  return (
    config.systemLogin ?? {
      ...config.login,
      client: "System",
      role: "System Administrator",
      organization: undefined,
      warehouse: undefined
    }
  );
}

async function launchBrowser(config: RunnerConfig): Promise<Browser> {
  const options = {
    headless: config.browser.headless,
    slowMo: config.browser.slowMoMs
  };

  switch (config.browser.browser) {
    case "firefox":
      return firefox.launch(options);
    case "webkit":
      return webkit.launch(options);
    default:
      return chromium.launch(options);
  }
}

async function login(page: Page, config: RunnerConfig, loginConfig: LoginConfig): Promise<void> {
  await page.goto(config.url, { waitUntil: "domcontentloaded" });
  await waitForZk(page, "$loginPanel $txtUserId", config.browser.timeoutMs);

  await page.evaluate(() => {
    document.querySelectorAll("input").forEach((input) => input.setAttribute("autocomplete", "off"));
  });

  await fillZk(page, "$loginPanel $txtUserId", loginConfig.user, config.browser.timeoutMs);
  await fillZk(page, "$loginPanel $txtPassword", loginConfig.password, config.browser.timeoutMs);
  await selectCombobox(page, "$loginPanel $lstLanguage", loginConfig.language);
  await setCheckbox(page, "$loginPanel $chkSelectRole", true);
  await clickZk(page, "$loginPanel $Ok");

  await waitForZk(page, "$rolePanel $lstClient", config.browser.timeoutMs);
  await selectRolePanelCombobox(page, "lstClient", loginConfig.client, config.browser.timeoutMs);
  if (!(await rolePanelInputHasValue(page, "lstRole", loginConfig.role))) {
    await waitForRolePanelFieldEnabled(page, "lstRole", config.browser.timeoutMs);
    await selectRolePanelCombobox(page, "lstRole", loginConfig.role, config.browser.timeoutMs);
  }

  if (loginConfig.organization) {
    await selectRolePanelCombobox(page, "lstOrganisation", loginConfig.organization, config.browser.timeoutMs);
  }

  if (loginConfig.warehouse) {
    await selectRolePanelCombobox(page, "lstWarehouse", loginConfig.warehouse, config.browser.timeoutMs);
  }

  await clickZk(page, "$rolePanel $Ok");
  await waitResponse(page, config.browser.timeoutMs);
  await page.locator('input[id$="globalSearchBox-real"]').waitFor({
    state: "visible",
    timeout: config.browser.timeoutMs
  });
  await page.waitForTimeout(config.browser.postLoginDelayMs);
}

async function selectRolePanelCombobox(page: Page, fieldId: string, value: string, timeoutMs: number): Promise<void> {
  const optionId = rolePanelOptionId(fieldId, value);

  await page.locator(`[id$="rolePanel_${fieldId}-btn"]`).first().click({ force: true });
  await page.waitForTimeout(250);

  const option = page.locator(`[id$="${optionId}"]`).first();
  await option.waitFor({ state: "attached", timeout: timeoutMs });
  const box = await option.boundingBox();

  if (box) {
    await page.mouse.click(box.x + 5, box.y + 5);
    await waitResponse(page, timeoutMs);
    if (await rolePanelInputHasValue(page, fieldId, value)) {
      return;
    }
  }

  await selectCombobox(page, `$rolePanel $${fieldId}`, value);
}

async function rolePanelInputHasValue(page: Page, fieldId: string, value: string): Promise<boolean> {
  const input = page.locator(`input[id$="rolePanel_${fieldId}-real"]`).first();
  return input
    .inputValue()
    .then((current) => current === value)
    .catch(() => false);
}

function rolePanelOptionId(fieldId: string, value: string): string {
  const normalized = value.replace(/[^A-Za-z0-9]/g, "_");
  return `rolePanel_${fieldId}_${normalized}`;
}

async function waitForRolePanelFieldEnabled(page: Page, fieldId: string, timeoutMs: number): Promise<void> {
  const startedAt = Date.now();
  const input = page.locator(`input[id$="rolePanel_${fieldId}-real"]`).first();

  while (Date.now() - startedAt < timeoutMs) {
    if (await input.isEnabled().catch(() => false)) {
      return;
    }
    await page.waitForTimeout(250);
  }

  throw new Error(`Timeout waiting for role panel field to be enabled: ${fieldId}`);
}

async function captureItem(
  page: Page,
  config: RunnerConfig,
  item: CatalogItem,
  metadata: {
    workerId?: string;
    loginMode?: "standard" | "system";
  } = {}
): Promise<ScreenshotResult> {
  const file = join(
    config.output.dir,
    screenshotFileName(item.name, item.type, config.output.systemName, config.output.version)
  );

  try {
    await closeActiveTab(page);
    await openItem(page, item.searchName, config.browser.timeoutMs);
    await captureContent(page, file);
    if (config.output.optimizeImages) {
      await optimizePng(file);
    }
    await closeActiveTab(page);
    return { item, ok: true, file };
  } catch (error) {
    const pageState = await readPageState(page).catch(() => undefined);
    const message = error instanceof Error ? error.message : String(error);
    return {
      item,
      ok: false,
      file,
      error: message,
      failureCategory: classifyFailure(message),
      workerId: metadata.workerId,
      loginMode: metadata.loginMode ?? item.loginMode ?? "standard",
      stage: "capture",
      pageState
    };
  }
}

async function readPageState(page: Page): Promise<PageState> {
  return page.evaluate(() => {
    const selectedTabs = [...document.querySelectorAll("#desktop_tabbox_tabs .z-tab-selected")].map((element) =>
      element.textContent?.trim()
    );
    const allTabs = [...document.querySelectorAll("#desktop_tabbox_tabs .z-tab")].map((element) =>
      element.textContent?.trim()
    );
    const globalSearch = (document.querySelector('input[id$="globalSearchBox-real"]') as HTMLInputElement | null)
      ?.value;
    const visibleDialogText = [...document.querySelectorAll<HTMLElement>(".z-window-modal, .z-messagebox-window")]
      .find((element) => element.offsetParent !== null)
      ?.innerText?.slice(0, 500);

    return {
      url: location.href,
      title: document.title,
      selectedTabs,
      allTabs,
      globalSearch,
      visibleDialogText,
      body: document.body.innerText.slice(0, 500)
    };
  });
}

async function openItem(page: Page, searchName: string, timeoutMs: number): Promise<void> {
  await searchGlobalMenu(page, searchName, timeoutMs);
  await waitResponse(page, timeoutMs);
  await acceptFindDialogIfPresent(page, timeoutMs);

  await page.waitForFunction(
    (name) => {
      return [...document.querySelectorAll("#desktop_tabbox_tabs .z-tab-selected")].some((element) => {
        const text = element.textContent ?? "";
        const normalize = (value: string) =>
          value
            .replace(/\*/g, "")
            .replace(/\.\.\.$/, "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
        const tabName = normalize(text);
        const expected = normalize(name);
        const isHomeTab = /^home(?:\s*\(\d+\))?$/.test(tabName);
        return (
          tabName.length > 0 &&
          !isHomeTab &&
          (tabName.includes(expected) ||
            expected.includes(tabName) ||
            expected.startsWith(tabName) ||
            tabName.startsWith(expected.slice(0, 20)))
        );
      });
    },
    searchName,
    { timeout: timeoutMs }
  );
}

async function searchGlobalMenu(page: Page, searchName: string, timeoutMs: number): Promise<void> {
  const searchInput = page.locator('input[id$="globalSearchBox-real"]').first();
  await searchInput.waitFor({ state: "visible", timeout: timeoutMs });
  await searchInput.click();
  await searchInput.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await searchInput.press("Delete");
  await page.keyboard.type(searchName);
  await waitResponse(page, timeoutMs);

  const result = page.locator(".global-search-tabpanel .z-listitem").filter({ hasText: searchName }).first();
  await result.waitFor({ state: "visible", timeout: timeoutMs }).catch((error: unknown) => {
    throw new Error(`No matching global search result for "${searchName}": ${error instanceof Error ? error.message : String(error)}`);
  });
  await searchInput.press("Enter");
}

async function acceptFindDialogIfPresent(page: Page, timeoutMs: number): Promise<void> {
  const okButton = page
    .locator(
      [
        'button[id*="findWindow"][id$="btnOk"]',
        'button[_zk_locator*="$findWindow"][_zk_locator*="$btnOk"]',
        '[id*="findWindow"] button.btn-ok',
        ".find-window button.btn-ok",
        ".z-window-modal button.btn-ok"
      ].join(", ")
    )
    .first();

  const startedAt = Date.now();
  const waitMs = Math.min(timeoutMs, 5000);

  while (Date.now() - startedAt < waitMs) {
    if ((await okButton.count()) > 0 && (await okButton.isVisible().catch(() => false))) {
      await okButton.click({ force: true });
      await waitResponse(page, timeoutMs);
      await page
        .locator('[id*="findWindow"], .find-window')
        .first()
        .waitFor({ state: "hidden", timeout: 3000 })
        .catch(() => undefined);
      return;
    }

    await page.waitForTimeout(250);
  }
}

async function applyCaptureStyles(page: Page): Promise<void> {
  await page
    .addStyleTag({
      content: `
        #desktop_tabbox_tabs li.z-tab:not(.z-tab-selected) { display: none !important; }
        #desktop_tabbox_tabs .z-tab-close { display: none !important; }
      `
    })
    .catch(() => undefined);
}

async function captureContent(page: Page, file: string): Promise<void> {
  const tabbox = page.locator("#desktop_tabbox");
  if ((await tabbox.count()) > 0 && (await tabbox.first().isVisible().catch(() => false))) {
    await tabbox.first().screenshot({ path: file });
    return;
  }
  await page.screenshot({ path: file, fullPage: false });
}

async function closeActiveTab(page: Page): Promise<void> {
  const closeButton = page.locator(activeDesktopTabCloseButton);
  if ((await closeButton.count()) > 0) {
    await page.locator(activeDesktopTab).hover().catch(() => undefined);
    await closeButton.click({ force: true });
    await waitResponse(page);
  }
}

async function setCheckbox(page: Page, selector: string, checked: boolean): Promise<void> {
  const element = await waitForZk(page, `${selector}~ input`);
  const isChecked = await element.isChecked().catch(() => checked);
  if (isChecked !== checked) {
    await element.click().catch(() => undefined);
  }
}
