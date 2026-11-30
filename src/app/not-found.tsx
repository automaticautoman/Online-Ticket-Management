import Link from "next/link";
import { Panel, PanelHeading, greenButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Panel className="space-y-4">
      <PanelHeading as="h1">Page not found</PanelHeading>
      <div className="space-y-4 px-3 py-6 text-center">
        <p className="text-tw-muted">That page or event doesn&apos;t exist.</p>
        <Link href="/#events" className={greenButton}>
          Browse events
        </Link>
      </div>
    </Panel>
  );
}
