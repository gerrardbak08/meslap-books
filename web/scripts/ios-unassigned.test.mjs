import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { unassignedRunners } from "./ios-unassigned.mjs";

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

const JOBS_URL = "/repos/someone/books/actions/runs/77/attempts/1/jobs?per_page=100";

test("명령: 맥이 배정되지 않은 실행의 맥 이름을 다음 단계에 넘긴다", async () => {
  const result = await run({
    [JOBS_URL]: { total_count: 2, jobs: [job(11, "macos-26"), job(12, "xcode-27", "success")] },
    "/repos/someone/books/check-runs/11/annotations": [NOT_ASSIGNED, BUSY],
  });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.written, 'runners=["macos-26"]\n');
  assert.match(result.stdout, /macos-26/);
  // 끝까지 돌아간 실행의 알림은 묻지 않는다.
  assert.deepEqual(
    result.asked.map((request) => request.url),
    [JOBS_URL, "/repos/someone/books/check-runs/11/annotations"],
  );
  assert.ok(result.asked.every((request) => request.token === "Bearer test-token"));
});

test("명령: 다시 청할 것이 없으면 빈 목록을 넘긴다", async () => {
  const result = await run({
    [JOBS_URL]: { total_count: 2, jobs: [job(11, "macos-26"), job(12, "xcode-27")] },
    "/repos/someone/books/check-runs/11/annotations": [NEWER_PUSH, BUSY],
    "/repos/someone/books/check-runs/12/annotations": [NEWER_PUSH],
  });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.written, "runners=[]\n");
});

test("명령: GitHub이 답하지 않으면 실패로 끝나고 아무것도 넘기지 않는다", async () => {
  const result = await run({});
  assert.equal(result.code, 1);
  assert.equal(result.written, "");
  assert.match(result.stderr, /404/);
});
