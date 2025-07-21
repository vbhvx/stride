export interface HelpArticle {
  id: string;
  title: string;
  category: "Getting started" | "Goals and evidence" | "Reviews and coaching" | "Account and security" | "Billing and plans";
  body: string;
}

export const HELP_ARTICLES: HelpArticle[] = [
  { id: "first-goal", category: "Getting started", title: "Set your first goal", body: "Open Goals and Milestones, choose New goal, pick a category and measurement method, and add milestones. Your manager can agree or comment before it becomes active." },
  { id: "roles", category: "Getting started", title: "Roles: employee, manager and HR", body: "Employees see their own records. Managers also see their direct reports. HR admins and organization admins see the whole organization. Restricted manager notes are never shown to the employee they are about." },
  { id: "invite", category: "Getting started", title: "Invite your team", body: "Organization admins and HR admins open Team, enter an email and a role, and Stride emails an invitation link. The person sets a password and lands in your organization with the role you chose. Plans limit how many people you can have." },
  { id: "evidence", category: "Goals and evidence", title: "Log work evidence", body: "Open Work Evidence and add a record with its type, source and visibility. Evidence shows its provenance and verification status so reviewers know how much weight to give it." },
  { id: "visibility", category: "Goals and evidence", title: "Who can see an evidence record?", body: "Choose shared (employee and manager), manager only, or HR only. The employee can never read restricted manager notes." },
  { id: "reviews", category: "Reviews and coaching", title: "How review cycles work", body: "HR opens a cycle, employees submit self-reviews, managers assess with linked evidence, then reviews are finalized. Every amendment keeps a version history." },
  { id: "ai", category: "Reviews and coaching", title: "Governed AI features", body: "AI summaries cite the evidence they used and are always marked for human review. They never score promotions. Admins can turn AI off for the organization in Settings, and each plan has a monthly run allowance." },
  { id: "verify-email", category: "Account and security", title: "Verify your email", body: "Use the link in the verification email, or choose Resend from the banner at the top of the app. You need a verified email to create API keys and to turn on emailed sign-in codes." },
  { id: "2fa", category: "Account and security", title: "Turn on two-factor authentication", body: "Open Security. Add the setup key to an authenticator app, enter the code, and save your recovery codes. You can also turn on emailed codes once your email is verified." },
  { id: "recovery", category: "Account and security", title: "Lost your authenticator?", body: "On the two-factor screen choose Recovery code and enter one of the codes you saved. Each code works once. Regenerate a fresh set in Security afterwards." },
  { id: "forgot", category: "Account and security", title: "Reset a forgotten password", body: "Choose Forgot password on the login page and enter your email. The link works once, expires in an hour, and signs you out everywhere when you set a new password." },
  { id: "delete", category: "Account and security", title: "Deactivate or delete your account", body: "Deactivating keeps your data and signs you out everywhere; logging in offers to reactivate. Deleting permanently removes your goals, evidence, feedback, reviews and keys. Both ask for your password. The last admin of an organization with other people must hand over admin first." },
  { id: "plans", category: "Billing and plans", title: "Plans and limits", body: "Free, Team and Business differ only by usage limits: people, governed AI runs a month, and API keys. Every module is available on every plan. Billing in this build is simulated: no money moves." },
  { id: "demo", category: "Billing and plans", title: "What is demo mode?", body: "Demo mode is a shared sample organization with example people so you can look around without signing up. It is read-and-explore for account, security and billing changes. Create your own account for a private organization." },
];
