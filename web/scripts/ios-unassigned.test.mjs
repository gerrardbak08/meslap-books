import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { newerRuns, unassignedRunners } from "./ios-unassigned.mjs";

// GitHub이 실제로 돌려준 모양에서 쓰는 것만 남겼다 (2026-12-25).
// 맥이 배정되지 않은 실행과 새로 올린 것에 밀려 취소된 실행은 알림 글 말고는 똑같이 생겼다.
const job = (id, runner, conclusion = "cancelled") => ({
  id,
  name: `가상 아이폰에서 실행 (${runner})`,
  status: "completed",
  conclusion,
  labels: [runner],
  runner_id: conclusion === "cancelled" ? 0 : 1000001514,
  runner_name: conclusion === "cancelled" ? "" : "GitHub Actions 1000001514",
  steps: [],
});

const note = (message, level = "failure") => ({ annotation_level: level, title: "", message });
const NOT_ASSIGNED = note("The job was not acquired by Runner of type hosted even after multiple attempts");
const BUSY = note("Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.", "notice");
const NEWER_PUSH = note("Canceling since a higher priority waiting request for ios-refs/heads/claude/project-thread-f5tccr exists");
const TOO_LONG = note("The job has exceeded the maximum execution time of 60m0s");

test("맥이 배정되지 않아 취소된 실행은 다시 청할 것으로 고른다", () => {
  const jobs = [job(160007213044, "macos-26"), job(160007213309, "xcode-27")];
  const notes = { 160007213044: [NOT_ASSIGNED, BUSY], 160007213309: [NOT_ASSIGNED] };
  assert.deepEqual(unassignedRunners(jobs, notes), ["macos-26", "xcode-27"]);
});

test("끝까지 돌아간 실행은 고르지 않는다", () => {
  const jobs = [job(159977363250, "macos-26"), job(159977363737, "xcode-27", "success")];
  const notes = { 159977363250: [NOT_ASSIGNED, BUSY] };
  assert.deepEqual(unassignedRunners(jobs, notes), ["macos-26"]);
});

test("새로 올린 것에 밀려 취소된 실행은 고르지 않는다", () => {
  const jobs = [job(159889731125, "macos-26"), job(159889731483, "xcode-27")];
  const notes = { 159889731125: [NEWER_PUSH, BUSY], 159889731483: [NEWER_PUSH] };
  assert.deepEqual(unassignedRunners(jobs, notes), []);
});

test("돌다가 실패했거나 시간이 넘어 멈춘 실행은 고르지 않는다", () => {
  const jobs = [job(1, "macos-26", "failure"), job(2, "xcode-27")];
  const notes = { 1: [note("Process completed with exit code 1.")], 2: [TOO_LONG] };
  assert.deepEqual(unassignedRunners(jobs, notes), []);
});

test("실패한 실행에 같은 알림 글이 있어도 취소된 것이 아니면 고르지 않는다", () => {
  assert.deepEqual(unassignedRunners([job(1, "macos-26", "failure")], { 1: [NOT_ASSIGNED] }), []);
});

test("알림을 읽지 못한 실행은 고르지 않는다", () => {
  assert.deepEqual(unassignedRunners([job(1, "macos-26")], {}), []);
});

test("아직 끝나지 않은 실행은 고르지 않는다", () => {
  const running = { ...job(1, "ubuntu-latest", "success"), status: "in_progress", conclusion: null };
  assert.deepEqual(unassignedRunners([running], {}), []);
});

// 새로 올린 것에 밀려난 실행인지 보기.
// 2026-12-26 실행 51827131498에서 있었던 일: 맥 하나는 배정받지 못해 취소됐고, 다른 맥은 돌던 중에 새로 올린 것에 밀려
// 취소됐다. 그런데 배정받지 못한 쪽을 다시 청하는 바람에, 밀려난 실행이 끝나지 않아 새로 올린 것의 실행이 그 뒤에서 기다렸다.
const workflowRun = (id, number, more = {}) => ({ id, run_number: number, workflow_id: 5, head_branch: "claude/some-work", status: "completed", ...more });

test("같은 가지에 나중에 청한 실행이 있으면 그 번호를 알려 준다", () => {
  const mine = workflowRun(77, 40, { status: "in_progress" });
  const runs = [workflowRun(79, 41, { status: "pending" }), mine, workflowRun(70, 39)];
  assert.deepEqual(newerRuns(mine, runs), [41]);
});

test("먼저 청한 실행과 자기 자신은 나중 것으로 세지 않는다", () => {
  const mine = workflowRun(77, 40, { status: "in_progress" });
  assert.deepEqual(newerRuns(mine, [mine, workflowRun(70, 39), workflowRun(60, 38)]), []);
  assert.deepEqual(newerRuns(mine, []), []);
});

test("다른 가지나 다른 작업의 실행은 세지 않는다", () => {
  const mine = workflowRun(77, 40, { status: "in_progress" });
  const runs = [workflowRun(79, 41, { head_branch: "master" }), workflowRun(80, 42, { workflow_id: 6 })];
  assert.deepEqual(newerRuns(mine, runs), []);
});

