"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  deleteOfflineDraft,
  listOfflineDraftsForUser,
} from "@/lib/pwa/offline-drafts";
import { createTransactionAction } from "@/features/transactions/actions";
import { executeTransferAction } from "@/features/accounts/actions";

export function PwaRegistrar({ userId }: { userId: string }) {
  const syncOfflineDrafts = React.useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.onLine) return;
    try {
      const drafts = await listOfflineDraftsForUser(userId);
      if (drafts.length === 0) return;

      let synced = 0;
      for (const draft of drafts) {
        if (draft.mode === "transfer") {
          const res = await executeTransferAction({
            ...draft.payload,
            idempotency_key: draft.idempotencyKey,
          });
          if (res.ok) {
            await deleteOfflineDraft(draft.id);
            synced += 1;
          }
        } else {
          const res = await createTransactionAction({
            ...draft.payload,
            idempotency_key: draft.idempotencyKey,
          });
          if (res.ok) {
            await deleteOfflineDraft(draft.id);
            synced += 1;
          }
        }
      }

      if (synced > 0) {
        toast.success(`${synced} çevrimdışı işlem taslağı senkronize edildi.`);
      }
    } catch {
      // Çevrimdışı senkronizasyon bir sonraki çevrimiçi olayda tekrar denenir.
    }
  }, [userId]);

  React.useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Geliştirme ortamında veya desteklemeyen tarayıcıda sessiz geç
        });
    }

    syncOfflineDrafts();
    window.addEventListener("online", syncOfflineDrafts);
    return () => window.removeEventListener("online", syncOfflineDrafts);
  }, [syncOfflineDrafts]);

  return null;
}
