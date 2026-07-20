import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireChatGPTUser } from "./chatgpt-auth";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = new URL(`${protocol}://${host}`);

  return {
    metadataBase: origin,
    title: "RecruitAI — Intelligent hiring, human decisions",
    description: "An AI hiring workspace for screening, ranking and interviewing exceptional candidates.",
    icons: { icon: "/favicon.svg" },
    openGraph: {
      title: "RecruitAI — Intelligent hiring, human decisions",
      description: "Screen, rank and interview exceptional candidates with AI.",
      images: [{ url: new URL("/og.png", origin), width: 1200, height: 630, alt: "RecruitAI intelligent hiring workspace" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "RecruitAI — Intelligent hiring, human decisions",
      description: "Screen, rank and interview exceptional candidates with AI.",
      images: [new URL("/og.png", origin)],
    },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requireChatGPTUser("/");
  return <html lang="en"><body>{children}</body></html>;
}
