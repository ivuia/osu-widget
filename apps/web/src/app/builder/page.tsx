import { ButtonLink, EmptyState, PageHeader } from "@haruhimemoe/ui";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Builder" };

export default function BuilderPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Widget builder"
        lead="Pick your account, size, colors and stats, and see the widget as you go."
      />
      <EmptyState
        title="Almost ready"
        action={
          <ButtonLink href="/" variant="secondary">
            Back to the start
          </ButtonLink>
        }
      >
        The builder is the next part being made. The widget itself already works.
      </EmptyState>
    </div>
  );
}
