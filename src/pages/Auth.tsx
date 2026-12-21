import { useState, useEffect } from "react";
import { googleSignIn } from "@/lib/googleSignIn";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { logActivity } from "@/lib/activityLogger";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { motion } from "framer-motion";
import { ModernPage } from "@/components/modern/ModernPage";
import { ModernLogo } from "@/components/modern/ModernHeader";
import { APP_PREVIEW_IDS } from "@/data/previewManifest";
import { BTN_PRIMARY, FOCUS_RING } from "@/components/modern/styles";
import { cn } from "@/lib/utils";

const signUpSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  fullName: z.string().min(2, "Name must be at least 2 characters"),
  phone: z.string().min(5, "Phone number is required"),
  company: z.string().min(1, "Company / School name is required"),
  jobTitle: z.string().min(1, "Job title / Role is required"),
  location: z.string().min(1, "Location is required"),
});

const signInSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const Auth = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const startOnSignup = new URLSearchParams(location.search).get("mode") === "signup";

  // Capture intended destination from guard navigation state
  useEffect(() => {
    const from = (location.state as { from?: string } | null)?.from;
    if (from) {
      try { localStorage.setItem("auth_redirect_to", from); } catch { /* ignore */ }
    }
  }, [location.state]);

  useEffect(() => {
    if (user) navigate("/auth/callback", { replace: true });
  }, [user, navigate]);

  const [signUpData, setSignUpData] = useState({
    email: "", password: "", fullName: "", phone: "", company: "", jobTitle: "", location: "",
  });
  const [signInData, setSignInData] = useState({ email: "", password: "" });

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const validated = signUpSchema.parse(signUpData);
      const { data, error } = await supabase.auth.signUp({
        email: validated.email,
        password: validated.password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: {
            full_name: validated.fullName,
            display_name: validated.fullName.split(" ")[0],
            phone_number: validated.phone,
            company: validated.company,
            job_title: validated.jobTitle,
            location: validated.location,
          },
        },
      });
      if (error) {
        toast({ title: "Sign up failed", description: error.message, variant: "destructive" });
      } else {
        // Update the profile with extra details after signup
        if (data?.user) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            phone_number: validated.phone,
            company: validated.company,
            job_title: validated.jobTitle,
            location: validated.location,
            full_name: validated.fullName,
            display_name: validated.fullName.split(" ")[0],
            email: validated.email,
          });
        }
        logActivity("signup", { method: "email", email: validated.email });
        toast({ title: "Account created!", description: "Welcome to EZYOURLIFE." });
      }
    } catch (error) {
      if (error instanceof z.ZodError) toast({ title: "Validation error", description: error.errors[0].message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const validated = signInSchema.parse(signInData);
      const { error } = await supabase.auth.signInWithPassword({ email: validated.email, password: validated.password });
      if (error) toast({ title: "Sign in failed", description: "Invalid email or password.", variant: "destructive" });
    } catch (error) {
      if (error instanceof z.ZodError) toast({ title: "Validation error", description: error.errors[0].message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    const { error } = await googleSignIn(`${window.location.origin}/auth/callback`);
    if (error) toast({ title: "Sign in failed", description: error.message, variant: "destructive" });
  };

  const handleAppleSignIn = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "apple",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) toast({ title: "Sign in failed", description: error.message, variant: "destructive" });
  };

  return (
    <ModernPage main chrome={false}>
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,600px)_1fr]">
        {/* Left: the form, on black. */}
        <div className="flex min-h-screen flex-col px-6 pb-10 pt-8 sm:px-12 lg:px-16">
          <div className="flex items-center justify-between">
            <Link to="/" aria-label="EZYOURLIFE home" className={cn("rounded-xl", FOCUS_RING)}>
              <ModernLogo />
            </Link>
            <Link to="/" className="text-sm text-muted-foreground transition hover:text-foreground">
              Back to home
            </Link>
          </div>

          <motion.div className="mx-auto mt-12 w-full max-w-[440px] flex-1 space-y-6 lg:mx-0 lg:mt-16" initial="initial" animate="animate" variants={staggerContainer}>
            <motion.div variants={fadeInUp} transition={{ duration: 0.4 }}>
              <p className="max-w-sm text-lg leading-snug text-muted-foreground">One store for every job: bills, posts, photos, websites and cards. You think it, the app gets it done.</p>
              <h1 className="mt-8 font-display text-4xl font-bold tracking-[-0.03em] sm:text-[44px]">{startOnSignup ? "Create your account" : "Welcome back"}</h1>
              <p className="mt-2 text-[15px] text-muted-foreground">
                {startOnSignup ? "New accounts get 100 free credits. No card needed." : "Sign in, or create a free account and get 100 credits."}
              </p>
            </motion.div>

            <motion.div variants={fadeInUp} transition={{ duration: 0.4, delay: 0.05 }} className="space-y-3">
              <button type="button" onClick={handleGoogleSignIn} disabled={isLoading} className={cn("flex h-12 w-full items-center justify-center gap-3 rounded-full bg-white text-[15px] font-semibold text-[#0A0A0C] transition hover:bg-white/90 disabled:opacity-60", FOCUS_RING)}>
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden><path fill="#0A0A0C" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#0A0A0C" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#0A0A0C" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#0A0A0C" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                Continue with Google
              </button>
              <button type="button" onClick={handleAppleSignIn} disabled={isLoading} className={cn("flex h-12 w-full items-center justify-center gap-3 rounded-full border border-border bg-[#111116] text-[15px] font-semibold transition hover:bg-secondary disabled:opacity-60", FOCUS_RING)}>
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
                Continue with Apple
              </button>
            </motion.div>

            <motion.div variants={fadeInUp} transition={{ duration: 0.4, delay: 0.1 }} className="flex items-center gap-4 text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
            </motion.div>

            <motion.div variants={fadeInUp} transition={{ duration: 0.4, delay: 0.15 }}>
              <Tabs defaultValue={startOnSignup ? "signup" : "signin"} className="w-full">
              <TabsList className="grid h-11 w-full grid-cols-2 rounded-full border-0 bg-[#111116] p-1 shadow-none">
                <TabsTrigger value="signin" className="rounded-full data-[state=active]:bg-primary data-[state=active]:text-white">Sign in</TabsTrigger>
                <TabsTrigger value="signup" className="rounded-full data-[state=active]:bg-primary data-[state=active]:text-white">Create account</TabsTrigger>
              </TabsList>
              <TabsContent value="signin" className="space-y-4 mt-6">
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signin-email">Email</Label>
                    <Input id="signin-email" type="email" placeholder="you@example.com" value={signInData.email} onChange={(e) => setSignInData({ ...signInData, email: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signin-password">Password</Label>
                    <Input id="signin-password" type="password" placeholder="••••••••" value={signInData.password} onChange={(e) => setSignInData({ ...signInData, password: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                  </div>
                  <button type="submit" disabled={isLoading} className={cn(BTN_PRIMARY, "h-12 w-full disabled:opacity-60")}>
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in"}
                  </button>
                </form>
              </TabsContent>
              <TabsContent value="signup" className="space-y-4 mt-6">
                <form onSubmit={handleSignUp} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-name">Full name *</Label>
                    <Input id="signup-name" placeholder="Your full name" value={signUpData.fullName} onChange={(e) => setSignUpData({ ...signUpData, fullName: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email *</Label>
                    <Input id="signup-email" type="email" placeholder="you@example.com" value={signUpData.email} onChange={(e) => setSignUpData({ ...signUpData, email: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Password *</Label>
                    <Input id="signup-password" type="password" placeholder="••••••••" value={signUpData.password} onChange={(e) => setSignUpData({ ...signUpData, password: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                    <p className="text-xs text-muted-foreground">Minimum 6 characters</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-phone">Mobile number *</Label>
                    <Input id="signup-phone" type="tel" placeholder="+91 98765 43210" value={signUpData.phone} onChange={(e) => setSignUpData({ ...signUpData, phone: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="signup-company">Business or school *</Label>
                      <Input id="signup-company" placeholder="Sharma Sweets" value={signUpData.company} onChange={(e) => setSignUpData({ ...signUpData, company: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signup-job">Your role *</Label>
                      <Input id="signup-job" placeholder="Owner" value={signUpData.jobTitle} onChange={(e) => setSignUpData({ ...signUpData, jobTitle: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-location">Location *</Label>
                    <Input id="signup-location" placeholder="Indore, India" value={signUpData.location} onChange={(e) => setSignUpData({ ...signUpData, location: e.target.value })} required disabled={isLoading} className="h-12 rounded-full border-border bg-[#111116] px-5" />
                  </div>
                  <button type="submit" disabled={isLoading} className={cn(BTN_PRIMARY, "h-12 w-full disabled:opacity-60")}>
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create my free account"}
                  </button>
                </form>
              </TabsContent>
            </Tabs>
            </motion.div>

            <motion.p variants={fadeInUp} transition={{ duration: 0.4, delay: 0.2 }} className="text-xs text-muted-foreground">
              By continuing, you agree to our <Link to="/terms" className="underline underline-offset-2">Terms and conditions</Link> and <Link to="/refund-policy" className="underline underline-offset-2">Refund policy</Link>.
            </motion.p>
          </motion.div>
        </div>

        {/* Right: real app pictures in three slowly moving columns (desktop). */}
        <AuthWall />
      </div>
    </ModernPage>
  );
};

/** Three columns of app pictures drifting up and down, like a film reel of the store. Decorative. */
function AuthWall() {
  const pics = [...APP_PREVIEW_IDS].map((id) => `/app-previews/${id}.webp`);
  const cols = [0, 1, 2].map((c) => pics.filter((_, i) => i % 3 === c).slice(0, 7));
  return (
    <div aria-hidden className="relative hidden overflow-hidden lg:block">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_30%_20%,rgb(139_92_246/0.25),transparent_70%)]" />
      <div className="grid h-full grid-cols-3 gap-4 p-4 [mask-image:linear-gradient(to_bottom,transparent,#000_8%,#000_92%,transparent)]">
        {cols.map((col, c) => (
          <div key={c} className="overflow-hidden">
            <div
              className="flex flex-col gap-4 motion-safe:animate-[ez-col_60s_linear_infinite]"
              style={{ animationDirection: c === 1 ? "reverse" : "normal", animationDuration: `${55 + c * 12}s` }}
            >
              {[...col, ...col].map((src, i) => (
                <div key={i} className="aspect-video shrink-0 overflow-hidden rounded-[20px] border border-white/10 bg-zinc-900">
                  <img src={src} alt="" loading={i < 3 ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Auth;
