import SwiftUI
import WebKit
import UserNotifications
import UniformTypeIdentifiers

@main
struct ShakhayeinApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    var body: some Scene { WindowGroup { FamilyWebView().ignoresSafeArea().preferredColorScheme(.dark) } }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions opts: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void) {
        completion([.banner, .sound, .badge])
    }
}

struct FamilyWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let uc = WKUserContentController()
        uc.add(context.coordinator, name: "shakhayein")
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.userContentController = uc
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        let bridge = """
        (function() {
          const send = function(kind, other) {
            window.webkit.messageHandlers.shakhayein.postMessage(Object.assign({kind:kind}, other||{}));
          };
          const sync = function() { send('sync', {people:localStorage.getItem('kinship-family-v1')||'[]', settings:localStorage.getItem('kinship-settings-v1')||'{}'}); };
          const oldSet = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key,value) {
            oldSet.call(this,key,value);
            if (key==='kinship-family-v1'||key==='kinship-settings-v1') sync();
          };
          document.addEventListener('click', function(event) {
            const a = event.target.closest && event.target.closest('a[download]');
            if (!a || !a.href || !a.href.startsWith('blob:')) return;
            event.preventDefault();
            fetch(a.href).then(function(resp) { return resp.blob(); }).then(function(blob) {
              const reader = new FileReader();
              reader.onload = function() {
                const result = String(reader.result || '');
                send('share', {name:a.download || 'Shakhayein-Export', base64:result.split(',')[1] || ''});
              };
              reader.readAsDataURL(blob);
            }).catch(function(error) { alert('Unable to export this file: '+error); });
          }, true);
          const permission = document.getElementById('enableNotifications');
          if (permission) permission.onclick = function() { send('permission'); };
          sync();
        })();
        """
        uc.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        let w = WKWebView(frame: .zero, configuration: configuration)
        w.navigationDelegate = context.coordinator
        w.isOpaque = false
        w.backgroundColor = UIColor(red: 7/255, green: 28/255, blue: 28/255, alpha: 1)
        w.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.webView = w
        if let url = Bundle.main.url(forResource: "index", withExtension: "html") {
            w.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
        return w
    }
    func updateUIView(_ webView: WKWebView, context: Context) {}
    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        weak var webView: WKWebView?
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            webView.evaluateJavaScript("window.webkit.messageHandlers.shakhayein.postMessage({kind:'sync',people:localStorage.getItem('kinship-family-v1')||'[]',settings:localStorage.getItem('kinship-settings-v1')||'{}'});", completionHandler:nil)
        }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let payload = message.body as? [String:Any], let kind = payload["kind"] as? String else { return }
            switch kind {
            case "sync":
                guard let people = payload["people"] as? String else { return }
                ReminderScheduler.sync(people: people, settings: payload["settings"] as? String ?? "{}")
            case "permission":
                UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound,.badge]) { granted,_ in
                    if granted {
                        DispatchQueue.main.async {
                            self.webView?.evaluateJavaScript("window.webkit.messageHandlers.shakhayein.postMessage({kind:'sync',people:localStorage.getItem('kinship-family-v1')||'[]',settings:localStorage.getItem('kinship-settings-v1')||'{}'});", completionHandler:nil)
                        }
                    }
                }
            case "share":
                guard let name = payload["name"] as? String,
                      let encoded = payload["base64"] as? String,
                      let data = Data(base64Encoded: encoded) else { return }
                let safe = URL(fileURLWithPath:name).lastPathComponent
                let output = FileManager.default.temporaryDirectory.appendingPathComponent(safe)
                do {
                    try data.write(to: output, options: .atomic)
                    DispatchQueue.main.async {
                        guard let vc = self.webView?.window?.rootViewController else { return }
                        let share = UIActivityViewController(activityItems:[output],applicationActivities:nil)
                        if let p = share.popoverPresentationController {
                            p.sourceView = vc.view
                            p.sourceRect = CGRect(x:vc.view.bounds.midX,y:vc.view.bounds.midY,width:1,height:1)
                        }
                        vc.present(share,animated:true)
                    }
                } catch { print("Share error: \(error)") }
            default: break
            }
        }
    }
}

private struct Member: Decodable {
    let id: String
    let name: String
    let birth: String
    let deceased: Bool?
    let death: String?
}
private struct Preferences: Decodable { let lead: Int? }
private enum ReminderScheduler {
    static func sync(people: String, settings: String) {
        guard let bytes = people.data(using:.utf8),
              let members = try? JSONDecoder().decode([Member].self,from:bytes) else { return }
        let prefs = settings.data(using:.utf8).flatMap { try? JSONDecoder().decode(Preferences.self,from:$0) }
        let requested = prefs?.lead ?? 7
        let lead = [0,1,3,7,14,30].contains(requested) ? requested : 7
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { state in
            guard state.authorizationStatus == .authorized || state.authorizationStatus == .provisional else { return }
            center.removeAllPendingNotificationRequests()
            let calendar = Calendar.current
            let now = Date()
            var scheduled = 0
            for member in members {
                guard scheduled < 60, !member.name.isEmpty else { continue }
                guard member.deceased != true && (member.death?.isEmpty ?? true) else { continue }
                let parts = member.birth.split(separator:"-").compactMap { Int($0) }
                // YYYY-MM-DD or --MM-DD (unknown birth year).
                let month: Int
                let day: Int
                if member.birth.hasPrefix("--") && parts.count == 2 {
                    month = parts[0]
                    day = parts[1]
                } else if parts.count == 3 {
                    month = parts[1]
                    day = parts[2]
                } else { continue }
                guard (1...12).contains(month), (1...31).contains(day) else { continue }
                var birthday = DateComponents()
                birthday.month = month
                birthday.day = day
                birthday.hour = 9
                birthday.minute = 0
                let birthdayContent = UNMutableNotificationContent()
                birthdayContent.title = "🎂 It's \(member.name)'s birthday!"
                birthdayContent.body = "Celebrate \(member.name) today."
                birthdayContent.sound = .default
                center.add(UNNotificationRequest(identifier:"shakhayein.birthday.\(member.id)",content:birthdayContent,trigger:UNCalendarNotificationTrigger(dateMatching:birthday,repeats:true)))
                scheduled += 1
                if lead > 0 && scheduled < 60,
                   let next = calendar.nextDate(after:now.addingTimeInterval(-1),matching:birthday,matchingPolicy:.nextTime),
                   let advance = calendar.date(byAdding:.day,value:-lead,to:next), advance > now {
                    let notice = UNMutableNotificationContent()
                    notice.title = "🎉 Upcoming birthday: \(member.name)"
                    notice.body = "\(member.name)'s birthday is in \(lead) day\(lead == 1 ? "" : "s")."
                    notice.sound = .default
                    center.add(UNNotificationRequest(identifier:"shakhayein.advance.\(member.id)",content:notice,trigger:UNCalendarNotificationTrigger(dateMatching:calendar.dateComponents([.year,.month,.day,.hour,.minute],from:advance),repeats:false)))
                    scheduled += 1
                }
            }
        }
    }
}
