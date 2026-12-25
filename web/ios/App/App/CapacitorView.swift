import SwiftUI
import UIKit
import WebKit
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MainViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// 주소에 맞는 화면 파일을 고른다.
/// 규칙은 scripts/app-routes.mjs와 같다. 한쪽을 고치면 다른 쪽도 고친다.
struct PageRouter: Router {
    var basePath: String = ""

    func route(for path: String) -> String {
        // 확장자가 있으면 그 파일을 그대로 준다. 코드, 글꼴, 표지, 화면을 옮겨 갈 때 받는 .txt가 그렇다.
        if !URL(fileURLWithPath: path).pathExtension.isEmpty {
            return basePath + path
        }
        var page = path
        while page.hasSuffix("/") {
            page.removeLast()
        }
        if page.isEmpty {
            return basePath + "/index.html"
        }
        let file = basePath + page + ".html"
        return FileManager.default.fileExists(atPath: file) ? file : basePath + "/404.html"
    }
}

class MainViewController: CAPBridgeViewController {
    /// 글을 읽다가 화면을 다시 불러와도 읽던 글이 열리게 한다. 기본 규칙은 언제나 첫 화면을 준다.
    override func router() -> Router {
        PageRouter()
    }

    /// 화면이 뜨기 전 배경을 시작 화면과 같은 색으로 맞춘다.
    override func capacitorDidLoad() {
        let background = UIColor(named: "LaunchBackground")
        webView?.backgroundColor = background
        webView?.scrollView.backgroundColor = background
        #if DEBUG
        useStartThemeIfAsked()
        watchInsetsIfAsked()
        #endif
    }

    /// 앱에서 고른 화면 색을 아이폰 모양에 맞춘다. 맨 위 시계 글자색과 자판 색이 함께 바뀐다.
    /// 화면 쪽(SystemLook)이 어두움, 밝음, 기기 설정 따름 가운데 하나를 보낸다.
    override func setStatusBarStyle(_ statusBarStyle: UIStatusBarStyle) {
        super.setStatusBarStyle(statusBarStyle)
        switch statusBarStyle {
        case .lightContent:
            view.window?.overrideUserInterfaceStyle = .dark
        case .darkContent:
            view.window?.overrideUserInterfaceStyle = .light
        default:
            view.window?.overrideUserInterfaceStyle = .unspecified
        }
    }

    // 여기부터는 시험할 때만 쓰는 코드다. 앱스토어에 올리는 앱에는 들어가지 않는다.
    // 화면 엔진(WebKit)이 밖에 내놓지 않은 값을 읽는 곳이 있어, 올리는 앱에 넣어서는 안 된다.
    #if DEBUG
    // 시험할 때 원하는 화면과 화면 색으로 연다. 실행 인자로 고른다.
    //   -StartPath "/books/prayer"  첫 화면 대신 그 화면에서 바로 연다
    //   -StartTheme dark            화면 색 (light, paper, dark, system)
    //   -StartAction kill           -StartDelay초 뒤에 화면을 그리는 프로세스를 죽인다. 아이폰이 메모리를 거둬 갈 때와 같다
    //   -StartAction again          예전 방법. 첫 화면을 연 뒤, -StartDelay초 뒤에 -StartPath 화면을 한 번 더 불러온다.
    //                               이렇게 열면 화면이 밀릴 수 있다. 밀리는 것을 다시 보일 때만 쓴다
    //   -StartDelay 2               몇 초 뒤에 할지. 주지 않으면 2초
    private var usedStartOptions = false

    /// -StartPath로 받은 화면의 주소. 받지 않았으면 없다.
    private func startURL() -> URL? {
        guard let path = UserDefaults.standard.string(forKey: "StartPath"),
              let base = bridge?.config.serverURL else { return nil }
        return URL(string: path, relativeTo: base)
    }

    /// 화면 색은 화면 쪽(next-themes)이 localStorage의 "theme"에서 읽는다. 화면을 불러오기 전에 넣어 둔다.
    private func useStartThemeIfAsked() {
        guard let theme = UserDefaults.standard.string(forKey: "StartTheme"),
              ["light", "paper", "dark", "system"].contains(theme) else { return }
        let script = WKUserScript(
            source: "localStorage.setItem('theme', '\(theme)')",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        webView?.configuration.userContentController.addUserScript(script)
    }

    /// 찍을 화면을 처음부터 바로 연다.
    /// 첫 화면을 불러오라는 말 바로 뒤에 찍을 화면을 불러오라고 하면, 첫 화면은 들어오지 못하고 찍을 화면만 들어온다.
    /// 첫 화면이 들어온 뒤에 한 번 더 불러와서는 안 된다. 첫 화면이 그려지기 직전에 두 번째 화면이 들어오면
    /// 화면 엔진이 여백을 화면 쪽에 끝내 전하지 못해, 화면 맨 위가 시계 밑으로 밀려 들어간다.
    /// 2026년 12월 25일에 가상 아이폰(iOS 27.2)에서 재어 확인했다. 앱을 쓰는 사람은 이 길을 지나지 않는다.
    override func viewDidLoad() {
        super.viewDidLoad()
        guard UserDefaults.standard.string(forKey: "StartAction") != "again", let url = startURL() else { return }
        NSLog("INSETS open %@", url.path)
        _ = webView?.load(URLRequest(url: url))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        let options = UserDefaults.standard
        guard !usedStartOptions, let action = options.string(forKey: "StartAction") else { return }
        usedStartOptions = true
        let delay = options.object(forKey: "StartDelay") == nil ? 2 : options.double(forKey: "StartDelay")
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let webView = self?.webView else { return }
            if action == "kill" {
                let ways = [
                    NSSelectorFromString("_killWebContentProcess"),
                    NSSelectorFromString("_killWebContentProcessAndResetState"),
                ]
                if let kill = ways.first(where: { webView.responds(to: $0) }) {
                    NSLog("INSETS kill %@", NSStringFromSelector(kill))
                    _ = webView.perform(kill)
                } else {
                    NSLog("INSETS kill 죽이는 방법이 없음")
                }
            } else if action == "again", let url = self?.startURL() {
                NSLog("INSETS load %@", url.path)
                _ = webView.load(URLRequest(url: url))
            }
        }
    }

