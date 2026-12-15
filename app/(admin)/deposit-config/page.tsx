import { DepositAccountsManagement } from "@/components/admin/deposit-accounts-management";
import { DepositConfigManagement } from "@/components/admin/deposit-config-management";

export default function DepositConfigPage() {
  return (
    <div className="space-y-6">
      <DepositConfigManagement />
      <DepositAccountsManagement />
    </div>
  );
}
