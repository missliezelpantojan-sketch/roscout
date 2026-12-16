import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account" };
export default function SignUpPage() { return <main><AuthForm mode="sign-up" /><p style={{ textAlign: "center", color: "#8290a6", fontSize: 12 }}><Link href="/" style={{ color: "#a9b8ff" }}>Back to RoScout</Link></p></main>; }
