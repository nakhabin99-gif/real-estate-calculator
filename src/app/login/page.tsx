import { redirect } from "next/navigation";
import { LoginForm } from "../../components/LoginForm";
import { currentUser } from "../../server/auth";
import { DEFAULT_PASSWORD } from "../../server/db";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <main className="login">
      <div className="login-card">
        <div className="logo">
          Пульс<span>проекта</span>
        </div>
        <p className="muted">Сценарное моделирование девелоперского проекта</p>
        <LoginForm />
        {!process.env.SEED_PASSWORD && (
          <p className="hint">
            Локальный доступ: <b>owner</b> (собственник), <b>cfo</b> (финдиректор), <b>sales</b> (коммерческий
            директор). Пароль: <b>{DEFAULT_PASSWORD}</b>
          </p>
        )}
      </div>
    </main>
  );
}
