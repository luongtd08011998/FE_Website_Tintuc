"use client";

import { useEffect, useRef, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseFirestoreClient } from "@/lib/firebase";
import { useFirebaseChatAuth } from "@/hooks/useFirebaseChatAuth";

/**
 * Lắng nghe số lượng luồng hội thoại đang có tin nhắn chưa đọc từ khách hàng (`unread_admin_count > 0`).
 * Quy mô ~7.500 KH (chỉ chat khi sự cố): tại một thời điểm chỉ có vài hội thoại chưa đọc,
 * truy vấn `where("unread_admin_count", ">", 0)` tốn cực ít lượt read trên gói Spark Free Tier.
 */
export function useAdminUnreadChatCount() {
  const { isReady } = useFirebaseChatAuth(true);
  const [unreadConversationsCount, setUnreadConversationsCount] = useState(0);
  const [totalUnreadMessagesCount, setTotalUnreadMessagesCount] = useState(0);
  const prevTotalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isReady || typeof window === "undefined") {
      setUnreadConversationsCount(0);
      setTotalUnreadMessagesCount(0);
      prevTotalRef.current = null;
      return;
    }

    const db = getFirebaseFirestoreClient();
    const q = query(
      collection(db, "conversations"),
      where("unread_admin_count", ">", 0),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        let convCount = 0;
        let msgSum = 0;
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const c = Number(data.unread_admin_count ?? 0);
          if (c > 0) {
            convCount += 1;
            msgSum += c;
          }
        });

        // Phát âm báo nhẹ (Web Audio API) khi có tin nhắn mới tăng thêm lúc đang mở tab khác
        if (
          prevTotalRef.current !== null &&
          msgSum > prevTotalRef.current &&
          !window.location.pathname.startsWith("/dashboard/chat")
        ) {
          playSubtleNotificationChime();
        }
        prevTotalRef.current = msgSum;

        setUnreadConversationsCount(convCount);
        setTotalUnreadMessagesCount(msgSum);
      },
      () => {
        // Bỏ qua lỗi listener nếu user logout hoặc không có quyền CHAT
      },
    );

    return () => {
      unsubscribe();
    };
  }, [isReady]);

  return {
    unreadConversationsCount,
    totalUnreadMessagesCount,
  };
}

function playSubtleNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Trình duyệt chưa có user gesture cho AudioContext -> bỏ qua an toàn
  }
}
