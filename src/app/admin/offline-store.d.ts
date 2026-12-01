export {};

declare global {
  interface RevantOfflinePendingSuspension {
    id: string;
    userId: string;
    suspended: boolean;
    expectedSuspended: boolean;
    reason: string;
    createdAt: string;
  }
  interface RevantOfflineCampaign {
    id: string;
    title: string;
    body: string | null;
    notification_type: string;
    audience: string;
    status: string;
    recipient_count: number;
    created_at: string;
    image_url: string | null;
    accent_color: string | null;
  }
  interface RevantOfflineStoreAPI {
    createVault(passphrase: string): Promise<boolean>;
    unlockVault(passphrase: string): Promise<boolean>;
    lockVault(): void;
    hasVault(): Promise<boolean>;
    isUnlocked(): boolean;
    saveNews(items: RevantOfflineCampaign[]): Promise<boolean>;
    getNews(): RevantOfflineCampaign[];
    enqueueSuspension(input: { userId: string; suspended: boolean; expectedSuspended: boolean; reason: string }): Promise<RevantOfflinePendingSuspension>;
    getPendingSuspensions(): RevantOfflinePendingSuspension[];
    removePendingSuspensions(ids: string[]): Promise<void>;
  }
  interface Window { RevantOfflineStore?: RevantOfflineStoreAPI }
}
