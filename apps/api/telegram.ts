export interface VerifiedTelegramIdentity {
  provider: "telegram";
  subject: string;
  authenticatedAt: Date;
}
export interface TelegramVerifier {
  verifyInitData(
    signedData: string,
    maxAgeSeconds: number,
  ): Promise<VerifiedTelegramIdentity>;
}
export interface AccountLinkChallenge {
  userId: string;
  sessionId: string;
  nonceDigest: string;
  expiresAt: Date;
}
// Stage 4: consume challenge exactly once after recent phone verification and
// Telegram signature/freshness verification; enforce unique(provider,subject).
// A display name or phone supplied by the client cannot authorize linking.
