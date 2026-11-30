import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { Panel, PanelHeading } from "@/components/ui";
import { getUser, safeNext } from "@/lib/auth";
import { signup } from "@/app/login/actions";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getUser()) redirect(next);
  return (
    <Panel className="mx-auto max-w-md space-y-4">
      <PanelHeading as="h1">Create account</PanelHeading>
      <div className="space-y-4 px-3 pb-4 sm:px-5">
        <AuthForm
          action={signup}
          next={next}
          submitLabel="Create account"
          fields={[
            { name: "full_name", label: "Full name", autoComplete: "name" },
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
            { name: "city", label: "City (optional)", autoComplete: "address-level2", required: false },
            { name: "password", label: "Password (8+ characters)", type: "password", autoComplete: "new-password" },
          ]}
        />
        <p className="text-center text-sm text-tw-muted">
          Already have an account?{" "}
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-tw-green underline">
            Sign in
          </Link>
        </p>
      </div>
    </Panel>
  );
}
