"use client";

import { useState, type FormEvent } from "react";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login: form.get("login"), password: form.get("password") }),
    }).catch(() => null);
    if (response?.ok) {
      window.location.assign("/");
      return;
    }
    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "Сервер недоступен");
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="login-form">
      <label>
        Логин
        <input name="login" autoComplete="username" required autoFocus />
      </label>
      <label>
        Пароль
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? "Вход…" : "Войти"}
      </button>
    </form>
  );
}
