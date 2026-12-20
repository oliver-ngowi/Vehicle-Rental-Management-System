'use client';

import { Tags } from 'lucide-react';
import LookupPage from '@/components/LookupPage';
import { useAuth } from '@/lib/providers';
import { money } from '@/lib/format';

export default function CategoriesPage() {
  const { can } = useAuth();
  return (
    <LookupPage
      title="Vehicle categories"
      description="Category names are stored once and shared by every vehicle in them (3NF)."
      endpoint="/categories"
      idKey="categoryid"
      nameKey="categoryname"
      nameField="categoryName"
      nameLabel="Category"
      countKey="vehiclecount"
      icon={Tags}
      canEdit={can('editCategories')}
      columns={[
        { key: 'vehiclecount', label: 'Vehicles', num: true },
        { key: 'availablecount', label: 'Available', num: true },
        { key: 'rate', label: 'Daily rates', num: true, render: (r) => (r.minrate == null ? '—' : r.minrate === r.maxrate ? money(r.minrate) : `${money(r.minrate)} – ${money(r.maxrate)}`) },
      ]}
    />
  );
}
