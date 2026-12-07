import Link from "next/link";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function OfflinePage() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-[var(--background)] px-6 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)] mb-5">
        <WifiOff className="size-8" />
      </div>
      <h1 className="text-xl font-bold tracking-tight mb-2">
        İnternet Bağlantısı Yok
      </h1>
      <p className="max-w-sm text-sm text-[var(--muted-foreground)] mb-6">
        Şu anda çevrimdışısınız. Bağlantı sağlandığında verileriniz güncel
        durumuyla yeniden yüklenecektir.
      </p>
      <Button asChild>
        <Link href="/">Yeniden Dene</Link>
      </Button>
    </div>
  );
}
