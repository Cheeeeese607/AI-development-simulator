import type { ReactNode } from "react";

export type PxIconName =
  | "menu"
  | "close"
  | "staff"
  | "recruit"
  | "compute"
  | "data"
  | "models"
  | "ranking"
  | "company"
  | "log"
  | "settings"
  | "develop"
  | "login"
  | "exit"
  | "money"
  | "bolt"
  | "storage"
  | "star"
  | "shield"
  | "clock"
  | "moon"
  | "skipNight"
  | "soundOn"
  | "soundOff"
  | "cloud"
  | "save"
  | "play"
  | "pause"
  | "warning"
  | "check"
  | "plus"
  | "minus"
  | "paper"
  | "mic"
  | "bulb"
  | "coffee"
  | "code"
  | "art"
  | "brain"
  | "book"
  | "smile"
  | "speed"
  | "trophy"
  | "medal"
  | "news"
  | "truck"
  | "dice"
  | "upload"
  | "download"
  | "trash"
  | "briefcase"
  | "compass"
  | "chart"
  | "stock"
  | "user"
  | "dev";

interface PxIconProps {
  name: PxIconName;
  size?: number;
  className?: string;
}

const ICONS: Record<PxIconName, ReactNode> = {
  menu: (
    <>
      <rect x="2" y="3" width="12" height="2" fill="#1e1b2e" />
      <rect x="2" y="7" width="12" height="2" fill="#1e1b2e" />
      <rect x="2" y="11" width="12" height="2" fill="#1e1b2e" />
      <rect x="2" y="3" width="3" height="2" fill="#f59e0b" />
      <rect x="2" y="7" width="3" height="2" fill="#38bdf8" />
      <rect x="2" y="11" width="3" height="2" fill="#10b981" />
    </>
  ),
  close: (
    <>
      <rect x="3" y="3" width="2" height="2" fill="currentColor" />
      <rect x="11" y="3" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="9" y="5" width="2" height="2" fill="currentColor" />
      <rect x="7" y="7" width="2" height="2" fill="currentColor" />
      <rect x="5" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="9" width="2" height="2" fill="currentColor" />
      <rect x="3" y="11" width="2" height="2" fill="currentColor" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" />
    </>
  ),
  staff: (
    <>
      <rect x="4" y="2" width="4" height="4" fill="#fbbf24" />
      <rect x="2" y="7" width="8" height="6" fill="#3b82f6" />
      <rect x="9" y="4" width="4" height="3" fill="#fde68a" />
      <rect x="9" y="8" width="5" height="5" fill="#10b981" />
    </>
  ),
  recruit: (
    <>
      <rect x="3" y="2" width="6" height="6" fill="#0ea5e9" />
      <rect x="4" y="3" width="4" height="4" fill="#bae6fd" />
      <rect x="8" y="8" width="2" height="2" fill="#475569" />
      <rect x="10" y="10" width="2" height="2" fill="#475569" />
      <rect x="12" y="12" width="2" height="2" fill="#1e1b2e" />
      <rect x="11" y="3" width="3" height="1" fill="#10b981" />
      <rect x="12" y="2" width="1" height="3" fill="#10b981" />
    </>
  ),
  compute: (
    <>
      <rect x="2" y="1" width="12" height="14" fill="#1e293b" />
      <rect x="3" y="2" width="10" height="3" fill="#334155" />
      <rect x="3" y="6" width="10" height="3" fill="#334155" />
      <rect x="3" y="10" width="10" height="4" fill="#334155" />
      <rect x="4" y="3" width="2" height="1" fill="#22c55e" />
      <rect x="4" y="7" width="2" height="1" fill="#38bdf8" />
      <rect x="4" y="11" width="2" height="1" fill="#fbbf24" />
      <rect x="8" y="3" width="4" height="1" fill="#64748b" />
      <rect x="8" y="7" width="4" height="1" fill="#64748b" />
      <rect x="8" y="11" width="4" height="1" fill="#64748b" />
    </>
  ),
  data: (
    <>
      <rect x="3" y="2" width="10" height="3" fill="#0d9488" />
      <rect x="3" y="6" width="10" height="3" fill="#14b8a6" />
      <rect x="3" y="10" width="10" height="4" fill="#2dd4bf" />
      <rect x="4" y="3" width="2" height="1" fill="#ccfbf1" />
      <rect x="4" y="7" width="2" height="1" fill="#ccfbf1" />
      <rect x="4" y="11" width="2" height="1" fill="#ccfbf1" />
    </>
  ),
  models: (
    <>
      <rect x="3" y="3" width="10" height="10" fill="#d97706" />
      <rect x="4" y="4" width="8" height="3" fill="#fbbf24" />
      <rect x="4" y="8" width="8" height="4" fill="#f59e0b" />
      <rect x="6" y="7" width="4" height="2" fill="#78350f" />
    </>
  ),
  ranking: (
    <>
      <rect x="4" y="2" width="8" height="5" fill="#f59e0b" />
      <rect x="5" y="3" width="6" height="3" fill="#fde047" />
      <rect x="2" y="3" width="2" height="3" fill="#d97706" />
      <rect x="12" y="3" width="2" height="3" fill="#d97706" />
      <rect x="6" y="7" width="4" height="2" fill="#d97706" />
      <rect x="7" y="9" width="2" height="3" fill="#b45309" />
      <rect x="4" y="12" width="8" height="2" fill="#78350f" />
    </>
  ),
  company: (
    <>
      <rect x="3" y="2" width="10" height="12" fill="#475569" />
      <rect x="5" y="4" width="2" height="2" fill="#38bdf8" />
      <rect x="9" y="4" width="2" height="2" fill="#38bdf8" />
      <rect x="5" y="7" width="2" height="2" fill="#fde047" />
      <rect x="9" y="7" width="2" height="2" fill="#38bdf8" />
      <rect x="6" y="11" width="4" height="3" fill="#1e1b2e" />
    </>
  ),
  log: (
    <>
      <rect x="3" y="2" width="9" height="12" fill="#fef3c7" />
      <rect x="2" y="2" width="11" height="2" fill="#b45309" />
      <rect x="2" y="12" width="11" height="2" fill="#b45309" />
      <rect x="5" y="5" width="5" height="1" fill="#78350f" />
      <rect x="5" y="7" width="5" height="1" fill="#78350f" />
      <rect x="5" y="9" width="4" height="1" fill="#78350f" />
    </>
  ),
  settings: (
    <>
      <rect x="6" y="1" width="4" height="2" fill="#64748b" />
      <rect x="6" y="13" width="4" height="2" fill="#64748b" />
      <rect x="1" y="6" width="2" height="4" fill="#64748b" />
      <rect x="13" y="6" width="2" height="4" fill="#64748b" />
      <rect x="3" y="3" width="10" height="10" fill="#94a3b8" />
      <rect x="6" y="6" width="4" height="4" fill="#1e1b2e" />
    </>
  ),
  develop: (
    <>
      <rect x="6" y="2" width="4" height="2" fill="#0f766e" />
      <rect x="5" y="4" width="6" height="4" fill="#2dd4bf" />
      <rect x="3" y="8" width="10" height="5" fill="#10b981" />
      <rect x="5" y="9" width="6" height="3" fill="#a7f3d0" />
      <rect x="4" y="13" width="8" height="1" fill="#065f46" />
    </>
  ),
  login: (
    <>
      <rect x="5" y="2" width="6" height="5" fill="#38bdf8" />
      <rect x="6" y="3" width="4" height="3" fill="#fde047" />
      <rect x="3" y="8" width="10" height="6" fill="#0284c7" />
      <rect x="5" y="9" width="6" height="4" fill="#38bdf8" />
    </>
  ),
  exit: (
    <>
      <rect x="2" y="2" width="7" height="12" fill="#e11d48" />
      <rect x="3" y="3" width="5" height="10" fill="#fb7185" />
      <rect x="7" y="7" width="6" height="2" fill="#fde047" />
      <rect x="11" y="5" width="2" height="6" fill="#fde047" />
    </>
  ),
  money: (
    <>
      <rect x="3" y="2" width="10" height="12" fill="#d97706" />
      <rect x="4" y="3" width="8" height="10" fill="#fbbf24" />
      <rect x="7" y="4" width="2" height="8" fill="#78350f" />
      <rect x="5" y="5" width="6" height="2" fill="#78350f" />
      <rect x="5" y="9" width="6" height="2" fill="#78350f" />
    </>
  ),
  bolt: (
    <>
      <rect x="8" y="1" width="4" height="3" fill="#f59e0b" />
      <rect x="6" y="4" width="4" height="3" fill="#fbbf24" />
      <rect x="4" y="7" width="8" height="2" fill="#fde047" />
      <rect x="6" y="9" width="4" height="3" fill="#fbbf24" />
      <rect x="4" y="12" width="4" height="3" fill="#f59e0b" />
    </>
  ),
  storage: (
    <>
      <rect x="2" y="2" width="12" height="12" fill="#0f766e" />
      <rect x="4" y="3" width="8" height="4" fill="#99f6e4" />
      <rect x="9" y="4" width="2" height="2" fill="#0f766e" />
      <rect x="4" y="9" width="8" height="4" fill="#5eead4" />
    </>
  ),
  star: (
    <>
      <rect x="7" y="1" width="2" height="14" fill="#f59e0b" />
      <rect x="1" y="6" width="14" height="3" fill="#f59e0b" />
      <rect x="4" y="4" width="8" height="7" fill="#fbbf24" />
      <rect x="3" y="11" width="4" height="3" fill="#d97706" />
      <rect x="9" y="11" width="4" height="3" fill="#d97706" />
      <rect x="6" y="5" width="4" height="4" fill="#fef08a" />
    </>
  ),
  shield: (
    <>
      <rect x="3" y="2" width="10" height="7" fill="#0284c7" />
      <rect x="4" y="3" width="8" height="5" fill="#38bdf8" />
      <rect x="4" y="9" width="8" height="3" fill="#0284c7" />
      <rect x="6" y="12" width="4" height="2" fill="#0369a1" />
      <rect x="7" y="4" width="2" height="6" fill="#e0f2fe" />
    </>
  ),
  clock: (
    <>
      <rect x="3" y="2" width="10" height="12" fill="#4f46e5" />
      <rect x="4" y="3" width="8" height="10" fill="#eef2ff" />
      <rect x="7" y="4" width="2" height="5" fill="#1e1b2e" />
      <rect x="7" y="8" width="4" height="2" fill="#e11d48" />
    </>
  ),
  moon: (
    <>
      <rect x="5" y="2" width="6" height="2" fill="#fde047" />
      <rect x="3" y="4" width="4" height="8" fill="#fde047" />
      <rect x="5" y="12" width="6" height="2" fill="#fde047" />
      <rect x="11" y="4" width="2" height="2" fill="#f59e0b" />
      <rect x="11" y="10" width="2" height="2" fill="#f59e0b" />
    </>
  ),
  skipNight: (
    <>
      <rect x="2" y="3" width="5" height="2" fill="#fde047" />
      <rect x="1" y="5" width="3" height="6" fill="#fde047" />
      <rect x="2" y="11" width="5" height="2" fill="#fde047" />
      <rect x="8" y="4" width="2" height="8" fill="#38bdf8" />
      <rect x="10" y="6" width="2" height="4" fill="#38bdf8" />
      <rect x="12" y="3" width="2" height="10" fill="#f59e0b" />
    </>
  ),
  soundOn: (
    <>
      <rect x="2" y="6" width="3" height="4" fill="#10b981" />
      <rect x="5" y="4" width="2" height="8" fill="#10b981" />
      <rect x="7" y="2" width="2" height="12" fill="#059669" />
      <rect x="11" y="5" width="2" height="6" fill="#38bdf8" />
      <rect x="13" y="3" width="2" height="10" fill="#38bdf8" />
    </>
  ),
  soundOff: (
    <>
      <rect x="2" y="6" width="3" height="4" fill="#64748b" />
      <rect x="5" y="4" width="2" height="8" fill="#64748b" />
      <rect x="7" y="2" width="2" height="12" fill="#475569" />
      <rect x="11" y="5" width="2" height="2" fill="#e11d48" />
      <rect x="13" y="7" width="2" height="2" fill="#e11d48" />
      <rect x="11" y="9" width="2" height="2" fill="#e11d48" />
      <rect x="13" y="5" width="2" height="2" fill="#e11d48" />
      <rect x="13" y="9" width="2" height="2" fill="#e11d48" />
    </>
  ),
  cloud: (
    <>
      <rect x="5" y="4" width="6" height="4" fill="#38bdf8" />
      <rect x="3" y="6" width="10" height="6" fill="#7dd3fc" />
      <rect x="2" y="8" width="12" height="4" fill="#bae6fd" />
    </>
  ),
  save: (
    <>
      <rect x="2" y="2" width="12" height="12" fill="#2563eb" />
      <rect x="4" y="2" width="8" height="4" fill="#e2e8f0" />
      <rect x="4" y="8" width="8" height="5" fill="#fffbeb" />
      <rect x="9" y="3" width="2" height="2" fill="#1e293b" />
    </>
  ),
  play: (
    <>
      <rect x="4" y="2" width="2" height="12" fill="#10b981" />
      <rect x="6" y="3" width="2" height="10" fill="#34d399" />
      <rect x="8" y="4" width="2" height="8" fill="#34d399" />
      <rect x="10" y="6" width="2" height="4" fill="#6ee7b7" />
      <rect x="12" y="7" width="2" height="2" fill="#a7f3d0" />
    </>
  ),
  pause: (
    <>
      <rect x="3" y="2" width="4" height="12" fill="currentColor" />
      <rect x="9" y="2" width="4" height="12" fill="currentColor" />
    </>
  ),
  warning: (
    <>
      <rect x="7" y="2" width="2" height="2" fill="#f59e0b" />
      <rect x="5" y="4" width="6" height="3" fill="#f59e0b" />
      <rect x="3" y="7" width="10" height="4" fill="#fbbf24" />
      <rect x="2" y="11" width="12" height="3" fill="#d97706" />
      <rect x="7" y="5" width="2" height="4" fill="#1e1b2e" />
      <rect x="7" y="10" width="2" height="2" fill="#1e1b2e" />
    </>
  ),
  check: (
    <>
      <rect x="2" y="8" width="2" height="2" fill="#10b981" />
      <rect x="4" y="10" width="2" height="2" fill="#10b981" />
      <rect x="6" y="10" width="2" height="2" fill="#059669" />
      <rect x="8" y="8" width="2" height="2" fill="#059669" />
      <rect x="10" y="6" width="2" height="2" fill="#10b981" />
      <rect x="12" y="4" width="2" height="2" fill="#34d399" />
    </>
  ),
  plus: (
    <>
      <rect x="7" y="3" width="2" height="10" fill="currentColor" />
      <rect x="3" y="7" width="10" height="2" fill="currentColor" />
    </>
  ),
  minus: <rect x="3" y="7" width="10" height="2" fill="currentColor" />,
  paper: (
    <>
      <rect x="3" y="2" width="10" height="12" fill="#e0e7ff" />
      <rect x="3" y="2" width="3" height="12" fill="#4f46e5" />
      <rect x="7" y="4" width="4" height="2" fill="#4f46e5" />
      <rect x="7" y="8" width="4" height="1" fill="#6366f1" />
      <rect x="7" y="10" width="4" height="1" fill="#6366f1" />
    </>
  ),
  mic: (
    <>
      <rect x="6" y="2" width="4" height="7" fill="#ec4899" />
      <rect x="7" y="3" width="2" height="5" fill="#fbcfe8" />
      <rect x="5" y="9" width="6" height="2" fill="#64748b" />
      <rect x="7" y="11" width="2" height="3" fill="#475569" />
      <rect x="5" y="13" width="6" height="1" fill="#1e293b" />
    </>
  ),
  bulb: (
    <>
      <rect x="5" y="2" width="6" height="6" fill="#fde047" />
      <rect x="4" y="4" width="8" height="4" fill="#facc15" />
      <rect x="6" y="8" width="4" height="3" fill="#f59e0b" />
      <rect x="6" y="11" width="4" height="3" fill="#64748b" />
    </>
  ),
  coffee: (
    <>
      <rect x="3" y="6" width="8" height="7" fill="#78350f" />
      <rect x="4" y="7" width="6" height="5" fill="#d97706" />
      <rect x="11" y="7" width="2" height="4" fill="#78350f" />
      <rect x="5" y="2" width="2" height="3" fill="#bae6fd" />
      <rect x="8" y="3" width="2" height="2" fill="#bae6fd" />
    </>
  ),
  code: (
    <>
      <rect x="2" y="7" width="2" height="2" fill="#3b82f6" />
      <rect x="4" y="5" width="2" height="2" fill="#3b82f6" />
      <rect x="4" y="9" width="2" height="2" fill="#3b82f6" />
      <rect x="7" y="4" width="2" height="8" fill="#60a5fa" />
      <rect x="12" y="7" width="2" height="2" fill="#3b82f6" />
      <rect x="10" y="5" width="2" height="2" fill="#3b82f6" />
      <rect x="10" y="9" width="2" height="2" fill="#3b82f6" />
    </>
  ),
  art: (
    <>
      <rect x="3" y="3" width="10" height="10" fill="#ec4899" />
      <rect x="5" y="5" width="3" height="3" fill="#fde047" />
      <rect x="9" y="5" width="2" height="2" fill="#38bdf8" />
      <rect x="5" y="9" width="3" height="2" fill="#34d399" />
      <rect x="10" y="9" width="2" height="2" fill="#ffffff" />
    </>
  ),
  brain: (
    <>
      <rect x="4" y="2" width="8" height="12" fill="#8b5cf6" />
      <rect x="2" y="4" width="12" height="7" fill="#a78bfa" />
      <rect x="7" y="3" width="2" height="10" fill="#4c1d95" />
      <rect x="4" y="6" width="2" height="3" fill="#ddd6fe" />
      <rect x="10" y="6" width="2" height="3" fill="#ddd6fe" />
    </>
  ),
  book: (
    <>
      <rect x="2" y="3" width="6" height="10" fill="#10b981" />
      <rect x="8" y="3" width="6" height="10" fill="#059669" />
      <rect x="4" y="5" width="2" height="6" fill="#ecfdf5" />
      <rect x="10" y="5" width="2" height="6" fill="#ecfdf5" />
    </>
  ),
  smile: (
    <>
      <rect x="3" y="2" width="10" height="12" fill="#f59e0b" />
      <rect x="4" y="3" width="8" height="10" fill="#fde047" />
      <rect x="5" y="5" width="2" height="2" fill="#1e1b2e" />
      <rect x="9" y="5" width="2" height="2" fill="#1e1b2e" />
      <rect x="5" y="9" width="6" height="2" fill="#1e1b2e" />
    </>
  ),
  speed: (
    <>
      <rect x="2" y="4" width="3" height="8" fill="#64748b" />
      <rect x="5" y="6" width="3" height="4" fill="#64748b" />
      <rect x="9" y="3" width="2" height="10" fill="#0284c7" />
      <rect x="11" y="5" width="2" height="6" fill="#0284c7" />
      <rect x="13" y="7" width="2" height="2" fill="#38bdf8" />
    </>
  ),
  trophy: (
    <>
      <rect x="4" y="2" width="8" height="6" fill="#f59e0b" />
      <rect x="5" y="3" width="6" height="4" fill="#fde047" />
      <rect x="2" y="3" width="2" height="3" fill="#d97706" />
      <rect x="12" y="3" width="2" height="3" fill="#d97706" />
      <rect x="7" y="8" width="2" height="4" fill="#d97706" />
      <rect x="4" y="12" width="8" height="2" fill="#78350f" />
    </>
  ),
  medal: (
    <>
      <rect x="4" y="1" width="3" height="5" fill="#0284c7" />
      <rect x="9" y="1" width="3" height="5" fill="#38bdf8" />
      <rect x="4" y="6" width="8" height="8" fill="#f59e0b" />
      <rect x="6" y="8" width="4" height="4" fill="#fde047" />
    </>
  ),
  news: (
    <>
      <rect x="2" y="2" width="12" height="12" fill="#e2e8f0" />
      <rect x="4" y="4" width="8" height="3" fill="#1e293b" />
      <rect x="4" y="8" width="4" height="4" fill="#0284c7" />
      <rect x="9" y="8" width="3" height="1" fill="#475569" />
      <rect x="9" y="10" width="3" height="1" fill="#475569" />
    </>
  ),
  truck: (
    <>
      <rect x="1" y="4" width="9" height="7" fill="#f59e0b" />
      <rect x="10" y="6" width="5" height="5" fill="#38bdf8" />
      <rect x="3" y="11" width="3" height="3" fill="#1e293b" />
      <rect x="10" y="11" width="3" height="3" fill="#1e293b" />
    </>
  ),
  dice: (
    <>
      <rect x="2" y="2" width="12" height="12" fill="#f8fafc" />
      <rect x="4" y="4" width="2" height="2" fill="#1e1b2e" />
      <rect x="10" y="4" width="2" height="2" fill="#1e1b2e" />
      <rect x="7" y="7" width="2" height="2" fill="#e11d48" />
      <rect x="4" y="10" width="2" height="2" fill="#1e1b2e" />
      <rect x="10" y="10" width="2" height="2" fill="#1e1b2e" />
    </>
  ),
  upload: (
    <>
      <rect x="7" y="2" width="2" height="9" fill="#0284c7" />
      <rect x="5" y="4" width="6" height="2" fill="#0284c7" />
      <rect x="2" y="12" width="12" height="2" fill="#1e293b" />
    </>
  ),
  download: (
    <>
      <rect x="7" y="2" width="2" height="9" fill="#059669" />
      <rect x="5" y="8" width="6" height="2" fill="#059669" />
      <rect x="2" y="12" width="12" height="2" fill="#1e293b" />
    </>
  ),
  trash: (
    <>
      <rect x="5" y="2" width="6" height="2" fill="#64748b" />
      <rect x="3" y="4" width="10" height="2" fill="#475569" />
      <rect x="4" y="6" width="8" height="8" fill="#e11d48" />
      <rect x="6" y="8" width="1" height="4" fill="#ffe4e6" />
      <rect x="9" y="8" width="1" height="4" fill="#ffe4e6" />
    </>
  ),
  briefcase: (
    <>
      <rect x="6" y="2" width="4" height="2" fill="#78350f" />
      <rect x="2" y="4" width="12" height="10" fill="#92400e" />
      <rect x="2" y="7" width="12" height="2" fill="#fbbf24" />
      <rect x="7" y="7" width="2" height="3" fill="#f59e0b" />
    </>
  ),
  compass: (
    <>
      <rect x="3" y="2" width="10" height="12" fill="#334155" />
      <rect x="4" y="3" width="8" height="10" fill="#f1f5f9" />
      <rect x="7" y="4" width="2" height="4" fill="#e11d48" />
      <rect x="7" y="8" width="2" height="4" fill="#0284c7" />
    </>
  ),
  chart: (
    <>
      <rect x="2" y="12" width="12" height="2" fill="#1e293b" />
      <rect x="3" y="8" width="2" height="4" fill="#38bdf8" />
      <rect x="7" y="5" width="2" height="7" fill="#10b981" />
      <rect x="11" y="3" width="2" height="9" fill="#f59e0b" />
    </>
  ),
  stock: (
    <>
      <rect x="1" y="13" width="14" height="2" fill="#1e293b" />
      <rect x="3" y="6" width="2" height="6" fill="#10b981" />
      <rect x="4" y="4" width="1" height="2" fill="#059669" />
      <rect x="7" y="7" width="2" height="5" fill="#e11d48" />
      <rect x="8" y="5" width="1" height="2" fill="#be123c" />
      <rect x="11" y="3" width="2" height="9" fill="#10b981" />
      <rect x="12" y="1" width="1" height="2" fill="#059669" />
    </>
  ),
  user: (
    <>
      <rect x="5" y="2" width="6" height="6" fill="#0284c7" />
      <rect x="3" y="9" width="10" height="5" fill="#38bdf8" />
    </>
  ),
  dev: (
    <>
      <rect x="2" y="3" width="12" height="9" fill="#1e293b" />
      <rect x="3" y="4" width="10" height="7" fill="#0f172a" />
      <rect x="5" y="6" width="2" height="3" fill="#38bdf8" />
      <rect x="9" y="6" width="3" height="2" fill="#34d399" />
    </>
  ),
};

export function PxIcon({ name, size = 16, className = "" }: PxIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={`inline-block shrink-0 align-middle ${className}`}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
