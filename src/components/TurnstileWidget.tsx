import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || "0x4AAAAAAGj_tbsIVn0X4FvA";

const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "timeout-callback"?: () => void;
  "error-callback"?: (errorCode?: unknown) => void;
}

interface TurnstileApi {
  render: (container: string | HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileLoadPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileApi(): Promise<TurnstileApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Turnstile requires a browser environment"));
  }
  if (window.turnstile?.render) {
    return Promise.resolve(window.turnstile);
  }
  if (turnstileLoadPromise) {
    return turnstileLoadPromise;
  }

  turnstileLoadPromise = new Promise<TurnstileApi>((resolve, reject) => {
    let existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]',
    );
    if (existing?.dataset.turnstileError === "true") {
      existing.remove();
      existing = null;
    }

    const script = existing ?? document.createElement("script");
    let settled = false;

    const cleanup = () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
      window.clearTimeout(timer);
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      turnstileLoadPromise = null;
      reject(new Error(message));
    };

    const succeed = (api: TurnstileApi) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(api);
    };

    const onLoad = () => {
      if (window.turnstile?.render) {
        succeed(window.turnstile);
      } else {
        fail("Turnstile API did not initialize");
      }
    };

    const onError = () => {
      script.dataset.turnstileError = "true";
      fail("Failed to load Turnstile script");
    };

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);

    const timer = window.setTimeout(() => {
      if (window.turnstile?.render) {
        succeed(window.turnstile);
      } else {
        fail("Turnstile script load timed out");
      }
    }, 15_000);

    if (!existing) {
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    } else if (window.turnstile?.render) {
      succeed(window.turnstile);
    }
  });

  return turnstileLoadPromise;
}

export interface TurnstileWidgetHandle {
  reset: () => void;
}

interface TurnstileWidgetProps {
  action: string;
  onTokenChange: (token: string | null) => void;
  onError?: (message: string | null) => void;
  theme?: "light" | "dark" | "auto";
}

/** Explicit-render Cloudflare Turnstile widget keeping one widget ID per surface. */
export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(function TurnstileWidget(
  { action, onTokenChange, onError, theme = "auto" },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const onErrorRef = useRef(onError);

  onTokenChangeRef.current = onTokenChange;
  onErrorRef.current = onError;

  useImperativeHandle(ref, () => ({
    reset() {
      onTokenChangeRef.current(null);
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    },
  }), []);

  useEffect(() => {
    let cancelled = false;

    void loadTurnstileApi()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        const widgetId = api.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme,
          callback: (token) => {
            onErrorRef.current?.(null);
            onTokenChangeRef.current(token);
          },
          "expired-callback": () => {
            onTokenChangeRef.current(null);
          },
          "timeout-callback": () => {
            onTokenChangeRef.current(null);
          },
          "error-callback": () => {
            onTokenChangeRef.current(null);
            onErrorRef.current?.("人机验证加载异常，请重试");
          },
        });
        widgetIdRef.current = widgetId;
      })
      .catch(() => {
        if (!cancelled) {
          onTokenChangeRef.current(null);
          onErrorRef.current?.("人机验证脚本加载失败，请检查网络或刷新重试");
        }
      });

    return () => {
      cancelled = true;
      onTokenChangeRef.current(null);
      const currentId = widgetIdRef.current;
      widgetIdRef.current = null;
      if (currentId !== null) {
        window.turnstile?.remove(currentId);
      }
    };
  }, [action, theme]);

  return <div ref={containerRef} className="min-h-[65px] flex items-center justify-center" />;
});
