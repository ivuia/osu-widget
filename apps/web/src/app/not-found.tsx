import { ButtonLink, PageHeader } from "@haruhimemoe/ui";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageHeader
      title="Page not found"
      lead="This page doesn't exist. The link may be old."
      actions={<ButtonLink href="/">Go to the start</ButtonLink>}
    />
  );
}
