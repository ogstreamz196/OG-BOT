import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AGE_CLOSED, AGE_LATER_KEY, useAge } from "@/hooks/use-age";
import { useProfile } from "@/hooks/use-profile";
import { needsCallName } from "@/lib/call-name";

function ageLater(): boolean {
  try {
    return !!sessionStorage.getItem(AGE_LATER_KEY);
  } catch {
    return false;
  }
}

/** New members get one question at a time: 18 or over, then their name, then whatever the page opens with. */
export function useFirstSteps() {
  const { user } = useAuth();
  const age = useAge();
  const profile = useProfile();
  const [closed, setClosed] = useState(ageLater);
  useEffect(() => {
    const on = () => setClosed(true);
    window.addEventListener(AGE_CLOSED, on);
    return () => window.removeEventListener(AGE_CLOSED, on);
  }, []);
  const ageDone = age.ready && (!!age.band || closed || age.phone);
  const name = needsCallName(
    user,
    profile.data?.display_name,
    profile.isSuccess || profile.isError,
  );
  return {
    /** Ask their name now. Not when the saved one couldn't be read. */
    askName: ageDone && name === true && !profile.isError,
    /** Nothing left to ask, so a start screen may open. */
    settled: !!user && ageDone && (name === false || profile.isError),
  };
}
