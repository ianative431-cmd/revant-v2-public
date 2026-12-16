import SwiftUI
import UserNotifications

@main
struct RevantApp: App {
    @UIApplicationDelegateAdaptor(RevantAppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            RevantRootView()
        }
    }
}

final class RevantAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        RevantPushRegistration.refreshIfAuthorized()
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        UserDefaults.standard.set(token, forKey: "revant.apns.deviceToken")
        NotificationCenter.default.post(name: .revantAPNSTokenDidChange, object: token)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NSLog("Revant: APNs registration failed: %@", error.localizedDescription)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier else {
            completionHandler()
            return
        }
        let requested = response.notification.request.content.userInfo["url"] as? String
        DispatchQueue.main.async {
            RevantNotificationDestination.shared.open(requested)
            completionHandler()
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .badge, .sound])
    }
}

extension Notification.Name {
    static let revantAPNSTokenDidChange = Notification.Name("revant.apns.token.didChange")
    static let revantLiveActivityTokenDidChange = Notification.Name("revant.liveActivity.token.didChange")
}

// Keep a cold-start tap until SwiftUI has subscribed.
final class RevantNotificationDestination: ObservableObject {
    static let shared = RevantNotificationDestination()
    @Published private(set) var path: String?

    func open(_ requested: String?) {
        guard let value = requested, value.hasPrefix("/"), !value.hasPrefix("//"),
              !value.contains("\\"), let parts = URLComponents(string: value),
              parts.scheme == nil, parts.host == nil, !parts.path.hasPrefix("//") else {
            path = "/compte/notifications"
            return
        }
        path = value
    }

    func consume() { path = nil }
}
