import { SettlementOverview } from "@/components/admin/settlement-overview";
import { parseSettlementPeriod } from "@/lib/admin/settlement-period";

export default async function SettlementPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <SettlementOverview initialPeriod={parseSettlementPeriod(await searchParams)} />
  );
}
