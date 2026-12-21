// Worker bots that belong to OG B0T's fleet but run in another OGSTREAMZ app.
// They follow the Gaffer rule in groups (they stay only while OG B0T is there, checked
// through /api/public/gaffer-check) and keep their own job: OG B0T never takes over
// their chats, so they have no AI replies and no signal button.
export type ExternalWorker = {
  name: string;
  username: string;
  job: string;
  home: string;
  groupRule: string;
};

export const EXTERNAL_WORKERS: ExternalWorker[] = [
  {
    name: "CoDUB alerts",
    username: "C_o_D_U_B_bot",
    job: "Sends CoDUB's admin and dev alerts (new requests, payments, safeguarding, builds) to the team.",
    home: "CoDUB (codub.download), hub functions codub-api and codub-telegram",
    groupRule:
      "Stays in a group only while OG B0T and the Boss are both in it; otherwise it says so and leaves.",
  },
];
