// GitHub이 맥을 배정하지 못해 시작도 못 하고 취소된 실행을 찾는다.
// 맥이 모자라면 GitHub은 15분쯤 기다리다가 그 실행을 취소한다. 앱이 잘못된 것이 아니므로 한 번 더 청해 본다
// (.github/workflows/ios.yml의 "맥이 배정되지 않은 실행 찾기").
// 같은 가지에 새로 올린 것이 있으면 다시 청하지 않는다. 옛 것을 다시 돌려 봐야 쓸 데가 없고,
// 이 실행이 끝날 때까지 새로 올린 것의 실행이 시작하지 못하고 기다리기 때문이다.
// 쓰는 법: GitHub의 시험 실행 안에서 node scripts/ios-unassigned.mjs
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// 맥이 배정되지 않은 실행에 GitHub이 남기는 알림 글.
// 새로 올린 것에 밀려 취소된 실행도 겉모습은 같아서(취소됨, 맥 없음, 한 단계도 돌지 않음) 이 글로만 가릴 수 있다.
const NOT_ASSIGNED = /was not acquired by Runner/i;

/**
 * 다시 청할 맥의 이름표(runs-on에 적는 이름)를 준다.
 * jobs는 GitHub이 준 실행 목록, annotations는 실행 번호마다 그 실행에 달린 알림 목록이다.
 */
export function unassignedRunners(jobs, annotations) {
  const runners = [];
  for (const job of jobs) {
    if (job.conclusion !== "cancelled") continue;
    const notes = annotations[job.id] ?? [];
    if (!notes.some((note) => NOT_ASSIGNED.test(note.message ?? ""))) continue;
    const runner = job.labels?.[0];
    if (runner && !runners.includes(runner)) runners.push(runner);
  }
  return runners;
}

/**
 * 같은 가지에서 이 실행보다 나중에 청한 실행의 번호를 준다. 하나라도 있으면 이 실행은 새로 올린 것에 밀려난 것이다.
 * run은 이 실행, runs는 GitHub이 준 실행 목록이다.
 */
export function newerRuns(run, runs) {
  return runs
    .filter((other) => other.workflow_id === run.workflow_id && other.head_branch === run.head_branch)
    .filter((other) => other.run_number > run.run_number)
    .map((other) => other.run_number);
}

async function main() {
  const {
    GITHUB_API_URL = "https://api.github.com",
    GITHUB_REPOSITORY,
    GITHUB_RUN_ID,
    GITHUB_RUN_ATTEMPT = "1",
    GITHUB_TOKEN,
    GITHUB_OUTPUT,
  } = process.env;
  if (!GITHUB_REPOSITORY || !GITHUB_RUN_ID || !GITHUB_TOKEN) {
    throw new Error("GitHub의 시험 실행 안에서만 쓸 수 있습니다 (GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_TOKEN이 있어야 함).");
  }
  const get = async (path) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`GitHub이 답하지 않았습니다 (${response.status}): ${path}`);
    return response.json();
  };

  const run = await get(`actions/runs/${GITHUB_RUN_ID}`);
  const { workflow_runs: runs } = await get(
    `actions/workflows/${run.workflow_id}/runs?branch=${encodeURIComponent(run.head_branch)}&per_page=20`,
  );
  const newer = newerRuns(run, runs);
  if (newer.length > 0) {
    console.log(`이 가지에 새로 올린 것이 있어(실행 번호 ${newer.join(", ")}) 이 실행은 다시 청하지 않습니다.`);
    if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, "runners=[]\n");
    return;
  }

  const { jobs } = await get(`actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}/jobs?per_page=100`);
  const annotations = {};
  for (const job of jobs) {
    if (job.conclusion === "cancelled") {
      annotations[job.id] = await get(`check-runs/${job.id}/annotations`);
    }
  }
  for (const job of jobs) {
    const notes = (annotations[job.id] ?? []).map((note) => note.message).join(" / ");
    console.log(`${job.name}: ${job.conclusion ?? job.status}${notes ? ` (${notes})` : ""}`);
  }

  const runners = unassignedRunners(jobs, annotations);
  console.log(
    runners.length > 0
      ? `맥이 배정되지 않은 실행: ${runners.join(", ")}. 한 번 더 청합니다.`
      : "맥이 배정되지 않아 취소된 실행이 없습니다.",
  );
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `runners=${JSON.stringify(runners)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
