import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff Sign In",
  description:
    "Sign in to Smart School Office to access your Principal, Front-Office Admin, or Faculty workspace.",
  alternates: {
    canonical: "/login",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
