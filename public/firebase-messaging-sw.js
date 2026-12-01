/* eslint-disable no-undef */
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js");

const params = new URLSearchParams(self.location.search);

firebase.initializeApp({
  apiKey: params.get("apiKey") || "AIzaSyBdLPbpkNkuFYztAHvgvB6pa_Abd99Be_Q",
  authDomain: params.get("authDomain") || "cskh-33ee2.firebaseapp.com",
  projectId: params.get("projectId") || "cskh-33ee2",
  storageBucket: params.get("storageBucket") || "cskh-33ee2.firebasestorage.app",
  messagingSenderId: params.get("messagingSenderId") || "550167229261",
  appId: params.get("appId") || "1:550167229261:web:f647e28228cb1f85e07d04",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const customerCode = data.customer_code || "";
  const title =
    notification.title ||
    (customerCode
      ? `Tin nhắn mới từ KH ${customerCode}`
      : "Tin nhắn CSKH mới");
  const body = notification.body || "Nhấn để mở màn hình hỗ trợ trực tuyến";

  self.registration.showNotification(title, {
    body,
    icon: "/logocty1.jpg",
    tag: customerCode ? `cskh_chat_${customerCode}` : "cskh_chat",
    data: {
      customerCode,
      url: customerCode
        ? `/dashboard/chat?customerCode=${encodeURIComponent(customerCode)}`
        : "/dashboard/chat",
    },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) ||
    "/dashboard/chat";

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes("/dashboard") && "focus" in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
