import {
  Binoculars,
  Briefcase,
  GearSix,
  Notebook,
  ShieldCheck,
  SquaresFour,
  SunHorizon,
  type Icon,
} from "@phosphor-icons/react";

export const NAV_ICONS: Record<string, Icon> = {
  "/": SquaresFour,
  "/portfolio": Briefcase,
  "/morning": SunHorizon,
  "/risk": ShieldCheck,
  "/journal": Notebook,
  "/watchlist": Binoculars,
  "/settings": GearSix,
};
