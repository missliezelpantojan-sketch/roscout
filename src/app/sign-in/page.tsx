import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign in" };
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ verified?: string; twoFactor?: string }> }) {
  const params = await searchParams;
  return <main><AuthForm mode="sign-in" twoFactor={params.twoFactor === "1"} />{params.verified === "1" && <p style={{ margin: "-38px auto 30px", maxWidth: 440, textAlign: "center", color: "#8de0b8" }}>Email verified. You can sign in now.</p>}<p style={{ textAlign: "center", color: "#8290a6", fontSize: 12 }}><Link href="/appeal" style={{ color: "#a9b8ff" }}>Account restricted? View or submit an appeal</Link> · <Link href="/" style={{ color: "#a9b8ff" }}>Back to RoScout</Link></p></main>;
}
