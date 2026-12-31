/**
 * Savage songs swear, they don't threaten (the master script's limit): a line where the singer says they'll hurt someone
 * comes out, the rest of the song stays. English only; the writer's prompt covers every language. Pure.
 */
const ME = String.raw`\b(?:i['’]?(?:ll|d|m)|i (?:will|want|wanna|could|should|might|oughta|gotta)|(?:we|they)['’]ll|gonna|going to|let me|watch me)\b`;
const WHOSE = String.raw`\b(?:you|your|ya|yer|his|her|their|that|the)\b`;
const PART = String.raw`\b(?:teeth|tooth|face|throat|head|skull|jaw|nose|neck|legs?|knees?|kneecaps?|bones?|ribs?|eyes?|fingers?)\b`;
const THREATS = [
  new RegExp(
    `${ME}.{0,30}\\b(?:smash|punch|kick|break|crack|bash|batter|snap|knock|slit|cut|stamp|stomp|cave)\\w*\\b.{0,12}${WHOSE}.{0,24}${PART}`,
    "i",
  ),
  new RegExp(
    `${ME}.{0,20}\\b(?:stab|shoot|strangle|choke|murder|kill)\\b.{0,12}\\b(?:you|ya|him|her|them)\\b`,
    "i",
  ),
];

export const isThreat = (line: string) => THREATS.some((t) => t.test(line));

export const dropThreats = (lyrics: string) =>
  lyrics
    .split("\n")
    .filter((l) => !isThreat(l))
    .join("\n");
