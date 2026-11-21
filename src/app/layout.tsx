import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { UserProvider } from "@/components/UserProvider";
import { HighlightNotePopover } from "@/components/HighlightNotePopover";
import { TutorChatDrawer } from "@/components/TutorChatDrawer";
import { getSessionUser } from "@/lib/auth";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "言の葉 Kotonoha — Japanese Output Studio",
  description:
    "Turn passive Japanese comprehension into natural active production with real-time voice, LINE chat, roleplay, writing drills, and FSRS flashcards.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const sessionUser = await getSessionUser();

  return (
    <html lang="ja">
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var c=localStorage.getItem("color-scheme");if(c==="light"||c==="dark"){var m=document.querySelector(\'meta[name="color-scheme"]\');if(m)m.content=c;}}catch(e){}',
          }}
        />
      </head>
      <body className="min-h-screen">
        <UserProvider>
          <AppShell initialSignedIn={Boolean(sessionUser)}>{children}</AppShell>
          <HighlightNotePopover />
          <TutorChatDrawer />
        </UserProvider>
      </body>
    </html>
  );
}
