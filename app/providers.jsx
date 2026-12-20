"use client";

import { UnitProvider } from "@/components/UnitContext";
import { GerakPopup } from "@/components/Gerak";

export default function Providers({ children }) {
  return (
    <UnitProvider>
      <GerakPopup />
      {children}
    </UnitProvider>
  );
}
