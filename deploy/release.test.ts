import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// Run the actual deployment scripts against a private state directory and
// simulated CLI responses. No access to a Docker daemon or VPS is needed.
function rehearsal() {
  const root = mkdtempSync(join(tmpdir(), "kinly-release-"));
  const path = (name: string) => join(root, name);
  const read = (name: string) => readFileSync(path(name), "utf8").trim();
  const shell = (name: string, body: string) =>
    writeFileSync(path(name), "#!/bin/sh\nset -eu\n" + body, { mode: 0o700 });
  shell("curl", 'if [ "$FAILURE" = "proxy" ]; then exit 1; fi; echo ok');
  shell(
    "git",
    'case "$1" in status) echo "$CHANGES";; rev-parse) echo "$REV";; *) exit 1;; esac',
  );
  shell(
    "docker",
    `
 echo "$*" >> "$KINLY_STATE_DIR/log"
 case "$1" in
 image) test -f "$KINLY_STATE_DIR/$3";;
 build) touch "$KINLY_STATE_DIR/$4";;
 compose)
   echo "$KINLY_TAG $*" >> "$KINLY_STATE_DIR/log"
   case "$*" in
     *"backup create "*) test "$FAILURE" != backup;;
     *" printenv KINLY_DOMAIN") echo kinly.example.test;;
     *" config app caddy")
       echo "      BETTER_AUTH_URL: $ORIGIN"
       echo "      KINLY_DOMAIN: kinly.example.test";;
     *" up "*) test "$KINLY_TAG" != "$FAILURE";;
   esac;;
 *) exit 2;;
 esac`,
  );
  function deploy(
    rev: string,
    failure = "",
    rollback = false,
    changes = "",
    origin = "https://kinly.example.test",
  ) {
    const proc = Bun.spawnSync({
      cmd: ["sh", join(import.meta.dir, "deploy.sh"), ...(rollback ? ["rollback"] : [])],
      env: {
        PATH: root + ":/bin:/usr/bin",
        KINLY_STATE_DIR: root,
        REV: rev,
        CHANGES: changes,
        FAILURE: failure,
        ORIGIN: origin,
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    return proc.exitCode;
  }
  return {
    deploy,
    read,
    path,
    [Symbol.dispose]() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

test("a failed backup blocks switching and failed health checks roll back", () => {
  using f = rehearsal();
  expect(f.deploy("alpha", "", false, "?? extra")).toBe(1);
  expect(existsSync(f.path("release"))).toBeFalse();
  expect(f.deploy("alpha", "", false, "", "https://www.example.test")).toBe(1);
  expect(f.read("log")).not.toMatch(/^build| up /m);
  expect(f.deploy("alpha")).toBe(0);
  expect(f.read("release")).toBe("alpha");
  expect(f.deploy("beta", "backup")).not.toBe(0);
  expect(f.read("release")).toBe("alpha");
  expect(f.read("log")).not.toMatch(/beta compose .* up /);
  expect(f.deploy("beta", "beta")).not.toBe(0);
  expect(f.read("release")).toBe("alpha");
  expect(
    f
      .read("log")
      .split("\n")
      .filter((l) => l.includes(" compose ") && l.includes(" up "))
      .at(-1),
  ).toMatch(/alpha compose .* up -d --no-build/);
  expect(f.deploy("beta", "proxy")).not.toBe(0);
  expect(f.read("release")).toBe("alpha");
  expect(f.deploy("beta")).toBe(0);
  expect(f.read("release.previous")).toBe("alpha");
  expect(f.deploy("beta", "", true)).toBe(0);
  expect(f.read("release")).toBe("alpha");
  expect(f.read("release.previous")).toBe("beta");
});
