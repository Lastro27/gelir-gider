import { Wallet } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh flex flex-col justify-center bg-[var(--background)] px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm">
            <Wallet className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Kasa Finans</h1>
            <p className="text-sm text-[var(--muted-foreground)]">
              Kişisel gelir, gider ve bütçe yönetimi
            </p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
