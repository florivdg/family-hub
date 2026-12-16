import type { Profile } from "./household.ts";

export function parentCommand(args: string[], list: Profile[]) {
  if (args.length === 1 && args[0] === "--list")
    return { action: "list" as const };
  const importing = args[0] === "--import-chat";
  const slot = importing ? args[1] : args[0];
  if (
    args.length !== 2 ||
    !/^\d+$/.test(slot) ||
    (!importing && !args[1].includes("@"))
  )
    throw new Error(
      "bun run parent [--local] --list | --import-chat <Profilnummer> | <Profilnummer> <E-Mail>",
    );
  const profile = list[Number(slot)];
  if (profile?.role !== "parent")
    throw new Error("Bitte ein Elternprofil auswählen.");
  if (importing) return { action: "import" as const, profile };
  return { action: "create" as const, profile, email: args[1] };
}
