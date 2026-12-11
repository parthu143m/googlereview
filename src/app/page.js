import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/auth";
import AuthGate from "@/components/AuthGate";

async function HomeContent() {
  await connection();
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }
  return <AuthGate />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
          Loading...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
