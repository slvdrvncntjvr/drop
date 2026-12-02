import { redirect } from "next/navigation";
import { getAuthSession } from "@/auth";
import { LoginForm } from "@/components/login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const destination = typeof from === "string" && /^\/(bridge|drop|inbox|settings|s\/[a-zA-Z0-9-]+)$/.test(from) ? from : "/bridge";
  if ((await getAuthSession())?.user?.id) redirect(destination);
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4">
      <LoginForm callbackUrl={destination} />
    </main>
  );
}
