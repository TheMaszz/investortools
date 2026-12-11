import type { Metadata, Viewport } from "next";
import { Anuphan, Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// Geist carries Latin letters and numbers. Anuphan only fills in Thai glyphs.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const anuphan = Anuphan({
  variable: "--font-anuphan",
  subsets: ["thai"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "InvestorTools · โต๊ะวิเคราะห์พอร์ต",
    template: "%s · InvestorTools",
  },
  description:
    "อ่านข่าว งบ และแผนบริษัทของหุ้นในพอร์ต แล้วสรุปเป็นสัญญาณ ซื้อ ถือ ขาย พร้อมเหตุผลและโซนราคา",
  applicationName: "InvestorTools",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`dark ${geist.variable} ${anuphan.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-svh bg-background text-foreground" suppressHydrationWarning>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster theme="dark" position="bottom-right" />
      </body>
    </html>
  );
}
