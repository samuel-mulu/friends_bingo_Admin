import { SettlementAccountDetail } from "@/components/admin/settlement-account-detail";
import { parseSettlementPeriod } from "@/lib/admin/settlement-period";

export default async function SettlementAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { key } = await params;
  return (
    <SettlementAccountDetail
      accountKey={decodeURIComponent(key)}
      initialPeriod={parseSettlementPeriod(await searchParams)}
    />
  );
}
