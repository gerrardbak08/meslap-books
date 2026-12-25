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

    #if DEBUG
    private var usedStartOptions = false

    /// 시험할 때 원하는 화면과 화면 색으로 열어 본다.
    /// 실행 인자: -StartPath "/books/prayer" -StartTheme dark (light, paper, dark, system)
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        let options = UserDefaults.standard
        let path = options.string(forKey: "StartPath")
        let theme = options.string(forKey: "StartTheme")
        guard !usedStartOptions, path != nil || theme != nil,
              let base = bridge?.config.serverURL,
              let url = URL(string: path ?? "/", relativeTo: base) else { return }
        usedStartOptions = true
        // 화면 색은 화면 쪽(next-themes)이 localStorage의 "theme"에서 읽는다. 화면이 그려지기 전에 넣어 둔다.
        if let theme, ["light", "paper", "dark", "system"].contains(theme) {
            let script = WKUserScript(
                source: "localStorage.setItem('theme', '\(theme)')",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
            webView?.configuration.userContentController.addUserScript(script)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
            _ = self?.webView?.load(URLRequest(url: url))
        }
    }
    #endif
}
