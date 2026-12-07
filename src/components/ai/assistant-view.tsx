"use client";

import * as React from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Loader2,
  PiggyBank,
  Send,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils/cn";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface MonthlyPlan {
  summaryTitle: string;
  overview: string;
  healthScore: number;
  highlights: string[];
  warnings: string[];
  savingsPlan: Array<{
    category: string;
    action: string;
    estimatedMonthlySaving: string;
  }>;
}

const QUICK_PROMPTS = [
  "Bu ay geçen aya kıyasla ne kadar tasarruf ettim?",
  "En çok hangi kategoriye harcama yaptım ve nereden kısabilirim?",
  "Ay sonuna kadar bütçemi aşmamak için ne önerirsin?",
  "Kredi kartı borcumu nasıl daha hızlı kapatabilirim?",
] as const;

export function AssistantView({
  periodLabel,
  currency,
}: {
  periodLabel: string;
  currency: string;
}) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Merhaba! Canlı hesap bakiyelerinizi, gelir-giderlerinizi ve bütçe durumunuzu analiz edebilirim. Bana finansal durumunuzla ilgili istediğiniz soruyu sorabilirsiniz.",
    },
  ]);
  const [input, setInput] = React.useState("");
  const [chatLoading, setChatLoading] = React.useState(false);

  const [plan, setPlan] = React.useState<MonthlyPlan | null>(null);
  const [planLoading, setPlanLoading] = React.useState(false);

  async function sendMessage(textToSend?: string) {
    const content = (textToSend ?? input).trim();
    if (!content || chatLoading) return;

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content },
    ];
    setMessages(nextMessages);
    setInput("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        reply?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.reply) {
        toast.error(json.error ?? "Asistan yanıt veremedi.");
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: json.reply! },
      ]);
    } catch {
      toast.error("Asistan bağlantısı sırasında hata oluştu.");
    } finally {
      setChatLoading(false);
    }
  }

  async function generateMonthlyPlan() {
    setPlanLoading(true);
    try {
      const res = await fetch("/api/ai/monthly-plan", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        plan?: MonthlyPlan;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.plan) {
        toast.error(json.error ?? "Aylık özet ve tasarruf planı üretilemedi.");
        return;
      }
      setPlan(json.plan);
      toast.success("Kişiselleştirilmiş aylık karne hazır!");
    } catch {
      toast.error("Plan oluşturulurken hata oluştu.");
    } finally {
      setPlanLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Sparkles className="size-6 text-[var(--primary)]" />
            Yapay Zekâ Finans Asistanı
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Aktif dönem ({periodLabel}) • {currency} verilerinize göre canlı
            analiz ve tasarruf planı
          </p>
        </div>
        <Button
          type="button"
          onClick={generateMonthlyPlan}
          disabled={planLoading}
        >
          {planLoading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <PiggyBank className="size-4" />
          )}
          Aylık Karne & Tasarruf Planı Oluştur
        </Button>
      </div>

      {/* Kişiselleştirilmiş Aylık Özet & Tasarruf Planı */}
      {plan && (
        <Card className="border-blue-500/30">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>{plan.summaryTitle}</CardTitle>
                <CardDescription>{plan.overview}</CardDescription>
              </div>
              <Badge
                variant={
                  plan.healthScore >= 75
                    ? "success"
                    : plan.healthScore >= 50
                      ? "warning"
                      : "destructive"
                }
                className="px-3 py-1 text-sm"
              >
                Finansal Sağlık: {plan.healthScore}/100
              </Badge>
            </div>
            <Progress
              value={Math.min(100, Math.max(0, plan.healthScore))}
              className="mt-2"
              indicatorClassName={
                plan.healthScore >= 75
                  ? "bg-emerald-600"
                  : plan.healthScore >= 50
                    ? "bg-amber-500"
                    : "bg-rose-600"
              }
            />
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-xl bg-emerald-500/5 p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-4" />
                  Güçlü Yönler
                </p>
                <ul className="space-y-1.5 text-xs text-[var(--foreground)]">
                  {plan.highlights.map((h, i) => (
                    <li key={i}>• {h}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 rounded-xl bg-amber-500/5 p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="size-4" />
                  Dikkat Edilmesi Gerekenler
                </p>
                <ul className="space-y-1.5 text-xs text-[var(--foreground)]">
                  {plan.warnings.length === 0 ? (
                    <li>• Bu dönem kritik bir harcama uyarısı yok.</li>
                  ) : (
                    plan.warnings.map((w, i) => <li key={i}>• {w}</li>)
                  )}
                </ul>
              </div>
            </div>

            {plan.savingsPlan.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-sm font-semibold">
                  Önerilen Tasarruf Adımları
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {plan.savingsPlan.map((step, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3.5 text-xs"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Badge variant="secondary">{step.category}</Badge>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {step.estimatedMonthlySaving}
                        </span>
                      </div>
                      <p className="text-[var(--foreground)]">{step.action}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Kişisel Finans Danışmanı Sohbeti */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-5 text-[var(--primary)]" />
            Kişisel Finans Danışmanı
          </CardTitle>
          <CardDescription>
            Harcamalarınız, tasarruf oranınız ve bütçeleriniz hakkında soru
            sorun.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={chatLoading}
                onClick={() => void sendMessage(q)}
                className="rounded-full border border-[var(--border)] bg-[var(--secondary)]/60 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--secondary)]"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex",
                  m.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                    m.role === "user"
                      ? "bg-[var(--primary)] text-white"
                      : "border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]",
                  )}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                <Loader2 className="size-4 animate-spin" />
                Finansal verileriniz analiz ediliyor...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Finansal durumunuzla ilgili bir soru sorun..."
              disabled={chatLoading}
            />
            <Button type="submit" disabled={chatLoading || !input.trim()}>
              {chatLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              Sor
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
