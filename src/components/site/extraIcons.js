import { Navigation, Baby, Wifi, UserPlus, Fuel, LifeBuoy, Shield, ShieldCheck, Sparkles } from 'lucide-react';

const EXTRA_ICONS = {
  'GPS Navigation': Navigation,
  'Child Seat': Baby,
  'Booster Seat': Baby,
  'Wi-Fi Hotspot': Wifi,
  'Additional Driver': UserPlus,
  'Full Tank Prepaid': Fuel,
  'Roadside Assistance': LifeBuoy,
  'Basic Protection': Shield,
  'Full Protection': ShieldCheck,
};

/** Icon for an extra (by name, falling back to its type). */
export const extraIcon = (name, type) => EXTRA_ICONS[name] || (type === 'Protection' ? Shield : Sparkles);
