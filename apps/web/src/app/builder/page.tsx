import { PageHeader } from "@haruhimemoe/ui";
import type { Metadata } from "next";
import { Builder } from "@/components/builder/Builder";

export const metadata: Metadata = { title: "Builder" };

export default function BuilderPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Widget builder"
        lead="Pick your account, size, stats and colors. The preview follows every change."
      />
      <Builder />
    </div>
  );
}
