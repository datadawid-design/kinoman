/* Persistent storage adapter (browser localStorage). The Perplexity preview build swaps this file for an in-memory version. */
window.KStore = {
  get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  persistent: true,
};
(function () { try { var s = JSON.parse(KStore.get("kinoman.v1") || "{}").prefs || {}; var d = s.theme === "dark" || ((!s.theme || s.theme === "auto") && matchMedia("(prefers-color-scheme: dark)").matches); document.documentElement.dataset.theme = d ? "dark" : "light"; } catch (e) {} })();
