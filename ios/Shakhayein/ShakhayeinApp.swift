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
            case "treeExport":
                guard let document = payload["document"] as? [String:Any] else { return }
                let destination = payload["destination"] as? String ?? "share"
                DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                    let pdf = FamilyTreePDF.make(document: document)
                    guard !pdf.isEmpty else { return }
                    DispatchQueue.main.async {
                        guard let vc = self?.webView?.window?.rootViewController else { return }
                        if destination == "print" {
                            let printer = UIPrintInteractionController.shared
                            let info = UIPrintInfo(dictionary: nil)
                            info.jobName = "Shakhayein Family Tree"
                            info.outputType = .general
                            info.orientation = .landscape
                            printer.printInfo = info
                            printer.printingItem = pdf
                            printer.present(animated: true, completionHandler: nil)
                        } else {
                            let filename = "Shakhayein-Family-Tree.pdf"
                            let url = FileManager.default.temporaryDirectory.appendingPathComponent(filename)
                            do {
                                try pdf.write(to: url, options: .atomic)
                                let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                                if let popover = sheet.popoverPresentationController {
                                    popover.sourceView = vc.view
                                    popover.sourceRect = CGRect(x: vc.view.bounds.midX,
                                        y: vc.view.bounds.midY, width: 1, height: 1)
                                }
                                vc.present(sheet, animated: true)
                            } catch {
                                print("PDF export failed: \(error.localizedDescription)")
                            }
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

// Vector PDF renderer: standard A4 landscape, one parental family per page.
// All family groups are included regardless of how far the user scrolled or zoomed.
// Multiple siblings paginate without clipping their names or separating couple boxes.
private enum FamilyTreePDF {
    private static let page = CGRect(x: 0, y: 0, width: 842, height: 595)
    private static let margin: CGFloat = 38
    private static let maxChildren = 4
    private static let darkGreen = UIColor(red: 0.13, green: 0.34, blue: 0.25, alpha: 1)
    private static let leafGreen = UIColor(red: 0.33, green: 0.59, blue: 0.43, alpha: 1)
    private static let parchment = UIColor(red: 0.98, green: 0.99, blue: 0.97, alpha: 1)

    private struct Page {
        let branch: String
        let subtitle: String
        let title: String
        let parents: [[String: Any]]
        let children: [[String: Any]]
        let suggested: Bool
        let continuation: Int
        let continuationCount: Int
    }

    private static func text(_ value: String, in rect: CGRect, size: CGFloat,
                             bold: Bool = false, color: UIColor = darkGreen,
                             alignment: NSTextAlignment = .left) {
        let style = NSMutableParagraphStyle()
        style.alignment = alignment
        style.lineBreakMode = .byTruncatingTail
        let font = bold ? UIFont.systemFont(ofSize: size, weight: .semibold)
                        : UIFont.systemFont(ofSize: size)
        (value as NSString).draw(in: rect, withAttributes: [
            .font: font, .foregroundColor: color, .paragraphStyle: style
        ])
    }

    private static func rounded(_ rect: CGRect, radius: CGFloat, fill: UIColor,
                                border: UIColor? = nil, lineWidth: CGFloat = 1) {
        let path = UIBezierPath(roundedRect: rect, cornerRadius: radius)
        fill.setFill()
        path.fill()
        if let border = border {
            border.setStroke()
            path.lineWidth = lineWidth
            path.stroke()
        }
    }

    private static func drawPerson(_ person: [String: Any], at rect: CGRect) {
        rounded(rect, radius: 12, fill: .white,
                border: UIColor(red: 0.68, green: 0.79, blue: 0.70, alpha: 1), lineWidth: 1.3)
        let name = person["name"] as? String ?? "Unnamed"
        let birth = person["birth"] as? String ?? "Birth date unknown"
        let deceased = person["departed"] as? Bool ?? false
        text(name, in: CGRect(x: rect.minX+9, y:rect.minY+15,
                              width:rect.width-18, height:36),
             size: 13, bold: true, alignment: .center)
        text(birth, in: CGRect(x:rect.minX+8, y:rect.minY+53,
                               width:rect.width-16, height:18),
             size: 9.5, color: .darkGray, alignment: .center)
        if deceased {
            text("In memory", in: CGRect(x:rect.minX+8, y:rect.minY+71,
                                        width:rect.width-16, height:16),
                 size: 9, color: UIColor(red:0.56,green:0.39,blue:0.27,alpha:1),
                 alignment: .center)
        }
    }

    private static func stroke(_ ctx: CGContext, from: CGPoint, to: CGPoint,
                               dashed: Bool) {
        ctx.saveGState()
        ctx.setStrokeColor((dashed ? UIColor(red:0.71,green:0.55,blue:0.29,alpha:1)
                                      : leafGreen).cgColor)
        ctx.setLineWidth(2.3)
        ctx.setLineCap(.round)
        if dashed { ctx.setLineDash(phase: 0, lengths: [5, 4]) }
        ctx.move(to: from)
        ctx.addLine(to: to)
        ctx.strokePath()
        ctx.restoreGState()
    }

    private static func allPages(_ document: [String: Any]) -> [Page] {
        let sections = document["sections"] as? [[String: Any]] ?? []
        var pages: [Page] = []
        for section in sections {
            let branch = section["title"] as? String ?? "Family Tree"
            let subtitle = section["subtitle"] as? String ?? "Family relationships"
            let groups = section["groups"] as? [[String: Any]] ?? []
            for group in groups {
                let parents = group["parents"] as? [[String: Any]] ?? []
                guard !parents.isEmpty else { continue }
                let children = group["children"] as? [[String: Any]] ?? []
                let count = max(1, (children.count + maxChildren - 1) / maxChildren)
                for index in 0..<count {
                    let lower = index * maxChildren
                    let upper = min(children.count, lower + maxChildren)
                    let chunk = lower < upper ? Array(children[lower..<upper]) : []
                    pages.append(Page(
                        branch: branch, subtitle: subtitle,
                        title: group["heading"] as? String ?? "Family",
                        parents: Array(parents.prefix(2)), children: chunk,
                        suggested: group["suggested"] as? Bool ?? false,
                        continuation: index+1, continuationCount: count
                    ))
                }
            }
        }
        return pages
    }

    static func make(document: [String: Any]) -> Data {
        let pages = allPages(document)
        guard !pages.isEmpty else { return Data() }
        let format = UIGraphicsPDFRendererFormat()
        format.documentInfo = [
            (kCGPDFContextTitle as String): "Shakhayein - Family Tree",
            (kCGPDFContextCreator as String): "Shakhayein iPhone"
        ]
        let renderer = UIGraphicsPDFRenderer(bounds: page, format: format)
        return renderer.pdfData { output in
            for (pageIndex, family) in pages.enumerated() {
                output.beginPage()
                let ctx = output.cgContext
                parchment.setFill()
                ctx.fill(page)

                // Evergreen brand header and readable family branch title.
                darkGreen.setFill()
                ctx.fill(CGRect(x:0,y:0,width:page.width,height:76))
                text("SHAKHAYEIN", in:CGRect(x:margin,y:17,width:390,height:28),
                     size:24,bold:true,color:.white)
                text("FAMILY TREE / PRINTABLE REGISTER",
                     in:CGRect(x:margin,y:50,width:430,height:15),
                     size:9,color:UIColor.white.withAlphaComponent(0.82))
                text(family.branch, in:CGRect(x:margin,y:92,width:600,height:27),
                     size:20,bold:true)
                text(family.subtitle, in:CGRect(x:margin,y:121,width:610,height:20),
                     size:10,color:UIColor.darkGray)
                text(family.title, in:CGRect(x:margin,y:146,width:758,height:20),
                     size:12,bold:true)
                if family.continuationCount > 1 {
                    text("Children - part \(family.continuation) of \(family.continuationCount)",
                         in:CGRect(x:620,y:124,width:184,height:17),
                         size:10,color:.darkGray,alignment:.right)
                }

                let parents = family.parents
                let parentW:CGFloat = 180, parentH:CGFloat = 92
                let parentGap:CGFloat = 30
                let total = CGFloat(parents.count)*parentW +
                    CGFloat(max(0, parents.count-1))*parentGap
                let parentLeft = (page.width-total)/2
                let top: CGFloat = 195
                if parents.count > 1 {
                    rounded(CGRect(x:parentLeft-14,y:top-12,width:total+28,height:parentH+24),
                            radius:17,fill:UIColor(red:0.89,green:0.96,blue:0.90,alpha:1),
                            border:leafGreen,lineWidth:1.8)
                    text("PARENTS / COUPLE",
                         in:CGRect(x:parentLeft,y:top-27,width:total,height:17),
                         size:10,bold:true,color:darkGreen,alignment:.center)
                }
                let positions = parents.indices.map { parentLeft + CGFloat($0)*(parentW+parentGap) }
                for (i, person) in parents.enumerated() {
                    drawPerson(person,at:CGRect(x:positions[i],y:top,width:parentW,height:parentH))
                }

                if family.suggested {
                    text("Possible co-parent - confirm relationship in Shakhayein",
                         in:CGRect(x:180,y:299,width:485,height:18),
                         size:10,color:UIColor(red:0.53,green:0.39,blue:0.20,alpha:1),
                         alignment:.center)
                }

                let kids = family.children
                if kids.isEmpty {
                    text("No children recorded in this family unit",
                         in:CGRect(x:margin,y:367,width:page.width-margin*2,height:30),
                         size:14,color:.gray,alignment:.center)
                } else {
                    let parentCenters = positions.map { $0+parentW/2 }
                    let jointY:CGFloat = 312
                    let source = parentCenters.reduce(CGFloat(0),+)
                        / CGFloat(parentCenters.count)
                    for x in parentCenters {
                        stroke(ctx,from:CGPoint(x:x,y:top+parentH),
                               to:CGPoint(x:x,y:jointY),dashed:family.suggested)
                    }
                    if parentCenters.count == 2 {
                        stroke(ctx,from:CGPoint(x:parentCenters.min()!,y:jointY),
                               to:CGPoint(x:parentCenters.max()!,y:jointY),
                               dashed:family.suggested)
                    }
                    ctx.saveGState()
                    leafGreen.setFill()
                    ctx.fillEllipse(in:CGRect(x:source-4,y:jointY-4,width:8,height:8))
                    ctx.restoreGState()
                    let busY:CGFloat = 359
                    stroke(ctx,from:CGPoint(x:source,y:jointY),
                           to:CGPoint(x:source,y:busY),dashed:family.suggested)
                    let childW:CGFloat = 166, childH:CGFloat = 94, childGap:CGFloat = 14
                    let kidsWidth = CGFloat(kids.count)*childW +
                        CGFloat(max(0,kids.count-1))*childGap
                    let childLeft = (page.width-kidsWidth)/2
                    let centers = kids.indices.map { childLeft+CGFloat($0)*(childW+childGap)+childW/2 }
                    stroke(ctx,from:CGPoint(x:min(source,centers.min()!),y:busY),
                           to:CGPoint(x:max(source,centers.max()!),y:busY),
                           dashed:family.suggested)
                    for (i, child) in kids.enumerated() {
                        stroke(ctx,from:CGPoint(x:centers[i],y:busY),
                               to:CGPoint(x:centers[i],y:379),
                               dashed:family.suggested)
                        drawPerson(child,at:CGRect(x:childLeft+CGFloat(i)*(childW+childGap),
                                                   y:379,width:childW,height:childH))
                    }
                    text("CHILDREN / NEXT GENERATION",
                         in:CGRect(x:margin,y:492,width:page.width-margin*2,height:22),
                         size:11,bold:true,color:darkGreen,alignment:.center)
                }

                // Print date and page numbering - all vector and selectable text.
                let footer = "Shakhayein family register - Birth dates and relationships reflect saved records."
                text(footer,in:CGRect(x:margin,y:550,width:595,height:18),size:9,color:.gray)
                text("Page \(pageIndex+1) / \(pages.count)",
                     in:CGRect(x:685,y:550,width:116,height:18),
                     size:10,color:darkGreen,alignment:.right)
                leafGreen.setFill()
                ctx.fill(CGRect(x:margin,y:540,width:page.width-margin*2,height:1))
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
