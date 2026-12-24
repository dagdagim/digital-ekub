import { msg } from '@/i18n/translate';

/**
 * Digital Ekub's videos, made in apps/videos and served from public/videos/<id>.mp4, each with a
 * cover still at public/videos/covers/<id>.jpg (the mobile app shows the same files from here).
 * Same order as the app's Discover: the promos first, then the how-tos in the order someone new
 * needs them, which is why only the how-tos carry a step number.
 */
export interface Video {
  id: string;
  title: string;
  seconds: number;
  /** 1–10 for the how-tos, in order; none for the promo and the two films. */
  step?: number;
}

const promos: Video[] = [
  { id: 'promo', title: msg('What is Digital Ekub?'), seconds: 42 },
  { id: 'huss-v2', title: msg('Before and after Digital Ekub'), seconds: 60 },
  { id: 'huss', title: msg("Abebe's savings story"), seconds: 53 },
];

const howTos: Omit<Video, 'step'>[] = [
  { id: 'how-to-create-account', title: msg('Create an account'), seconds: 34 },
  { id: 'how-to-complete-profile', title: msg('Complete your profile'), seconds: 33 },
  { id: 'how-to-pass-kyc', title: msg('Pass the ID check'), seconds: 38 },
  { id: 'how-to-fill-in-the-form', title: msg('Fill in the join form'), seconds: 34 },
  { id: 'how-to-create-ekub', title: msg('Create an Ekub'), seconds: 46 },
  { id: 'how-to-join-ekub', title: msg("Join someone else's Ekub"), seconds: 35 },
  { id: 'how-to-make-payment', title: msg('Make a payment'), seconds: 32 },
  { id: 'how-to-live-draw', title: msg('How the live draw works'), seconds: 34 },
  { id: 'how-to-withdraw', title: msg('Withdraw your pot'), seconds: 32 },
  { id: 'how-to-connect-telegram', title: msg('Connect Telegram'), seconds: 27 },
];

export const VIDEOS: readonly Video[] = [...promos, ...howTos.map((v, i) => ({ ...v, step: i + 1 }))];

export const videoSrc = (id: string) => `/videos/${id}.mp4`;
export const coverSrc = (id: string) => `/videos/covers/${id}.jpg`;
export const videoById = (id: string) => VIDEOS.find((v) => v.id === id);
export const lengthOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
