import { emitTo, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

import type { CatalogCursedItem, CatalogGhost, Settings } from "../domain/types";

export const NATIVE_WINDOW_REQUEST_EVENT = "native-window-request";

export type NativeWindowKind = "ghost" | "cursed-item" | "prestige" | "settings";

export type NativeWindowRoute =
  | { kind: "ghost"; slug: string; opacity: number }
  | { kind: "cursed-item"; slug: string; opacity: number }
  | { kind: "prestige"; opacity: number }
  | { kind: "settings"; opacity: number };

type NativeWindowRequest =
  | { kind: "cursed-item"; slug: string; opacity: number }
  | { kind: "settings"; opacity: number };

const isTauriRuntime = () => "__TAURI_INTERNALS__" in window;

const sanitizeLabelPart = (value: string) => value.replace(/[^a-zA-Z0-9-_:]/g, "-");

const routeToUrl = (route: NativeWindowRoute) => {
  const params = new URLSearchParams({
    window: route.kind,
    opacity: String(route.opacity),
  });

  if ("slug" in route) {
    params.set("slug", route.slug);
  }

  return `/?${params.toString()}`;
};

const waitForWindowCreation = (windowRef: WebviewWindow) =>
  new Promise<boolean>((resolve) => {
    let settled = false;
    const settle = (value: boolean) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };

    void windowRef.once("tauri://created", () => settle(true));
    void windowRef.once("tauri://error", () => settle(false));
    window.setTimeout(() => settle(true), 500);
  });

const createWindow = async (
  label: string,
  route: NativeWindowRoute,
  title: string,
  width: number,
  height: number,
) => {
  const windowRef = new WebviewWindow(label, {
    url: routeToUrl(route),
    title,
    width,
    height,
    minWidth: Math.min(width, 420),
    minHeight: Math.min(height, 320),
    center: true,
    focus: true,
    parent: "main",
    alwaysOnTop: true,
    resizable: true,
  });

  return waitForWindowCreation(windowRef);
};

const focusExistingWindow = async (
  label: string,
  request?: NativeWindowRequest,
) => {
  const existing = await WebviewWindow.getByLabel(label);
  if (existing === null) {
    return false;
  }

  if (request !== undefined) {
    await emitTo(label, NATIVE_WINDOW_REQUEST_EVENT, request);
  }

  await existing.setAlwaysOnTop(true);
  await existing.show();
  await existing.setFocus();
  return true;
};

export const openGhostWindow = async (
  ghost: CatalogGhost,
  settings: Settings,
): Promise<boolean> => {
  if (!isTauriRuntime()) {
    return false;
  }

  const route: NativeWindowRoute = {
    kind: "ghost",
    slug: ghost.slug,
    opacity: settings.ghosts_window_alpha,
  };
  const label = `ghost-detail-${sanitizeLabelPart(ghost.slug)}-${Date.now()}`;
  return createWindow(label, route, ghost.title, 780, 760);
};

export const openCursedItemWindow = async (
  item: CatalogCursedItem,
  settings: Settings,
): Promise<boolean> => {
  if (!isTauriRuntime()) {
    return false;
  }

  const label = "cursed-item-detail";
  const route: NativeWindowRoute = {
    kind: "cursed-item",
    slug: item.slug,
    opacity: settings.cursed_items_window_alpha,
  };
  const request: NativeWindowRequest = {
    kind: "cursed-item",
    slug: item.slug,
    opacity: settings.cursed_items_window_alpha,
  };

  if (await focusExistingWindow(label, request)) {
    return true;
  }

  return createWindow(label, route, item.title, 960, 700);
};

export const openPrestigeWindow = async (): Promise<boolean> => {
  if (!isTauriRuntime()) {
    return false;
  }

  const label = "prestige-calculator";
  if (await focusExistingWindow(label)) {
    return true;
  }

  return createWindow(
    label,
    { kind: "prestige", opacity: 1 },
    "Prestige Calculator",
    560,
    360,
  );
};

export const openSettingsWindow = async (settings: Settings): Promise<boolean> => {
  if (!isTauriRuntime()) {
    return false;
  }

  const label = "settings";
  const request: NativeWindowRequest = {
    kind: "settings",
    opacity: settings.ghosts_window_alpha,
  };

  if (await focusExistingWindow(label, request)) {
    return true;
  }

  return createWindow(
    label,
    { kind: "settings", opacity: settings.ghosts_window_alpha },
    "Settings",
    760,
    640,
  );
};

export const closeCurrentNativeWindow = async () => {
  try {
    await WebviewWindow.getCurrent().close();
  } catch {
    window.close();
  }
};

export const getNativeWindowRoute = (): NativeWindowRoute | null => {
  const params = new URLSearchParams(window.location.search);
  const kind = params.get("window") as NativeWindowKind | null;
  const slug = params.get("slug") ?? "";
  const rawOpacity = Number(params.get("opacity"));
  const opacity = Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0.2, rawOpacity)) : 1;

  if (kind === "ghost" && slug !== "") {
    return { kind, slug, opacity };
  }

  if (kind === "cursed-item" && slug !== "") {
    return { kind, slug, opacity };
  }

  if (kind === "prestige" || kind === "settings") {
    return { kind, opacity };
  }

  return null;
};

export const subscribeNativeWindowRequests = (
  handler: (route: NativeWindowRoute) => void,
): Promise<UnlistenFn> =>
  listen<NativeWindowRequest>(NATIVE_WINDOW_REQUEST_EVENT, (event) => {
    const payload = event.payload;
    if (payload.kind === "cursed-item") {
      handler({
        kind: "cursed-item",
        slug: payload.slug,
        opacity: payload.opacity,
      });
      return;
    }

    handler({ kind: "settings", opacity: payload.opacity });
  });
