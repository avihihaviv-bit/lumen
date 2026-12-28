"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { loginAction, registerAction, type AuthState } from "@/server/actions/auth";
import { useI18n } from "@/components/providers/i18n";
import { GuestButton } from "./guest-button";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { dict, locale } = useI18n();
  const t = dict.auth;
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "login" ? loginAction : registerAction, undefined);
  const [tz, setTz] = useState("");
  // Kept here because React empties the form after every submit, also a failed one.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const fe = state?.fieldErrors ?? {};
  return (
    <div className="space-y-6">
    <form action={action} className="space-y-4" noValidate>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{mode === "login" ? t.loginTitle : t.registerTitle}</h1>
        <p className="text-fg-muted text-sm mt-1">{mode === "login" ? t.loginSubtitle : t.registerSubtitle}</p>
      </div>
      {state?.error && <Alert tone="danger" title={state.error} />}
      {mode === "register" && (
        <Field label={t.name} htmlFor="name" error={fe.name}>
          <Input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="nickname" required />
        </Field>
      )}
      <Field label={t.email} htmlFor="email" error={fe.email}>
        <Input id="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" dir="ltr" autoComplete="email" required />
      </Field>
      <Field label={t.password} htmlFor="password" error={fe.password} hint={mode === "register" ? t.passwordHint : undefined}>
        <Input id="password" name="password" type="password" dir="ltr" autoComplete={mode === "login" ? "current-password" : "new-password"} required />
      </Field>
      <input type="hidden" name="tz" value={tz} />
      <input type="hidden" name="locale" value={locale} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {mode === "login" ? t.login : t.register}
      </Button>
      <p className="text-sm text-fg-muted text-center">
        {mode === "login" ? t.noAccount : t.haveAccount}{" "}
        <Link className="text-primary font-medium hover:underline" href={mode === "login" ? "/register" : "/login"}>
          {mode === "login" ? t.register : t.login}
        </Link>
      </p>
    </form>
    <div className="flex items-center gap-3 text-xs text-fg-subtle">
      <span className="h-px flex-1 bg-border" />
      או
      <span className="h-px flex-1 bg-border" />
    </div>
    <GuestButton />
    </div>
  );
}
