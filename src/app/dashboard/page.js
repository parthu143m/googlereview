import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/auth";
import QrDashboard from "@/components/QrDashboard";

async function AuthenticatedDashboard() {
  await connection();
  const session = await getSession();
  if (!session) {
    redirect("/");
  }
  return <QrDashboard user={session} />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
          Loading dashboard...
        </div>
      }
    >
      <AuthenticatedDashboard />
    </Suspense>
  );
}
