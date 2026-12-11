import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { Panel, PanelHeading } from "@/components/ui";
import { getStaff } from "@/lib/auth";
import { staffLogin } from "../actions";

export const metadata: Metadata = { title: "Staff sign in" };

export default async function StaffLoginPage() {
  if (await getStaff()) redirect("/admin");
  return (
    <Panel className="mx-auto max-w-md space-y-4">
      <PanelHeading as="h1">Staff sign in</PanelHeading>
      <div className="space-y-4 px-3 pb-4 sm:px-5">
        <AuthForm
          action={staffLogin}
          next="/admin"
          submitLabel="Sign in to the console"
          fields={[
            { name: "email", label: "Staff email", type: "email", autoComplete: "username" },
            { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
          ]}
        />
        <p className="rounded-2xl bg-black px-4 py-3 text-xs text-tw-muted">
          Test Admin: testadmin@ticketwala.test, password <code>password123</code>. It can postpone and cancel the
          &quot;Test:&quot; events that tester@example.test has tickets for.
        </p>
      </div>
    </Panel>
  );
}