    // 안전 영역: 시계와 홈 막대를 피하려고 화면 위아래에 두는 여백.
    // 이 값이 화면 쪽에 전해지지 않으면 화면 맨 위가 시계 밑으로 밀려 들어간다.
    // 아래 코드는 그 값을 기록해 두어, 시험 스크립트(scripts/ios-screens.sh)가 화면이 밀렸는지 가릴 수 있게 한다.
    //   -InsetProbe 1  스크립트가 물으면 화면이 실제로 쓰는 여백을 답한다
    //   -InsetLog 1    그에 더해, 여백 값이 바뀔 때마다 기록한다

    private var insetLogging = false
    private var insetWatchEnds: TimeInterval = 0
    private var lastInsetState = ""

    /// 스크립트가 앱에 일을 시키려고 두는 표시 파일. 이름마다 시키는 일이 다르다.
    private func insetFlag(_ name: String) -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("inset-" + name)
    }

    private func watchInsetsIfAsked() {
        let options = UserDefaults.standard
        insetLogging = options.bool(forKey: "InsetLog")
        guard insetLogging || options.bool(forKey: "InsetProbe") else { return }
        // 지난번에 열었을 때 남은 표시는 지운다.
        try? FileManager.default.removeItem(at: insetFlag("probe"))
        try? FileManager.default.removeItem(at: insetFlag("nudge"))
        NSLog("INSETS flag %@", insetFlag("probe").path)
        // 30분 동안 답한다. 시험 스크립트는 화면이 다 그려진 뒤에 묻는데(scripts/ios-screens.sh), GitHub의 맥에서는
        // 가상 아이폰이 몇 분씩 멈칫할 때가 있어 묻기까지 오래 걸릴 수 있다. 그 전에 그치면 멀쩡한 화면이 모름으로 가려진다.
        insetWatchEnds = ProcessInfo.processInfo.systemUptime + 1800
        watchInsets()
    }

    /// 30분 동안 되풀이해 본다. 기록할 때는 0.005초마다, 묻는 말에 답하기만 할 때는 0.1초마다.
    private func watchInsets() {
        if insetLogging {
            let state = insetState()
            if state != lastInsetState {
                lastInsetState = state
                NSLog("INSETS %@", state)
            }
        }
        answerInsetFlags()
        guard ProcessInfo.processInfo.systemUptime < insetWatchEnds else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + (insetLogging ? 0.005 : 0.1)) { [weak self] in
            self?.watchInsets()
        }
    }

    /// 지금의 여백을 "위/아래"로 한 줄에 적는다. 값이 어디에서 어긋나는지 가려내려고 세 곳을 함께 본다.
    ///   win: 아이폰이 알려 준 값
    ///   web: 화면을 그리는 틀(WKWebView)이 받은 값
    ///   page: 틀이 화면 쪽에 넘기는 값
    ///   contain: 틀이 이 화면을 "안전 영역 안에만 그리는 화면"으로 알고 있으면 1. 우리 화면은 끝까지 그리므로 0이어야 한다
    /// page와 contain은 화면 엔진이 밖에 내놓지 않은 값이라, 있을 때만 읽는다.
    /// 언제 어느 화면으로 바뀌었는지도 함께 적는다.
    ///   loading: 화면을 불러오는 중이면 1. progress: 얼마나 불러왔는지(0에서 1)
    ///   url: 가려는 주소. item: 이미 바뀌어 들어온 화면의 주소
    private func insetState() -> String {
        guard let webView = self.webView else { return "틀 없음" }
        let window = webView.window.map { MainViewController.topBottom($0.safeAreaInsets) } ?? "-"
        var parts = ["win=" + window, "web=" + MainViewController.topBottom(webView.safeAreaInsets)]
        let page = NSSelectorFromString("_computedUnobscuredSafeAreaInset")
        if webView.responds(to: page), let method = webView.method(for: page) {
            let read = unsafeBitCast(method, to: InsetsGetter.self)
            parts.append("page=" + MainViewController.topBottom(read(webView, page)))
        }
        let contain = NSSelectorFromString("_safeAreaShouldAffectObscuredInsets")
        if webView.responds(to: contain), let method = webView.method(for: contain) {
            let read = unsafeBitCast(method, to: FlagGetter.self)
            parts.append("contain=" + (read(webView, contain) ? "1" : "0"))
        }
        parts.append("loading=" + (webView.isLoading ? "1" : "0"))
        parts.append("progress=" + String(Int((webView.estimatedProgress * 100).rounded())))
        parts.append("url=" + (webView.url?.path ?? "-"))
        parts.append("item=" + (webView.backForwardList.currentItem?.url.path ?? "-"))
        return parts.joined(separator: " ")
    }

    private static func topBottom(_ insets: UIEdgeInsets) -> String {
        "\(Int(insets.top.rounded()))/\(Int(insets.bottom.rounded()))"
    }

    /// 스크립트가 둔 표시 파일을 보고 시킨 일을 한다.
    private func answerInsetFlags() {
        let files = FileManager.default
        if files.fileExists(atPath: insetFlag("probe").path) {
            try? files.removeItem(at: insetFlag("probe"))
            NSLog("INSETS at-probe %@", insetState())
            webView?.evaluateJavaScript(MainViewController.insetProbe) { result, error in
                if let answer = result as? String {
                    NSLog("INSETS probe %@", answer)
                } else {
                    NSLog("INSETS probe 실패: %@", String(describing: error))
                }
            }
        }
        // 내용이 아직 적히지 않은 파일은 다음에 본다.
        if files.fileExists(atPath: insetFlag("nudge").path),
           let kind = try? String(contentsOf: insetFlag("nudge"), encoding: .utf8), !kind.isEmpty {
            try? files.removeItem(at: insetFlag("nudge"))
            nudgeInsets(kind.trimmingCharacters(in: .whitespacesAndNewlines))
        }
    }

    /// 틀이 여백을 화면 쪽에 다시 보내게 한다. 다시 보내면 고쳐지는지 보려는 것이다.
    ///   forced: 화면 엔진에 "달라진 것이 없어도 보내라"고 시킨다 (밖에 내놓지 않은 기능)
    ///   toggle: 여백을 1만큼 늘렸다가 되돌린다 (누구나 쓰는 기능)
    private func nudgeInsets(_ kind: String) {
        guard let webView = self.webView else { return }
        if kind == "forced" {
            let resend = NSSelectorFromString("_scheduleForcedVisibleContentRectUpdate")
            let can = webView.responds(to: resend)
            NSLog("INSETS nudge forced %@", can ? "시킴" : "시키는 방법이 없음")
            if can {
                _ = webView.perform(resend)
            }
        } else {
            NSLog("INSETS nudge toggle")
            additionalSafeAreaInsets.top += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
                self?.additionalSafeAreaInsets.top -= 1
            }
        }
    }

    /// 화면 쪽에서 재는 것.
    ///   used: 앱의 스타일(pt-safe, pb-safe)이 계산한 위, 아래 여백. 화면이 실제로 쓰는 값이다
    ///   env: 화면 엔진이 준 값 그대로 (위, 오른쪽, 아래, 왼쪽)
    ///   shown: 지금 화면에 있는 첫 pt-safe 칸의 위 여백
    private static let insetProbe = """
    (() => {
      const box = () => {
        const element = document.createElement('div');
        element.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(element);
        return element;
      };
      const app = box();
      app.className = 'pt-safe pb-safe';
      const appStyle = getComputedStyle(app);
      const used = appStyle.paddingTop + ' ' + appStyle.paddingBottom;
      app.remove();
      const raw = box();
      raw.style.padding =
        'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      const rawStyle = getComputedStyle(raw);
      const env = [rawStyle.paddingTop, rawStyle.paddingRight, rawStyle.paddingBottom, rawStyle.paddingLeft].join(' ');
      raw.remove();
      const first = document.querySelector('.pt-safe');
      const nav = performance.getEntriesByType('navigation')[0];
      return JSON.stringify({
        used,
        env,
        shown: first ? getComputedStyle(first).paddingTop : null,
        viewport: Array.from(document.querySelectorAll('meta[name=viewport]'), (meta) => meta.content).join(' | '),
        path: location.pathname,
        ready: document.readyState,
        size: innerWidth + 'x' + innerHeight,
        scrollY: Math.round(scrollY),
        origin: Math.round(performance.timeOrigin),
        now: Date.now(),
        nav: nav
          ? [nav.responseStart, nav.domInteractive, nav.domContentLoadedEventEnd, nav.loadEventEnd].map(Math.round).join('/')
          : null,
        paint: performance.getEntriesByType('paint').map((entry) => entry.name + '=' + Math.round(entry.startTime)).join(','),
      });
    })()
    """
    #endif
}

#if DEBUG
private typealias InsetsGetter = @convention(c) (AnyObject, Selector) -> UIEdgeInsets
private typealias FlagGetter = @convention(c) (AnyObject, Selector) -> Bool
#endif
