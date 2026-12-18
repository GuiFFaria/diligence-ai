import { ReviewScreen } from "@/components/review/review-screen";
import { AppShell } from "@/components/shell/app-shell";

export const metadata = { title: "Review queue · diligence-ai" };

export default function ReviewPage() {
  return (
    <AppShell>
      <ReviewScreen />
    </AppShell>
  );
}
