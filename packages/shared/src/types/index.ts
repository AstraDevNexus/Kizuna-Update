export type PresenceStatus = "available" | "busy" | "studying" | "gaming" | "away" | "offline";
export type EventKind = "event" | "plan" | "birthday";
export type FocusMode = "studying" | "working" | "gaming" | "break";
export interface Focus { mode: FocusMode; startedAt: number; until?: number; label?: string }
export interface CalEvent {
  id: string; title: string; notes?: string; kind: EventKind;
  startsAt: number; endsAt?: number; allDay: boolean; yearly: boolean;
  /** minutes before the start; 0 = no reminder */
  remindBefore: number; createdBy: string;
}
export interface Activity { id: string; type: string; actorId: string; text: string; at: number; refId?: string }
export interface Memory {
  id: string; type: "photo" | "message"; caption?: string; imageUrl?: string; collectionId?: string;
  takenAt: number; createdBy: string; message?: { text: string; senderId: string; at: number };
}
export interface MemoryCollection { id: string; name: string; createdBy: string }
export type SpaceKind = "note" | "todo" | "link" | "file" | "idea";
export interface TodoItem { id: string; text: string; done: boolean; at: number }
export interface SpaceItem {
  id: string; kind: SpaceKind; title: string; body?: string; items?: TodoItem[]; url?: string;
  fileUrl?: string; name?: string; size?: number; mime?: string; createdBy: string; createdAt: number; updatedAt?: number;
}
export interface Capsule { id: string; title: string; to: string; unlockAt: number; createdBy: string; createdAt: number }
export interface CapsuleContent { body: string; imageUrl?: string }
export type Role = "owner" | "admin" | "member";
export type ThemeName = "midnight" | "violet" | "day";

export interface AvatarSpec {
  hair: string; skin: string; eyes: string; style: "short" | "long" | "bob" | "spiky"; bg: [string, string];
  /** custom profile picture (Cloudinary URL); when set it is shown instead of the drawn avatar */
  photo?: string;
}
export interface Member {
  id: string; name: string; status: PresenceStatus; customStatus?: string; focus?: Focus; lastSeen?: number; role?: Role; avatar: AvatarSpec;
}
export interface Attachment { kind: "image" | "file" | "art"; name: string; url?: string; size?: number; art?: "torii"; mime?: string; /** encrypted chats only: the file's decryption key; it exists only after the message was decrypted on this device */ key?: string }
export interface ReplyRef { id: string; senderId: string; text: string }
export interface Message {
  id: string; chatId: string; senderId: string; text: string; at: number;
  attachment?: Attachment; replyTo?: ReplyRef; edited?: boolean; deleted?: boolean; pending?: boolean; /** the send failed on this device: kept here so the text isn't lost, with Retry / Delete */ failed?: boolean; failReason?: string; reactions?: Record<string, string[]>; expiresAt?: number; kept?: boolean; keptBy?: string;
  /** end-to-end encrypted message: `locked` means this device couldn't read it (text then holds the reason) */
  encrypted?: boolean; locked?: boolean; /** internal: this document is an encrypted edit/reaction, not a message */ ev?: boolean; /** readable message sitting in a chat that is otherwise encrypted: it did not come through the app */ plainInEncrypted?: boolean; enc?: Record<string, string>; senderDeviceId?: number;
}
export interface Chat {
  id: string; kind: "group" | "direct"; title: string; description?: string;
  memberIds: string[]; peerId?: string; pinned?: boolean; unread: number;
  /** every member's unread counter and the time each last received this chat on a device (drives Sent / Delivered / Read ticks) */
  unreadBy?: Record<string, number>; deliveredAt?: Record<string, number>;
  lastMessage?: { id?: string; text: string; senderId: string; at: number; expiresAt?: number }; lastAt?: number;
  /** disappearing-messages timer in seconds; 0/undefined = off */
  disappearAfter?: number;
  /** group picture (Cloudinary URL) */
  photoUrl?: string;
  /** custom groups: the member who created (and manages) the group */
  ownerId?: string;
  /** the older shared chat that includes every member automatically */
  legacyAll?: boolean;
  /** pinned message ids (max 3), shared by everyone in the chat */
  pins?: string[];
  /** end-to-end encryption is on for this chat (new messages only; older ones stay as they were) */
  e2ee?: boolean;
}
