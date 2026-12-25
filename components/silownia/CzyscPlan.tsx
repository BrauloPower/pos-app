"use client";

import { useEffect } from "react";
import { zapomnijPlan } from "./schowekTreningu";

/** Po wylogowaniu plan treningu znika z telefonu. Niewysłane serie zostają i czekają na tę samą osobę. */
export function CzyscPlan() {
  useEffect(zapomnijPlan, []);
  return null;
}
