import React from "react";
import Link from "next/link";
import { Compass } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="py-10">
      <EmptyState
        icon={Compass}
        title="Page Not Found"
        description="The workspace or page you requested does not exist in OrderPro."
        action={
          <Link href="/">
            <Button variant="primary">Return to Dashboard</Button>
          </Link>
        }
      />
    </div>
  );
}
