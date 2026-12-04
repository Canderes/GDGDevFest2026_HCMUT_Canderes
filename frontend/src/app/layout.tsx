import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin", "vietnamese"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Canderes — Second Brain cho Hành trình Học tập",
  description:
    "Không gian quản lý toàn bộ quá trình học tập cá nhân hóa: Lịch học, Kế hoạch thông minh, Bản đồ tri thức, Ôn tập chủ động và Trợ lý AI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} ${jetbrains.variable} dark`}>
      <body className="second-brain-bg text-stone-100 antialiased selection:bg-[#e6c87a]/30 selection:text-[#f8e7b8]">
        {children}
      </body>
    </html>
  );
}
