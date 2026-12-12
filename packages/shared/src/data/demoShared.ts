// DEMO SEED DATA for Memories / Shared Space / Time Capsules (demo mode only).
import type { Capsule, CapsuleContent, Memory, MemoryCollection, SpaceItem } from "../types";

/** Soft procedural "photo" (SVG data URL) so the demo scrapbook has something to show. */
export function demoPhoto(a: string, b: string, c: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='400' height='300' fill='url(#g)'/><circle cx='300' cy='70' r='34' fill='#fdf4ff' opacity='.9'/><path d='M0 220 L90 150 L170 210 L260 130 L400 230 L400 300 L0 300Z' fill='${c}' opacity='.85'/><circle cx='70' cy='60' r='38' fill='#c58cf5' opacity='.8'/><circle cx='110' cy='85' r='26' fill='#a66be0' opacity='.8'/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
const day = 86_400_000;
const ago = (d: number) => Date.now() - d * day;

export const demoMemories = (): Memory[] => [
  { id: "mem1", type: "photo", caption: "Hanami at the river 🌸", imageUrl: demoPhoto("#5b3aa8", "#e8789a", "#43297f"), collectionId: "col1", takenAt: ago(9), createdBy: "maya" },
  { id: "mem2", type: "photo", caption: "Lantern night", imageUrl: demoPhoto("#1c1546", "#7c4dc4", "#2a1f66"), collectionId: "col1", takenAt: ago(10), createdBy: "rohan" },
  { id: "mem3", type: "message", message: { text: "Best weekend ever, let's do it again next year!", senderId: "kai", at: ago(40) }, takenAt: ago(40), createdBy: "kai" },
  { id: "mem4", type: "photo", caption: "Study marathon ☕", imageUrl: demoPhoto("#2c2466", "#8a4fc4", "#1d1650"), takenAt: ago(75), createdBy: "zen" },
];
export const demoCollections = (): MemoryCollection[] => [{ id: "col1", name: "Sakura trip", createdBy: "maya" }];

export const demoSpace = (): SpaceItem[] => [
  { id: "sp1", kind: "note", title: "Trip plan", body: "Friday: train at 7:30\nSaturday: temple + lantern walk\nSunday: slow morning, ramen", createdBy: "maya", createdAt: ago(3) },
  { id: "sp2", kind: "todo", title: "Packing list", items: [
    { id: "i1", text: "Power bank", done: true, at: 1 }, { id: "i2", text: "Rain jackets", done: false, at: 2 }, { id: "i3", text: "Camera", done: false, at: 3 }], createdBy: "rohan", createdAt: ago(2) },
  { id: "sp3", kind: "link", title: "Lantern festival info", url: "https://www.japan.travel/en/", createdBy: "zen", createdAt: ago(5) },
  { id: "sp4", kind: "idea", title: "Karaoke night?", body: "Book a room for 4 on the last day", createdBy: "kai", createdAt: ago(1) },
];

export const demoCapsules = (): { capsules: Capsule[]; contents: Record<string, CapsuleContent> } => ({
  capsules: [
    { id: "cap1", title: "Read me when exams are over", to: "everyone", unlockAt: ago(-90), createdBy: "maya", createdAt: ago(20) },
    { id: "cap2", title: "A little hello from last month", to: "everyone", unlockAt: ago(1), createdBy: "zen", createdAt: ago(30) },
  ],
  contents: {
    cap1: { body: "You did it. Whatever the results say — I’m proud of every one of us. 💜" },
    cap2: { body: "Hope this finds you well. Remember: snacks first, stress later. 🍙" },
  },
});
