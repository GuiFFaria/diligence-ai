import { AskScreen } from "@/components/ask/ask-screen";
import { AppShell } from "@/components/shell/app-shell";

export default function Home() {
  return (
    <AppShell>
      <AskScreen />
    </AppShell>
  );
}