// 명령으로 돌렸을 때: GitHub에 묻고, 다음 단계가 읽을 자리(GITHUB_OUTPUT)에 맥 이름 목록을 적는다.
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "ios-unassigned.mjs");

function run(pages) {
  return new Promise((resolve) => {
    const asked = [];
    const server = createServer((request, response) => {
      asked.push({ url: request.url, token: request.headers.authorization });
      const body = pages[request.url];
      response.writeHead(body ? 200 : 404, { "content-type": "application/json" });
      response.end(JSON.stringify(body ?? { message: "Not Found" }));
    });
    server.listen(0, "127.0.0.1", () => {
      const output = join(mkdtempSync(join(tmpdir(), "unassigned-")), "output.txt");
      const env = {
        PATH: process.env.PATH,
        GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
        GITHUB_REPOSITORY: "someone/books",
        GITHUB_RUN_ID: "77",
        GITHUB_RUN_ATTEMPT: "1",
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: output,
      };
      execFile(process.execPath, [SCRIPT], { env }, (error, stdout, stderr) => {
        server.close();
        let written = "";
        try {
          written = readFileSync(output, "utf8");
        } catch {
          // 적지 못했으면 빈 글로 둔다.
        }
        resolve({ code: error ? error.code : 0, stdout, stderr, written, asked });
      });
    });
  });
}

const RUN_URL = "/repos/someone/books/actions/runs/77";
const RUNS_URL = "/repos/someone/books/actions/workflows/5/runs?branch=claude%2Fsome-work&per_page=20";
const JOBS_URL = "/repos/someone/books/actions/runs/77/attempts/1/jobs?per_page=100";
const MINE = workflowRun(77, 40, { status: "in_progress" });
// 이 가지에서 가장 나중에 청한 실행이 이 실행일 때 GitHub이 주는 답.
const NEWEST = { [RUN_URL]: MINE, [RUNS_URL]: { total_count: 2, workflow_runs: [MINE, workflowRun(70, 39)] } };

test("명령: 맥이 배정되지 않은 실행의 맥 이름을 다음 단계에 넘긴다", async () => {
  const result = await run({
    ...NEWEST,
    [JOBS_URL]: { total_count: 2, jobs: [job(11, "macos-26"), job(12, "xcode-27", "success")] },
    "/repos/someone/books/check-runs/11/annotations": [NOT_ASSIGNED, BUSY],
  });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.written, 'runners=["macos-26"]\n');
  assert.match(result.stdout, /macos-26/);
  // 끝까지 돌아간 실행의 알림은 묻지 않는다.
  assert.deepEqual(
    result.asked.map((request) => request.url),
    [RUN_URL, RUNS_URL, JOBS_URL, "/repos/someone/books/check-runs/11/annotations"],
  );
  assert.ok(result.asked.every((request) => request.token === "Bearer test-token"));
});

test("명령: 다시 청할 것이 없으면 빈 목록을 넘긴다", async () => {
  const result = await run({
    ...NEWEST,
    [JOBS_URL]: { total_count: 2, jobs: [job(11, "macos-26"), job(12, "xcode-27")] },
    "/repos/someone/books/check-runs/11/annotations": [NEWER_PUSH, BUSY],
    "/repos/someone/books/check-runs/12/annotations": [NEWER_PUSH],
  });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.written, "runners=[]\n");
});

test("명령: 새로 올린 것에 밀려난 실행이면, 맥이 배정되지 않은 일이 있어도 다시 청하지 않는다", async () => {
  const result = await run({
    [RUN_URL]: MINE,
    [RUNS_URL]: { total_count: 3, workflow_runs: [workflowRun(79, 41, { status: "pending" }), MINE, workflowRun(70, 39)] },
    [JOBS_URL]: { total_count: 2, jobs: [job(11, "xcode-27"), job(12, "macos-26-intel")] },
    "/repos/someone/books/check-runs/11/annotations": [NOT_ASSIGNED],
    "/repos/someone/books/check-runs/12/annotations": [NEWER_PUSH, note("The operation was canceled.")],
  });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.written, "runners=[]\n");
  assert.match(result.stdout, /새로 올린 것이 있어/);
  assert.match(result.stdout, /41/);
});

test("명령: 밀려났는지 GitHub이 답하지 않으면 실패로 끝나고 아무것도 넘기지 않는다", async () => {
  const result = await run({
    [RUN_URL]: MINE,
    [JOBS_URL]: { total_count: 1, jobs: [job(11, "xcode-27")] },
    "/repos/someone/books/check-runs/11/annotations": [NOT_ASSIGNED],
  });
  assert.equal(result.code, 1);
  assert.equal(result.written, "");
  assert.match(result.stderr, /404/);
});

test("명령: GitHub이 답하지 않으면 실패로 끝나고 아무것도 넘기지 않는다", async () => {
  const result = await run({});
  assert.equal(result.code, 1);
  assert.equal(result.written, "");
  assert.match(result.stderr, /404/);
});
