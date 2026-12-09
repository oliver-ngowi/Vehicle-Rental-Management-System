'use client';

import { ShieldCheck } from 'lucide-react';
import LookupPage from '@/components/LookupPage';
import { RequirePermission } from '@/components/AppShell';

export default function RolesPage() {
  return (
    <RequirePermission perm="manageEmployees">
      <LookupPage
        title="Staff roles"
        description="Role names are stored once in STAFF_ROLE. Screen permissions follow the four standard roles (Administrator, Rental Officer, Cashier, Maintenance Officer)."
        endpoint="/roles"
        idKey="roleid"
        nameKey="rolename"
        nameField="roleName"
        nameLabel="Role"
        countKey="employeecount"
        icon={ShieldCheck}
        canEdit
        columns={[{ key: 'employeecount', label: 'Employees', num: true }]}
      />
    </RequirePermission>
  );
}
