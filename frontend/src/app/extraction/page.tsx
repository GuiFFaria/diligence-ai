import { ExtractionScreen } from "@/components/extraction/extraction-screen";
import { AppShell } from "@/components/shell/app-shell";

export const metadata = { title: "Extraction · diligence-ai" };

export default function ExtractionPage() {
  return (
    <AppShell>
      <ExtractionScreen />
    </AppShell>
  );
}
