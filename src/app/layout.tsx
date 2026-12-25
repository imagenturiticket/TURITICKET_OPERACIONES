import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Operaciones Turiticket",
  description: "Sistema de gestión de operadores Turiticket",
  manifest: "/operaciones.webmanifest",
  icons: { icon: "/iconos/operaciones-192.png", apple: "/iconos/operaciones-apple.png" },
  appleWebApp: { capable: true, title: "Operaciones Turiticket", statusBarStyle: "default" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full md:flex bg-[#F5F7FA] text-[#14213D]">
        <Sidebar />
        <main className="flex-1 min-w-0 min-h-screen overflow-auto pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
      </body>
    </html>
  );
}
