export interface AssistantInput {
  prompt: string;
  transferConsent: boolean;
}
export interface AssistantReply {
  text: string;
  provider: "openai" | "anthropic";
  model: string;
}
export interface AssistantAIProvider {
  reply(input: AssistantInput): Promise<AssistantReply>;
}
