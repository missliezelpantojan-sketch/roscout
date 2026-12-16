"use client";

import { createAuthClient } from "better-auth/react";
import { emailOTPClient, inferAdditionalFields, twoFactorClient, usernameClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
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


