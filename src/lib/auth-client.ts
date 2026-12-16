"use client";

import { createAuthClient } from "better-auth/react";
import { emailOTPClient, inferAdditionalFields, twoFactorClient, usernameClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  plugins: [
    emailOTPClient(),
    usernameClient(),
    inferAdditionalFields({ user: {
      termsAcceptedVersion: { type: "string", required: true },
      privacyAcceptedVersion: { type: "string", required: true },
      cookieAcceptedVersion: { type: "string", required: true }
    } }),
    twoFactorClient({ onTwoFactorRedirect: () => { window.location.replace("/sign-in?twoFactor=1"); } })
  ]
});


