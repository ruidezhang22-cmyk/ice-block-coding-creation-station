import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import Recovery from "./components/Recovery";
import JourneyProvider from "./features/journey/JourneyProvider";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const base = new URL(`${protocol}://${host}`);

  return {
    metadataBase: base,
    title: "创想大陆｜冰块编程·创想站",
    description: "用游戏探险开启少儿编程创作之旅。",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      title: "创想大陆｜冰块编程·创想站",
      description: "四大营地、发光任务节点和小冰伙伴，开启你的编程冒险。",
      images: [{ url: new URL("/og.jpg", base), width: 1536, height: 1024 }],
    },
    twitter: { card: "summary_large_image", images: [new URL("/og.jpg", base)] },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body><Recovery><JourneyProvider>{children}</JourneyProvider></Recovery></body>
    </html>
  );
}
