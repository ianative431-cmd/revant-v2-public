import SwiftUI
import WebKit
import UIKit

struct RevantWebView: UIViewRepresentable {
    let path: String
    let navigationID: UUID
    let didNavigate: (String) -> Void
    let applyAppearance: (String, String) -> Void

    private static let baseURL = URL(string: "https://revant-v2-ui-premium.onrender.com")!

    func makeCoordinator() -> Coordinator {
        Coordinator(applyAppearance: applyAppearance)
    }

    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        controller.add(context.coordinator, name: "revantNative")
        controller.addUserScript(
            WKUserScript(source: Self.bridgeScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = controller
        configuration.applicationNameForUserAgent = "RevantIOS/1.0"

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.webView = webView
        // URL observation also tracks client-side Next.js transitions.
        let onNavigate = didNavigate
        context.coordinator.urlObservation = webView.observe(\.url, options: [.new]) { view, _ in
            guard let url = view.url, Self.isMarketplace(url) else { return }
            DispatchQueue.main.async { onNavigate(url.path) }
        }
        context.coordinator.lastNavigationID = navigationID
        webView.load(URLRequest(url: Self.url(for: path)))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        guard context.coordinator.lastNavigationID != navigationID else { return }
        context.coordinator.lastNavigationID = navigationID
        webView.load(URLRequest(url: Self.url(for: path)))
    }

    private static func url(for path: String) -> URL {
        guard let url = URL(string: path, relativeTo: baseURL)?.absoluteURL,
              isMarketplace(url) else { return baseURL }
        return url
    }

    private static func isMarketplace(_ url: URL?) -> Bool {
        guard let url = url else { return false }
        return url.scheme == baseURL.scheme && url.host == baseURL.host &&
            url.port == baseURL.port && url.user == nil && url.password == nil
    }

    private static let bridgeScript = """
    (function () {
      if (window.location.origin !== "\(baseURL.absoluteString)") return;
      document.documentElement.setAttribute("data-revant-native", "ios");
      const nativeStyle = document.createElement("style");
      nativeStyle.textContent =
        'html[data-revant-native="ios"] header.sticky.top-0{display:none!important;}' +
        'html[data-revant-native="ios"] nav[aria-label="Navigation principale"]{display:none!important;}' +
        'html[data-revant-native="ios"] [data-revant-native-only="true"]{display:inline-flex!important;}';
      document.documentElement.appendChild(nativeStyle);

      const nativeHandler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.revantNative;
      if (!nativeHandler) return;
      const root = document.documentElement;
      const applyAppearance = () => nativeHandler.postMessage({
        action: "appearance",
        mode: root.dataset.themeMode || "system",
        palette: root.dataset.sitePalette || "lime"
      });
      new MutationObserver(applyAppearance).observe(root, {
        attributes: true, attributeFilter: ["data-theme-mode", "data-site-palette"]
      });
      applyAppearance();
      window.RevantNative = {
        requestPushPermission: function () {
          nativeHandler.postMessage({ action: "requestPushPermission" });
        },
        startDeliveryActivity: function (payload) {
          nativeHandler.postMessage({ action: "startDeliveryActivity", payload: payload || {} });
        },
        endDeliveryActivity: function (payload) {
          nativeHandler.postMessage({ action: "endDeliveryActivity", payload: payload || {} });
        }
      };
      window.__revantSetPushToken = function (token) {
        window.__revantAPNSToken = token;
        window.dispatchEvent(new CustomEvent("revant:push-token", { detail: { token: token } }));
      };
      window.__revantLiveActivityTokens = window.__revantLiveActivityTokens || [];
      window.__revantSetLiveActivityToken = function (payload) {
        if (payload) window.__revantLiveActivityTokens.push(payload);
        window.dispatchEvent(new CustomEvent("revant:live-activity-token", { detail: payload || {} }));
      };
    })();
    """

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        weak var webView: WKWebView?
        private weak var retryView: UIView?
        private var retryURL: URL?
        var lastNavigationID: UUID?
        var urlObservation: NSKeyValueObservation?

        let applyAppearance: (String, String) -> Void

        init(applyAppearance: @escaping (String, String) -> Void) {
            self.applyAppearance = applyAppearance
            super.init()
            NotificationCenter.default.addObserver(
                self,
                selector: #selector(pushTokenDidChange(_:)),
                name: .revantAPNSTokenDidChange,
                object: nil
            )
            NotificationCenter.default.addObserver(
                self,
                selector: #selector(liveActivityTokenDidChange(_:)),
                name: .revantLiveActivityTokenDidChange,
                object: nil
            )
        }

        deinit {
            NotificationCenter.default.removeObserver(self)
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard
                message.frameInfo.isMainFrame,
                RevantWebView.isMarketplace(message.frameInfo.request.url),
                let body = message.body as? [String: Any],
                let action = body["action"] as? String
            else { return }

            switch action {
            case "appearance":
                guard let mode = body["mode"] as? String, let palette = body["palette"] as? String else { return }
                DispatchQueue.main.async { [weak self] in self?.applyAppearance(mode, palette) }
            case "requestPushPermission":
                RevantPushRegistration.requestPermission()
            case "startDeliveryActivity":
                guard let payload = body["payload"] as? [String: Any] else { return }
                let orderReference = payload["orderReference"] as? String ?? ""
                let itemTitle = payload["itemTitle"] as? String ?? "Commande Revant"
                let status = payload["status"] as? String ?? "Livraison en cours"
                let detail = payload["detail"] as? String ?? status
                let etaLabel = payload["etaLabel"] as? String ?? "Suivi Revant"
                let progress = (payload["progress"] as? NSNumber)?.doubleValue ?? 0
                Task {
                    await RevantLiveActivityController.startOrUpdate(
                        orderReference: orderReference,
                        itemTitle: itemTitle,
                        status: status,
                        detail: detail,
                        etaLabel: etaLabel,
                        progress: progress
                    )
                }
            case "endDeliveryActivity":
                let payload = body["payload"] as? [String: Any] ?? [:]
                let orderReference = payload["orderReference"] as? String ?? ""
                Task {
                    await RevantLiveActivityController.end(orderReference: orderReference)
                }
            default:
                break
            }
        }

        // Open email and other sites with the system. Only the marketplace uses the in-app browser.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { decisionHandler(.cancel); return }
            if RevantWebView.isMarketplace(url) {
                if action.targetFrame == nil {
                    decisionHandler(.cancel)
                    webView.load(action.request)
                } else {
                    decisionHandler(.allow)
                }
                return
            }
            if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated && ["https", "mailto", "tel"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
            }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            showRetry(webView, error: error as NSError)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            showRetry(webView, error: error as NSError)
        }

