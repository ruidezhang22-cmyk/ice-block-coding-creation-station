"use client";

import { useContext } from "react";
import { JourneyContext } from "./JourneyProvider";

export function useJourney() {
  const value = useContext(JourneyContext);
  if (!value) throw new Error("useJourney must be used inside JourneyProvider");
  return value;
}

