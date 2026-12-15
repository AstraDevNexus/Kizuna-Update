/** Bump TERMS_VERSION when the text changes materially (the version a person accepted is saved with their profile). */
export const TERMS_VERSION = 1;
export const TERMS_UPDATED = "December 2026";

export interface LegalSection { title: string; body: string[] }

export const TERMS: LegalSection[] = [
  { title: "1. What Kizuna is", body: [
    "Kizuna is a private messaging app for a small group of people. It is not a public service: you can only join if the owner invited your email address.",
    "The person who runs this Kizuna (the “owner”) decides who is invited and can remove accounts. These terms are between you and the owner.",
  ] },
  { title: "2. Your account", body: [
    "Use the email address you were invited with and confirm it from the link we send. Keep your password private. You are responsible for what happens under your account.",
    "Give accurate information, keep to one account, and do not pretend to be someone else. If you think your account was accessed by someone else, change your password and tell the owner.",
  ] },
  { title: "3. Respect each other", body: [
    "Do not use Kizuna to harass, threaten or abuse anyone, to share illegal content, to spread malware or spam, or to share another person’s private information or images without their permission.",
    "Do not try to break, probe or bypass the app’s security, or to read other people’s messages or accounts.",
    "The owner may remove content or accounts that break these terms.",
  ] },
  { title: "4. Your messages and files", body: [
    "What you write and share stays yours. By using Kizuna you allow it to be stored and shown to the people you send it to, which is how a messaging app works.",
    "Disappearing messages are deleted from Kizuna after their timer. People you sent them to may already have copied, screenshotted or saved them, and we cannot undo that.",
    "Only share things you are allowed to share.",
  ] },
  { title: "5. Privacy: what is collected and where it lives", body: [
    "Kizuna stores your email address, username, avatar, online status, your messages and attachments, calendar and shared-space items you create, your notification settings, and the push tokens of your devices.",
    "Data is stored with Google Firebase (sign-in, database, presence and push notifications). Images and files you upload are stored with Cloudinary. Both are third-party services with their own privacy practices.",
    "Your custom fonts, notification sounds and some display choices stay on your own device and are not uploaded.",
    "Notification previews are generic by default. You can change this in Settings → Notifications.",
    "We do not sell your data or show advertising.",
  ] },
  { title: "6. Encrypted chats (early preview)", body: [
    "Kizuna includes an early preview of encrypted chats. In a chat where it is switched on, message text and attachments are encrypted on your devices and your private keys stay on your devices.",
    "This feature has not been independently reviewed. Do not rely on it for highly sensitive information. Details such as who talks to whom, when, and the size of messages are still visible to the service.",
    "If you lose all your devices and have no key backup, old encrypted messages cannot be recovered by anyone.",
  ] },
  { title: "7. Keeping and deleting data", body: [
    "To close your account or ask for your data to be removed, contact the owner. Messages also follow any disappearing-message timer set on the chat.",
    "Copies may remain in backups of the underlying services for a limited time.",
  ] },
  { title: "8. Updates and availability", body: [
    "Kizuna is provided for a private group and may change, be interrupted or stop at any time. App updates are only installed when you choose to install them.",
    "Push notifications depend on your phone and network. Android and other systems may delay or block them, so do not rely on Kizuna for emergencies.",
  ] },
  { title: "9. No warranty", body: [
    "Kizuna is provided “as is”, without promises that it will be error-free, always available or completely secure. To the extent the law allows, the owner is not liable for losses that arise from using it.",
    "Nothing here limits rights you have under the law that cannot be limited by agreement.",
  ] },
  { title: "10. Changes to these terms", body: [
    "These terms may be updated. If they change in an important way you may be asked to accept them again. Continuing to use Kizuna after a change means you accept the new version.",
    "Questions about these terms or your data: ask the owner who invited you.",
  ] },
];