        private func showRetry(_ webView: WKWebView, error: NSError) {
            guard error.domain == NSURLErrorDomain, error.code != NSURLErrorCancelled else { return }
            retryView?.removeFromSuperview()
            let url = error.userInfo[NSURLErrorFailingURLErrorKey] as? URL
            retryURL = RevantWebView.isMarketplace(url) ? url : RevantWebView.baseURL
            let backdrop = UIView()
            backdrop.backgroundColor = .systemBackground
            let label = UILabel()
            label.font = .preferredFont(forTextStyle: .body)
            label.adjustsFontForContentSizeCategory = true
            label.numberOfLines = 0
            label.textAlignment = .center
            label.text = "Connexion interrompue. Vérifie le réseau avant de réessayer."
            let retry = UIButton(type: .system)
            retry.configuration = .filled()
            retry.setTitle("Réessayer", for: .normal)
            retry.addTarget(self, action: #selector(reloadMarketplace), for: .touchUpInside)
            let stack = UIStackView(arrangedSubviews: [label, retry])
            stack.axis = .vertical
            stack.spacing = 18
            stack.translatesAutoresizingMaskIntoConstraints = false
            backdrop.addSubview(stack)
            backdrop.frame = webView.bounds
            backdrop.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            webView.addSubview(backdrop)
            retryView = backdrop
            NSLayoutConstraint.activate([
                stack.centerXAnchor.constraint(equalTo: backdrop.centerXAnchor),
                stack.centerYAnchor.constraint(equalTo: backdrop.centerYAnchor),
                stack.widthAnchor.constraint(equalTo: backdrop.widthAnchor, multiplier: 0.8),
                retry.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
            ])
        }

        @objc private func reloadMarketplace() {
            webView?.load(URLRequest(url: retryURL ?? RevantWebView.baseURL))
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            retryView?.removeFromSuperview()
            retryURL = nil
            deliverStoredPushToken()
            deliverStoredLiveActivityTokens()
        }

        @objc private func pushTokenDidChange(_ notification: Notification) {
            DispatchQueue.main.async { [weak self] in
                self?.deliverStoredPushToken()
            }
        }

        @objc private func liveActivityTokenDidChange(_ notification: Notification) {
            guard let payload = notification.object as? [String: String] else { return }
            DispatchQueue.main.async { [weak self] in
                self?.deliverLiveActivityToken(payload)
            }
        }

        private func deliverStoredPushToken() {
            guard RevantWebView.isMarketplace(webView?.url) else { return }
            guard let token = UserDefaults.standard.string(forKey: "revant.apns.deviceToken") else { return }
            webView?.evaluateJavaScript("window.__revantSetPushToken && window.__revantSetPushToken('\(token)')")
        }

        private func deliverStoredLiveActivityTokens() {
            let defaults = UserDefaults.standard.dictionaryRepresentation()
            for (key, value) in defaults where key.hasPrefix("revant.liveActivityToken.") {
                if let payload = value as? [String: String] {
                    deliverLiveActivityToken(payload)
                }
            }
        }

        private func deliverLiveActivityToken(_ payload: [String: String]) {
            guard
                RevantWebView.isMarketplace(webView?.url),
                let data = try? JSONSerialization.data(withJSONObject: payload),
                let json = String(data: data, encoding: .utf8)
            else { return }
            webView?.evaluateJavaScript("window.__revantSetLiveActivityToken && window.__revantSetLiveActivityToken(\(json))")
        }
    }
}
