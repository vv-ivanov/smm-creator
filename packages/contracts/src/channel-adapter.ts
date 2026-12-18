export type ChannelAdapterResult =
  | { status: "published"; externalId: string; permalink?: string }
  | { status: "rejected"; safeError: string; connectionAction?: string }
  | { status: "retry_later"; afterSec?: number; safeError: string }
  | { status: "unknown"; safeError: string }
  | { status: "unavailable"; reason: string };

export interface TelegramMembership {
  isAdministrator: boolean;
  canPostMessages: boolean;
}

export interface ChannelAdapter {
  publish(input: { body: string; organizationId: string; channelId: string }): Promise<ChannelAdapterResult>;
}
