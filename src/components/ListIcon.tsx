import {
  Apple,
  BedDouble,
  Bike,
  BookOpen,
  Brain,
  Briefcase,
  Coffee,
  Droplets,
  Dumbbell,
  Folder,
  Footprints,
  Heart,
  Home,
  Inbox,
  Lightbulb,
  Moon,
  Music,
  Palette,
  PencilLine,
  PersonStanding,
  Plane,
  Rocket,
  Salad,
  ShoppingBag,
  Star,
  Sun,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export const LIST_ICONS: Record<string, LucideIcon> = {
  Inbox,
  Briefcase,
  Home,
  BookOpen,
  Rocket,
  Heart,
  Star,
  ShoppingBag,
  Dumbbell,
  Plane,
  Palette,
  Folder,
  Users,
  Lightbulb,
  Wallet,
  Music,
  PersonStanding,
  Droplets,
  Moon,
  Brain,
  Apple,
  BedDouble,
  PencilLine,
  Sun,
  Coffee,
  Footprints,
  Bike,
  Salad,
};

export const LIST_ICON_NAMES = ['Inbox', 'Briefcase', 'Home', 'BookOpen', 'Rocket', 'Heart', 'Star', 'ShoppingBag', 'Dumbbell', 'Plane', 'Palette', 'Folder', 'Users', 'Lightbulb', 'Wallet', 'Music'];
export const HABIT_ICON_NAMES = ['PersonStanding', 'BookOpen', 'Droplets', 'Moon', 'Dumbbell', 'Heart', 'Brain', 'Apple', 'BedDouble', 'PencilLine', 'Sun', 'Coffee', 'Footprints', 'Bike', 'Salad', 'Music'];

export const LIST_COLORS = ['#4f6ef7', '#ef7a6b', '#8b5cf6', '#0e9f76', '#d98a12', '#0ea5b7', '#db4b8a', '#64748b'];

export const LIST_BACKGROUNDS: { id: string; label: string }[] = [
  { id: 'ocean', label: 'Ocean' },
  { id: 'peach', label: 'Peach' },
  { id: 'lavender', label: 'Lavender' },
  { id: 'mint', label: 'Mint' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'mist', label: 'Mist' },
  { id: 'none', label: 'Plain' },
];

export function ListGlyph({ name, size = 16 }: { name: string; size?: number }) {
  const Icon = LIST_ICONS[name];
  if (Icon) return <Icon size={size} strokeWidth={2} />;
  // A custom emoji works as a list icon. Unknown plain words fall back to the folder glyph.
  if (!name || /^[A-Za-z0-9 _-]+$/.test(name)) return <Folder size={size} strokeWidth={2} />;
  return <span className="glyph-emoji" style={{ fontSize: Math.round(size * 1.08), lineHeight: 1 }} aria-hidden="true">{name}</span>;
}
