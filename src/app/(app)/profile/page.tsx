import type { Metadata } from "next";
import { ProfileForm } from "@/components/account/profile-form";

export const metadata: Metadata = {
  title: "Profile",
};

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Account</p>
        <h1 className="text-heading font-medium tracking-tight">Edit profile</h1>
        <p className="text-text-muted">Update your name or change the password you use to sign in.</p>
      </header>
      <ProfileForm />
    </div>
  );
}
