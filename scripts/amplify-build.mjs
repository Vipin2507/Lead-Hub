import { spawnSync } from "node:child_process";

function run(args) {
  const result =
    process.platform === "win32"
      ? spawnSync(`npx ${args.join(" ")}`, {
          stdio: "inherit",
          shell: true,
          env: process.env,
        })
      : spawnSync("npx", args, {
          stdio: "inherit",
          env: process.env,
        });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Amplify cannot migrate or start Lead Hub.");
  process.exit(1);
}

run(["prisma", "generate"]);
run(["prisma", "migrate", "deploy"]);
run(["@aws-amplifygen3/adapter-nextjs", "build"]);
