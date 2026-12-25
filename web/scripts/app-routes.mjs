/**
 * 아이폰 앱이 주소에 맞는 화면 파일을 고르는 규칙.
 * 앱 안에서는 ios/App/App/MainViewController.swift가 같은 규칙으로 고른다. 한쪽을 고치면 다른 쪽도 고친다.
 *
 * @param {string} path 주소에서 물음표 앞까지
 * @param {(file: string) => boolean} has 앱에 그 파일이 들어 있는지
 */
export function fileFor(path, has) {
  if (/\.[^/]+$/.test(path)) return path;
  const page = path.replace(/\/+$/, "");
  if (page === "") return "/index.html";
  return has(`${page}.html`) ? `${page}.html` : "/404.html";
}
