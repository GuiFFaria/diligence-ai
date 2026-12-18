import { DataRoomScreen } from "@/components/data-room/data-room-screen";
import { AppShell } from "@/components/shell/app-shell";

export const metadata = { title: "Data room · diligence-ai" };

export default function DataRoomPage() {
  return (
    <AppShell>
      <DataRoomScreen />
    </AppShell>
  );
}
