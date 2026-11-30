"use client";

import { useEffect } from "react";
import { markRegistrationOpenedAction } from "@/server/actions/registration";

/** Opening a submitted application clears its «جديد» in the list. Renders nothing. */
export function MarkRegistrationOpened({ id }: { id: string }) {
  useEffect(() => {
    void markRegistrationOpenedAction(id);
  }, [id]);
  return null;
}
