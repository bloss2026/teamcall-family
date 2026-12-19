"use strict";

const CACHE_PREFIX = "teamcall-family-shell-";
const CACHE_NAME = CACHE_PREFIX + "v17";
const PUSH_URL = "./";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];
const SHELL_URLS = new Set(
  APP_SHELL.map(path => new URL(path, self.registration.scope).href)
);
const INDEX_URL = new URL("./index.html", self.registration.scope).href;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {}

  const title = payload.title || "Neue TeamCall-Nachricht";
  const options = {
    body: payload.body || "Du hast eine neue Nachricht.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.tag || "teamcall-message",
    data: { url: payload.url || PUSH_URL }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || PUSH_URL, self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(windowClients => {
      const existing = windowClients.find(client => client.url.startsWith(self.location.origin));
      if (existing) {
        return existing.focus().then(client => client?.navigate(targetUrl));
      }
      return clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const requestUrl = new URL(request.url);

  if (request.method !== "GET" || requestUrl.origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            try {
              const cache = await caches.open(CACHE_NAME);
              await cache.put(INDEX_URL, response.clone());
            } catch (error) {
              console.error("App-Shell konnte nicht aktualisiert werden:", error);
            }
          }
          return response;
        } catch (error) {
          const cachedPage = await caches.match(INDEX_URL);
          if (cachedPage) return cachedPage;

          return new Response(
            "<!doctype html><html lang=\"de\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>TeamCall Family</title><body style=\"font:16px sans-serif;background:#fff8f1;color:#393342;padding:2rem\"><h1>TeamCall Family</h1><p>Diese App benötigt beim ersten Öffnen eine Internetverbindung. Bitte verbinde dich und lade die Seite erneut.</p></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
      })()
    );
    return;
  }

  if (!SHELL_URLS.has(request.url)) return;

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          } catch (error) {
            console.error("PWA-App-Shell-Datei konnte nicht gespeichert werden:", error);
          }
        }
        return response;
      } catch (error) {
        const cachedFile = await caches.match(request);
        return cachedFile || Response.error();
      }
    })()
  );
});
