import type { Profile } from "./household.ts";

const usage =
  "bun run parent [--local] --list | --import-chat <Profilnummer> | <Profilnummer> <E-Mail> | --reset-password <Profilnummer> | --recover-account <Profilnummer> --remove-factors";

function parent(slot: string, list: Profile[]) {
  if (!/^\d+$/.test(slot)) throw new Error(usage);
  const profile = list[Number(slot)];
  if (profile?.role !== "parent" || profile.person !== Number(slot))
    throw new Error("Bitte ein Elternprofil auswählen.");
  return profile;
}

export function parentCommand(args: string[], list: Profile[]) {
  const [first, second, third] = args;
  if (args.length === 1 && first === "--list") return { action: "list" as const };
  if (args.length === 3 && first === "--recover-account" && third === "--remove-factors")
    return { action: "recover" as const, profile: parent(second, list) };
  if (args.length !== 2) throw new Error(usage);
  if (first === "--reset-password")
    return { action: "reset" as const, profile: parent(second, list) };
  if (first === "--import-chat")
    return { action: "import" as const, profile: parent(second, list) };
  if (!second.includes("@")) throw new Error(usage);
  return { action: "create" as const, profile: parent(first, list), email: second };
}
