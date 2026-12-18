import React from 'react';
import {
  AudioLines,
  Bike,
  BookOpen,
  Brain,
  Briefcase,
  Bus,
  Car,
  Coffee,
  Eye,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Lightbulb,
  Package,
  Pill,
  PiggyBank,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react-native';

type IconCmp = React.ComponentType<{size?: number; color?: string; strokeWidth?: number}>;

/** Categories store a stable icon key (kebab-case Lucide name) in SQLite. */
export const CATEGORY_ICONS: Record<string, IconCmp> = {
  utensils: Utensils,
  coffee: Coffee,
  bus: Bus,
  car: Car,
  bike: Bike,
  fuel: Fuel,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  receipt: Receipt,
  zap: Zap,
  'gamepad-2': Gamepad2,
  film: Film,
  pill: Pill,
  'heart-pulse': HeartPulse,
  'book-open': BookOpen,
  'graduation-cap': GraduationCap,
  briefcase: Briefcase,
  gift: Gift,
  house: House,
  plane: Plane,
  smartphone: Smartphone,
  lightbulb: Lightbulb,
  package: Package,
  wallet: Wallet,
  'piggy-bank': PiggyBank,
};

export const CATEGORY_ICON_KEYS = Object.keys(CATEGORY_ICONS);

/** Emoji used by v1 databases → icon key (kept so old rows still render before migration). */
const LEGACY_EMOJI: Record<string, string> = {
  '🍜': 'utensils',
  '☕': 'coffee',
  '🚌': 'bus',
  '🚗': 'car',
  '🛍️': 'shopping-bag',
  '🛒': 'shopping-cart',
  '🧾': 'receipt',
  '⚡': 'zap',
  '🎮': 'gamepad-2',
  '🎬': 'film',
  '💊': 'pill',
  '❤️': 'heart-pulse',
  '📚': 'book-open',
  '🎓': 'graduation-cap',
  '💼': 'briefcase',
  '🎁': 'gift',
  '🏠': 'house',
  '✈️': 'plane',
  '📱': 'smartphone',
  '💡': 'lightbulb',
  '📦': 'package',
  '👛': 'wallet',
  '🐷': 'piggy-bank',
  '🚲': 'bike',
  '⛽': 'fuel',
};

export function resolveCategoryIcon(name: string): string {
  if (CATEGORY_ICONS[name]) return name;
  if (LEGACY_EMOJI[name]) return LEGACY_EMOJI[name];
  return 'package';
}

export function CategoryIcon({name, size = 22, color = '#FAFAFA'}: {name: string; size?: number; color?: string}) {
  const Cmp = CATEGORY_ICONS[resolveCategoryIcon(name)] ?? Package;
  return <Cmp size={size} color={color} strokeWidth={2.1} />;
}
