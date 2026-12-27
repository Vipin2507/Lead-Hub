import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authorizeCredentials } from "@/lib/auth/login";
import { revokeSession } from "@/lib/auth/session";
import { sessionMaxAgeSeconds } from "@/lib/auth/session";
import { applyAuthUrl } from "@/lib/auth/url";

applyAuthUrl();

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: sessionMaxAgeSeconds,
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: (credentials, request) => authorizeCredentials(credentials, request),
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.sessionId = user.sessionId;
        token.mustChangePassword = user.mustChangePassword;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role === "ADMIN" ? "ADMIN" : "EXECUTIVE";
        session.user.sessionId = typeof token.sessionId === "string" ? token.sessionId : "";
        session.user.mustChangePassword = token.mustChangePassword === true;
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && typeof message.token?.sessionId === "string") {
        await revokeSession(message.token.sessionId);
      }
    },
  },
});
