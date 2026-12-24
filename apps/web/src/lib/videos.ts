import type { IconName } from '@digital-ekub/web-kit/ui';
import { msg } from '@/i18n/translate';

/**
 * Digital Ekub's videos, made in apps/videos and served from public/videos/<id>.mp4 (the mobile
 * app plays the same files from here). Same order as the app's Discover: the promos first, then
 * the how-tos in the order someone new needs them.
 */
export interface Video {
  id: string;
  title: string;
  seconds: number;
  icon: IconName;
}

export const VIDEOS: readonly Video[] = [
  { id: 'promo', title: msg('What is Digital Ekub?'), seconds: 42, icon: 'megaphone' },
  { id: 'huss-v2', title: msg('Before and after Digital Ekub'), seconds: 60, icon: 'star' },
  { id: 'huss', title: msg("Abebe's savings story"), seconds: 53, icon: 'coins' },
  { id: 'how-to-create-account', title: msg('Create an account'), seconds: 34, icon: 'device' },
  { id: 'how-to-complete-profile', title: msg('Complete your profile'), seconds: 33, icon: 'user' },
  { id: 'how-to-pass-kyc', title: msg('Pass the ID check'), seconds: 38, icon: 'shield' },
  { id: 'how-to-fill-in-the-form', title: msg('Fill in the join form'), seconds: 34, icon: 'file' },
  { id: 'how-to-create-ekub', title: msg('Create an Ekub'), seconds: 46, icon: 'plus' },
  { id: 'how-to-join-ekub', title: msg("Join someone else's Ekub"), seconds: 35, icon: 'users' },
  { id: 'how-to-make-payment', title: msg('Make a payment'), seconds: 32, icon: 'card' },
  { id: 'how-to-live-draw', title: msg('How the live draw works'), seconds: 34, icon: 'activity' },
  { id: 'how-to-withdraw', title: msg('Withdraw your pot'), seconds: 32, icon: 'wallet' },
  { id: 'how-to-connect-telegram', title: msg('Connect Telegram'), seconds: 27, icon: 'send' },
];

export const videoSrc = (id: string) => `/videos/${id}.mp4`;

export const videoById = (id: string) => VIDEOS.find((v) => v.id === id);

/** 0:42 */
export const lengthOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
