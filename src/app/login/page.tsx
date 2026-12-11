import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { Panel, PanelHeading } from "@/components/ui";
import { getUser, safeNext } from "@/lib/auth";
import { login } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getUser()) redirect(next);
  return (
    <Panel className="mx-auto max-w-md space-y-4">
      <PanelHeading as="h1">Sign in</PanelHeading>
      <div className="space-y-4 px-3 pb-4 sm:px-5">
        <AuthForm
          action={login}
          next={next}
          submitLabel="Sign in"
          fields={[
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
          ]}
        />
        <p className="text-center text-sm text-tw-muted">
          New here?{" "}
          <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-tw-green underline">
            Create an account
          </Link>
        </p>
        <p className="rounded-2xl bg-black px-4 py-3 text-xs text-tw-muted">
          Demo accounts: ali@example.test, fatima@example.test or hamza@example.test, password <code>password123</code>.
          To test postponed and cancelled events, use tester@example.test (same password) with the{" "}
          <Link href="/admin/login" className="text-tw-green underline">
            Admin console
          </Link>
          .
        </p>
      </div>
    </Panel>
  );
}
