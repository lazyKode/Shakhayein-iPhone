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
          let syncDebounce;
          const sync = function() {
            clearTimeout(syncDebounce);
            syncDebounce = setTimeout(function() {
              send('sync', {people:localStorage.getItem('kinship-family-v1')||'[]',
                settings:localStorage.getItem('kinship-settings-v1')||'{}'});
            }, 160);
          };
          window.shakhayeinRequestNotificationStatus = function() { send('status'); };
          window.shakhayeinTestBirthdayAlert = function() { send('test'); };
          const oldSet = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key,value) {
            oldSet.call(this,key,value);
            if (key==='kinship-family-v1'||key==='kinship-settings-v1') sync();
          };
          document.addEventListener('visibilitychange', function(){
            if (!document.hidden) { sync(); send('status'); }
          });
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
          send('status');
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

        func syncFromWeb() {
            webView?.evaluateJavaScript("window.webkit.messageHandlers.shakhayein.postMessage({kind:'sync',people:localStorage.getItem('kinship-family-v1')||'[]',settings:localStorage.getItem('kinship-settings-v1')||'{}'});", completionHandler:nil)
        }

        func notifyWeb(status: String, count: Int? = nil, detail: String? = nil) {
            var data: [String:Any] = ["status": status]
            if let count = count { data["count"] = count }
            if let detail = detail { data["detail"] = detail }
            guard let json = try? JSONSerialization.data(withJSONObject: data),
                  let value = String(data: json, encoding: .utf8) else { return }
            DispatchQueue.main.async { [weak self] in
                self?.webView?.evaluateJavaScript("window.shakhayeinNativeNotifications && window.shakhayeinNativeNotifications(\(value));", completionHandler:nil)
            }
        }

        func updateStatus() {
            let center = UNUserNotificationCenter.current()
            center.getNotificationSettings { [weak self] settings in
                let status: String
                switch settings.authorizationStatus {
                case .authorized: status = "enabled"
                case .provisional: status = "provisional"
                case .denied: status = "denied"
                default: status = "not-requested"
                }
                center.getPendingNotificationRequests { items in
                    let count = items.filter {
                        $0.identifier.hasPrefix("shakhayein.birthday.") ||
                        $0.identifier.hasPrefix("shakhayein.advance.")
                    }.count
                    self?.notifyWeb(status: status, count: count)
                }
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            syncFromWeb()
            updateStatus()
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let payload = message.body as? [String:Any],
                  let kind = payload["kind"] as? String else { return }
            switch kind {
            case "sync":
                guard let people = payload["people"] as? String else { return }
                ReminderScheduler.sync(people: people, settings: payload["settings"] as? String ?? "{}") { [weak self] count, detail in
                    self?.notifyWeb(status: "enabled", count: count, detail: detail)
                }
            case "permission":
                UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound,.badge]) { [weak self] granted,error in
                    DispatchQueue.main.async {
                        if granted {
                            self?.syncFromWeb()
                            self?.notifyWeb(status: "enabled", detail: "Permission granted. Birthday alerts are being prepared.")
                        } else {
                            self?.notifyWeb(status: "denied", detail: error == nil
                                ? "Notifications are disabled. Enable Shakhayein in iPhone Settings → Notifications."
                                : "Unable to request notifications: \(error!.localizedDescription)")
                        }
                        self?.updateStatus()
                    }
                }
            case "status":
                updateStatus()
            case "test":
                let center = UNUserNotificationCenter.current()
                center.getNotificationSettings { [weak self] settings in
                    guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
                        self?.notifyWeb(status: "denied", detail: "Enable birthday notifications before sending a test alert.")
                        return
                    }
                    let notice = UNMutableNotificationContent()
                    notice.title = "🌳 Shakhayein notification test"
                    notice.body = "Birthday reminders are ready on your iPhone."
                    notice.sound = .default
                    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 5, repeats: false)
                    let request = UNNotificationRequest(identifier:"shakhayein.test",content:notice,trigger:trigger)
                    center.add(request) { [weak self] error in
                        self?.notifyWeb(status: error == nil ? "test-scheduled" : "error",
                            detail: error == nil ? "Test alert scheduled for a few seconds from now." : (error?.localizedDescription ?? "Test failed"))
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
    // iOS retains a limited number of pending local notifications. Priority
    // goes to every upcoming birthday; advance reminders use remaining slots.
    private static let maximumScheduled = 60
    private static var revision = 0

    private struct Birthday {
        let member: Member
        let month: Int
        let day: Int
        let next: Date
        let isLeapDay: Bool
    }

    private static func occurrence(month: Int, day: Int, year: Int, calendar: Calendar) -> Date? {
        var adjustedDay = day
        if month == 2 && day == 29 {
            let leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
            if !leap { adjustedDay = 28 }
        }
        var parts = DateComponents()
        parts.year = year
        parts.month = month
        parts.day = adjustedDay
        parts.hour = 9
        parts.minute = 0
        guard let result = calendar.date(from: parts) else { return nil }
        guard calendar.component(.month, from:result) == month &&
              calendar.component(.day, from:result) == adjustedDay else { return nil }
        return result
    }

    private static func nextDate(month: Int, day: Int, after now:Date, calendar: Calendar) -> Date? {
        let year = calendar.component(.year,from:now)
        for y in year...(year + 4) {
            if let date = occurrence(month:month,day:day,year:y,calendar:calendar), date > now { return date }
        }
        return nil
    }

    private static func candidate(_ member: Member, now: Date, calendar: Calendar) -> Birthday? {
        if member.name.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty ||
           member.deceased == true || !(member.death ?? "").isEmpty { return nil }
        let parts = member.birth.split(separator:"-").compactMap { Int($0) }
        let month: Int
        let day: Int
        if member.birth.hasPrefix("--") && parts.count == 2 {
            month = parts[0]; day = parts[1]
        } else if parts.count == 3 {
            month = parts[1]; day = parts[2]
        } else { return nil }
        guard (1...12).contains(month), (1...31).contains(day),
              let reference = occurrence(month:month,day:day,year:2000,calendar:calendar),
              calendar.component(.month,from:reference) == month,
              let next = nextDate(month:month,day:day,after:now,calendar:calendar) else { return nil }
        return Birthday(member:member,month:month,day:day,next:next,isLeapDay:month == 2 && day == 29)
    }

    static func sync(people: String, settings: String, completion: @escaping (Int,String?) -> Void) {
        guard let bytes = people.data(using:.utf8),
              let members = try? JSONDecoder().decode([Member].self,from:bytes) else { return }
        let prefs = settings.data(using:.utf8).flatMap { try? JSONDecoder().decode(Preferences.self,from:$0) }
        let requested = prefs?.lead ?? 7
        let lead = [0,1,3,7,14,30].contains(requested) ? requested : 7

        revision += 1
        let thisRevision = revision
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else { return }
            DispatchQueue.main.async {
                guard revision == thisRevision else { return }
                let calendar = Calendar.current
                let now = Date()
                let candidates = members.compactMap { candidate($0,now:now,calendar:calendar) }
                    .sorted { $0.next < $1.next }
                let birthdayMembers = Array(candidates.prefix(maximumScheduled))
                let group = DispatchGroup()
                let existingPrefix = ["shakhayein.birthday.","shakhayein.advance."]
                center.getPendingNotificationRequests { pending in
                    DispatchQueue.main.async {
                        guard revision == thisRevision else { return }
                        center.removePendingNotificationRequests(withIdentifiers: pending
                            .filter { request in existingPrefix.contains { request.identifier.hasPrefix($0) } }
                            .map { $0.identifier })
                        var allocated = 0
                        var errors = 0
                        func enqueue(_ request: UNNotificationRequest) {
                            allocated += 1
                            group.enter()
                            center.add(request) { error in
                                if error != nil { errors += 1 }
                                group.leave()
                            }
                        }
                        for item in birthdayMembers {
                            let content = UNMutableNotificationContent()
                            content.title = "🎂 \(item.member.name)'s birthday!"
                            content.body = "Today is \(item.member.name)'s special day. Send your wishes! 🌸"
                            content.sound = .default
                            if item.isLeapDay {
                                // Correct February 29 fallback per year; ordinary repeating
                                // February 29 triggers do not fire in non-leap years.
                                let year = calendar.component(.year,from:item.next)
                                for y in year...(year+2) where allocated < maximumScheduled {
                                    guard let time = occurrence(month:2,day:29,year:y,calendar:calendar),
                                          time > now else { continue }
                                    let req = UNNotificationRequest(
                                        identifier:"shakhayein.birthday.\(item.member.id).\(y)",
                                        content:content,
                                        trigger:UNCalendarNotificationTrigger(
                                            dateMatching:calendar.dateComponents([.year,.month,.day,.hour,.minute],from:time),
                                            repeats:false))
                                    enqueue(req)
                                }
                            } else {
                                let trigger = UNCalendarNotificationTrigger(
                                    dateMatching:DateComponents(month:item.month,day:item.day,hour:9,minute:0),
                                    repeats:true)
                                enqueue(UNNotificationRequest(
                                    identifier:"shakhayein.birthday.\(item.member.id)",
                                    content:content,trigger:trigger))
                            }
                        }
                        if lead > 0 {
                            for item in birthdayMembers where allocated < maximumScheduled {
                                guard let when = calendar.date(byAdding:.day,value:-lead,to:item.next),
                                      when > now else { continue }
                                var date = calendar.dateComponents([.year,.month,.day],from:when)
                                date.hour = 9; date.minute = 0
                                let notice = UNMutableNotificationContent()
                                notice.title = "🎉 \(item.member.name)'s birthday is coming"
                                notice.body = "\(item.member.name)'s birthday is in \(lead) day\(lead == 1 ? "" : "s")."
                                notice.sound = .default
                                enqueue(UNNotificationRequest(
                                    identifier:"shakhayein.advance.\(item.member.id)",
                                    content:notice,
                                    trigger:UNCalendarNotificationTrigger(dateMatching:date,repeats:false)))
                            }
                        }
                        group.notify(queue:.main) {
                            guard revision == thisRevision else { return }
                            let detail: String?
                            if candidates.count > birthdayMembers.count {
                                detail = "iOS can keep only a limited number of scheduled alerts; export the calendar for larger families."
                            } else if errors > 0 {
                                detail = "Some birthday alerts could not be scheduled. Open Settings to check notifications."
                            } else {
                                detail = "Birthday alerts set for 9 AM. Advance reminders refresh whenever you open Shakhayein."
                            }
                            completion(max(0,allocated-errors),detail)
                        }
                    }
                }
            }
        }
    }
}
