// Demo data — used only when Firebase isn't configured.
import type { Chat, Member, Message } from "../types";

export const ME = "rohan";
const h = (m: number) => { const d = new Date(); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.getTime(); };

export const demoMembers: Member[] = [
  { id: "rohan", name: "Rohan", role: "owner", status: "gaming", avatar: { hair: "#16132b", skin: "#f6d9c4", eyes: "#7c5cff", style: "spiky", bg: ["#3b2f7a", "#1c1546"] } },
  { id: "maya", name: "Maya", role: "admin", status: "studying", focus: { mode: "studying", startedAt: Date.now() - 20 * 60_000, label: "Physics revision" }, avatar: { hair: "#3a2430", skin: "#f8dccb", eyes: "#8b5a6b", style: "long", bg: ["#a35a8f", "#4a2a6e"] } },
  { id: "zen", name: "Zen", status: "away", avatar: { hair: "#cfc6f2", skin: "#fbe6d8", eyes: "#7a62d6", style: "bob", bg: ["#6b5cc2", "#2a2160"] } },
  { id: "kai", name: "Kai", status: "available", avatar: { hair: "#b4623a", skin: "#f3d0b8", eyes: "#6a4a2a", style: "short", bg: ["#c07a5a", "#3d2a63"] } },
];

export const demoChats: Chat[] = [
  { id: "squad", kind: "group", title: "Our Squad", description: "A private space for our little world ♡", memberIds: ["rohan", "maya", "zen", "kai"], unread: 2 },
  { id: "dm-maya", kind: "direct", title: "Maya", memberIds: ["rohan", "maya"], peerId: "maya", unread: 1 },
  { id: "dm-kai", kind: "direct", title: "Kai", memberIds: ["rohan", "kai"], peerId: "kai", unread: 0 },
  { id: "dm-zen", kind: "direct", title: "Zen", memberIds: ["rohan", "zen"], peerId: "zen", unread: 0 },
];

export const demoMessages: Message[] = [
  { id: "m1", chatId: "squad", senderId: "maya", text: "This weekend?", at: h(21 * 60 + 12) },
  { id: "m2", chatId: "squad", senderId: "kai", text: "Let's plan the weekend! 🌸", at: h(21 * 60 + 15) },
  { id: "m3", chatId: "squad", senderId: "rohan", text: "", at: h(21 * 60 + 17), attachment: { kind: "art", name: "torii", art: "torii" } },
  { id: "m4", chatId: "squad", senderId: "rohan", text: "Looks perfect! 👌", at: h(21 * 60 + 42) },
  { id: "d1", chatId: "dm-maya", senderId: "maya", text: "This looks amazing! ✨", at: h(20 * 60 + 20) },
  { id: "d2", chatId: "dm-kai", senderId: "kai", text: "On my way!", at: h(19 * 60 + 15) },
  { id: "d3", chatId: "dm-zen", senderId: "zen", text: "Sounds good 👍", at: h(18 * 60 + 50) },
];
