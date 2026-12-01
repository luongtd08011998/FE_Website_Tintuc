"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { signInWithCustomToken, signOut } from "firebase/auth";
import { getToken } from "firebase/messaging";
import {
  FIREBASE_VAPID_KEY,
  firebaseConfig,
  getFirebaseAuthClient,
  getFirebaseMessagingClient,
} from "@/lib/firebase";
import { adminChatService } from "@/services/chat";
import { useAuthStore } from "@/lib/store";

export interface FirebaseChatAuthState {
  isReady: boolean;
  isConnecting: boolean;
  uid: string | null;
  error: string | null;
  reconnect: () => Promise<void>;
}

// Singleton chia sẻ giữa Sidebar badge và trang Chat để không gọi xin token 2 lần
let sharedSignInPromise: Promise<string | null> | null = null;
let lastSignedStaffId: number | null = null;
let tokenExpiresAtMs = 0;

export function useFirebaseChatAuth(enabled = true): FirebaseChatAuthState {
  const { user, accessToken } = useAuthStore();
  const [isReady, setIsReady] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(
    async (force = false) => {
      if (!enabled || typeof window === "undefined") return;
      const effectiveJwt =
        accessToken ?? localStorage.getItem("accessToken");
      if (!effectiveJwt || !user?.id) {
        setIsReady(false);
        setUid(null);
        return;
      }

      const auth = getFirebaseAuthClient();
      const expectedUid = `staff_${user.id}`;
      const now = Date.now();

      if (
        !force &&
        auth.currentUser?.uid === expectedUid &&
        lastSignedStaffId === user.id &&
        now < tokenExpiresAtMs - 5 * 60 * 1000
      ) {
        setUid(expectedUid);
        setIsReady(true);
        setError(null);
        return;
      }

      setIsConnecting(true);
      setError(null);

      try {
        if (!sharedSignInPromise || force) {
          sharedSignInPromise = (async () => {
            const res = await adminChatService.getFirebaseToken();
            const tokenData = res.data?.data;
            if (!tokenData?.firebase_custom_token) {
              throw new Error("Không nhận được Firebase Custom Token");
            }
            const cred = await signInWithCustomToken(
              auth,
              tokenData.firebase_custom_token,
            );
            lastSignedStaffId = user.id;
            const ttlMs = (tokenData.expires_in_seconds ?? 3600) * 1000;
            tokenExpiresAtMs = Date.now() + ttlMs;
            return cred.user.uid;
          })().finally(() => {
            sharedSignInPromise = null;
          });
        }

        const resolvedUid = await sharedSignInPromise;
        setUid(resolvedUid);
        setIsReady(Boolean(resolvedUid));

        // Tự làm mới token trước khi hết hạn 5 phút
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = setTimeout(
          () => {
            void connect(true);
          },
          55 * 60 * 1000,
        );
      } catch (err: unknown) {
        // Nếu nhân viên thuộc phòng ban không có quyền CHAT (403), ẩn yên lặng ở Sidebar
        const status = (err as { response?: { status?: number } })?.response
          ?.status;
        if (status === 403) {
          setError("FORBIDDEN_CHAT");
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể kết nối máy chủ Chat thời gian thực",
          );
        }
        setIsReady(false);
      } finally {
        setIsConnecting(false);
      }
    },
    [accessToken, enabled, user?.id],
  );

  useEffect(() => {
    if (!user?.id && !accessToken) {
      lastSignedStaffId = null;
      tokenExpiresAtMs = 0;
      setIsReady(false);
      setUid(null);
      if (typeof window !== "undefined") {
        void signOut(getFirebaseAuthClient()).catch(() => {});
      }
      return;
    }

    void connect(false);

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, [connect, user?.id, accessToken]);

  return {
    isReady,
    isConnecting,
    uid,
    error,
    reconnect: () => connect(true),
  };
}

/**
 * Đăng ký tùy chọn Web Push FCM cho trình duyệt của nhân viên tổng đài (khi có VAPID key).
 */
export async function tryRegisterAdminWebPush(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  const vapidKey = FIREBASE_VAPID_KEY.trim();
  if (!vapidKey) return false;

  try {
    const perm =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (perm !== "granted") return false;

    const messaging = await getFirebaseMessagingClient();
    if (!messaging) return false;

    await navigator.serviceWorker.register(
      `/firebase-messaging-sw.js?apiKey=${encodeURIComponent(firebaseConfig.apiKey)}&appId=${encodeURIComponent(firebaseConfig.appId)}`,
    );
    const swReg = await navigator.serviceWorker.ready;

    const fcmToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });
    if (!fcmToken) return false;

    await adminChatService.registerWebDevice(fcmToken, "REGISTER");
    return true;
  } catch (err) {
    console.warn("[WebPush] Không thể đăng ký FCM Web Push:", err);
    return false;
  }
}
