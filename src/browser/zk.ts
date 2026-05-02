import type { ElementHandle, Page } from "@playwright/test";

export async function zkJq(page: Page, selector: string): Promise<ElementHandle<HTMLElement> | null> {
  const handle = await page.evaluateHandle((value) => {
    const win = window as unknown as {
      jq?: (selector: string) => { get: () => HTMLElement[] };
      zk?: (selector: string) => {
        $: () => {
          $n?: (subName?: string) => HTMLElement | null;
        } | null;
      };
    };

    const widgetElement = win.zk?.(value).$()?.$n?.();
    if (widgetElement) {
      return widgetElement;
    }

    const jq = win.jq;
    const jqElement = jq?.(value).get()[0];
    if (jqElement) {
      return jqElement;
    }

    const widgetIds = [...value.matchAll(/\$([A-Za-z0-9_]+)/g)].map((match) => match[1]);
    if (widgetIds.length === 0) {
      return null;
    }

    const suffix = widgetIds.join("_");
    const elementsWithId = [...document.querySelectorAll<HTMLElement>("[id]")];

    if (value.includes("~ input")) {
      return (
        elementsWithId.find((element) => element.id.endsWith(`${suffix}-real`)) ??
        elementsWithId.find((element) => element.id.endsWith(suffix))?.querySelector("input") ??
        null
      );
    }

    return elementsWithId.find((element) => element.id.endsWith(suffix)) ?? null;
  }, selector).catch(() => null);

  if (!handle) {
    return null;
  }

  const element = handle.asElement() as ElementHandle<HTMLElement> | null;
  return element;
}

export async function clickZk(page: Page, selector: string): Promise<void> {
  const element = await waitForZk(page, selector);
  await element.click();
}

export async function fillZk(page: Page, selector: string, value: string, timeoutMs = 30000): Promise<void> {
  const element = await waitForZk(page, selector, timeoutMs, { editable: true });
  await element.click().catch(() => undefined);
  await element.fill(value);
}

export async function waitForZk(
  page: Page,
  selector: string,
  timeoutMs = 30000,
  options: { editable?: boolean } = {}
): Promise<ElementHandle<HTMLElement>> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const element = await zkJq(page, selector);
    if (element) {
      const visible = await element.isVisible().catch(() => false);
      const enabled = !options.editable || (await element.isEnabled().catch(() => false));
      const editable = !options.editable || (await isEditableElement(element));
      if (visible && enabled && editable) {
        return element;
      }
    }
    await page.waitForTimeout(250);
  }
  const state = options.editable ? "editable ZK selector" : "ZK selector";
  throw new Error(`Timeout waiting for ${state}: ${selector}`);
}

async function isEditableElement(element: ElementHandle<HTMLElement>): Promise<boolean> {
  return element.evaluate((node) => {
    const input = node instanceof HTMLInputElement ? node : node.querySelector("input");
    if (!input) {
      return true;
    }
    return !input.disabled && !input.readOnly;
  }).catch(() => false);
}

export async function waitResponse(page: Page, timeoutMs = 5000): Promise<void> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const busy = await page
      .evaluate(() => {
        const win = window as unknown as {
          zAu?: { processing: () => boolean };
          jq?: { timers?: unknown[] };
        };
        return Boolean(win.zAu?.processing?.()) || Boolean(win.jq?.timers?.length);
      })
      .catch(() => false);

    if (!busy) {
      await page.waitForTimeout(500);
      return;
    }

    await page.waitForTimeout(250);
  }
}

export async function selectCombobox(page: Page, selector: string, value: string): Promise<void> {
  const element = await waitForZk(page, selector);
  const realInput = await getRealInput(page, element);
  const target = realInput ?? element;

  await target.click().catch(() => undefined);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await page.keyboard.press("Delete");
  await waitResponse(page);
  await page.keyboard.type(value);
  await waitResponse(page);

  if (await clickExactComboboxOption(page, element, value)) {
    await waitResponse(page);
    return;
  }

  await page.keyboard.press("Enter");
  await waitResponse(page);
}

async function clickExactComboboxOption(
  page: Page,
  element: ElementHandle<HTMLElement>,
  value: string
): Promise<boolean> {
  const id = await element.getAttribute("id").catch(() => null);
  if (!id) {
    return false;
  }

  return page
    .evaluate(
      ({ comboboxId, label }) => {
        const candidates = [...document.querySelectorAll<HTMLElement>(`[id^="${comboboxId}_"]`)];
        const exact = candidates.find((candidate) => candidate.textContent?.trim() === label);
        if (exact) {
          exact.click();
          return true;
        }

        const normalized = label.replace(/[^A-Za-z0-9]/g, "_");
        const byId = candidates.find((candidate) => candidate.id.endsWith(`_${normalized}`));
        if (byId) {
          byId.click();
          return true;
        }

        return false;
      },
      { comboboxId: id, label: value }
    )
    .catch(() => false);
}

async function getRealInput(
  page: Page,
  element: ElementHandle<HTMLElement>
): Promise<ElementHandle<HTMLElement> | null> {
  const id = await element.getAttribute("id").catch(() => null);
  if (!id) {
    return null;
  }

  const handle = await page.evaluateHandle((value) => {
    return document.getElementById(`${value}-real`);
  }, id).catch(() => null);

  if (!handle) {
    return null;
  }

  return handle.asElement() as ElementHandle<HTMLElement> | null;
}
