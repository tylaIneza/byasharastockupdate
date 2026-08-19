"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api-client";
import type { PermissionMatrix } from "@/lib/permissions";
import type { Role } from "@prisma/client";

export interface MeResponse {
  user: { id: string; name: string; email: string; role: Role };
  permissions: PermissionMatrix;
}

export function useMe() {
  const [data, setData] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiGet<MeResponse>("/api/me")
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { me: data, loading };
}
