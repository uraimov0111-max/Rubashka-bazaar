export type Mode = "FACE_ONLY" | "FULL_BODY" | "NO_PHOTO";
export const defaultMode: Mode = "FACE_ONLY";
export interface BodyProfile {
  heightCm: number;
  weightKg?: number;
  build: string;
  topSize: string;
  bottomSize: string;
  fit: string;
  chestCm?: number;
  waistCm?: number;
  hipCm?: number;
}
export type AvatarInput = { profile: BodyProfile } & (
  | { mode: "NO_PHOTO"; modelId: string }
  | {
      mode: "FACE_ONLY" | "FULL_BODY";
      privateImageId: string;
      consentId: string;
    }
);
export interface TryOnInput {
  avatarId: string;
  garmentId: string;
  consentId: string;
}
export interface AIJobResult {
  jobId: string;
}
export type AIJobStatus =
  | { state: "queued" | "processing" | "failed" }
  | { state: "completed"; privateResultId: string };
export interface FashionAIProvider {
  generateAvatar(input: AvatarInput): Promise<AIJobResult>;
  virtualTryOn(input: TryOnInput): Promise<AIJobResult>;
  getJobStatus(jobId: string): Promise<AIJobStatus>;
}
