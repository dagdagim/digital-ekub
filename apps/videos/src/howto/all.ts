import type { HowToSpec } from '../kit/HowTo';
import { completeProfile } from './CompleteProfile';
import { connectTelegram } from './ConnectTelegram';
import { createAccount } from './CreateAccount';
import { fillForm } from './FillForm';
import { joinEkub } from './JoinEkub';
import { liveDraw } from './LiveDraw';
import { makePayment } from './MakePayment';
import { passKyc } from './PassKyc';
import { withdraw } from './Withdraw';

/** The how-to guides made from the shared frame (Create an Ekub has its own file). */
export const GUIDES: HowToSpec[] = [
  createAccount,
  completeProfile,
  passKyc,
  fillForm,
  joinEkub,
  makePayment,
  liveDraw,
  withdraw,
  connectTelegram,
];
