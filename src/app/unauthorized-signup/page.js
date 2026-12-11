import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/auth";
import UnauthorizedSignupForm from "@/components/UnauthorizedSignupForm";

async function ProtectedUnauthorizedSignup() {
  await connection();
  const session = await getSession();
  if (!session) {
    redirect("/");
  }
  if (session.role !== "authorized") {
    redirect("/dashboard");
  }
  return <UnauthorizedSignupForm />;
}

export default function UnauthorizedSignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
          Loading...
        </div>
      }
    >
      <ProtectedUnauthorizedSignup />
    </Suspense>
  );
}
