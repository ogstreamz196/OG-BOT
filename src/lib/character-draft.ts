import type { WizardDraft } from "@/components/library/CreateNowWizard";
import type { Character } from "@/content/characters";

/** The song wizard's answers with this character's story started; the name is left for the person making it. */
export function characterDraft(c: Pick<Character, "story">): WizardDraft {
  return {
    title: "",
    subjectName: "",
    description: c.story,
    styles: ["Rap"],
    gender: "Mix voice",
    languages: [],
    vocalsOnly: false,
    beatPath: "",
    beatName: "",
    targetMinutes: 3,
    isPublic: true,
  };
}
