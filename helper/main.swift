// HerdrNotify: native macOS UserNotifications helper for herdr-macos-notify.
// Posts notifications with Herdr's app icon and handles click-to-focus even
// after the posting process has exited (macOS relaunches the app bundle to
// deliver the UNNotificationResponse).
//
// Usage:
//   HerdrNotify post <title> <subtitle> <body> <targetJson> <threadId> [herdrAppPath]

import AppKit
import UserNotifications

let herdrBundleId = "dev.herdr.app"
let fallbackHerdrPaths = [
  NSHomeDirectory() + "/.local/bin/herdr-app",
  "/opt/homebrew/bin/herdr-app",
  "/usr/local/bin/herdr-app",
]

func fallbackOsascript(title: String, subtitle: String, body: String) {
  let proc = Process()
  proc.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
  proc.arguments = [
    "-e", "on run argv",
    "-e", "display notification (item 3 of argv) with title (item 1 of argv) subtitle (item 2 of argv)",
    "-e", "end run",
    "--",
    title,
    subtitle,
    body,
  ]
  guard (try? proc.run()) != nil else { return }
  proc.waitUntilExit()
}

func fail(_ message: String, code: Int32 = 1) -> Never {
  FileHandle.standardError.write("HerdrNotify: \(message)\n".data(using: .utf8)!)
  exit(code)
}

final class NotifyApp: NSObject, NSApplicationDelegate, UNUserNotificationCenterDelegate {
  let center = UNUserNotificationCenter.current()

  func applicationWillFinishLaunching(_ notification: Notification) {
    center.delegate = self
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    let args = Array(CommandLine.arguments.dropFirst())
    if args.first == "post" {
      guard args.count >= 6 else {
        fail("usage: post <title> <subtitle> <body> <targetJson> <threadId> [herdrAppPath]", code: 64)
      }
      post(
        title: args[1],
        subtitle: args[2],
        body: args[3],
        target: args[4],
        threadId: args[5],
        herdrPath: args.count > 6 ? args[6] : ""
      )
    } else {
      // Launched by macOS to deliver a notification click; exit after timeout if none arrives.
      DispatchQueue.main.asyncAfter(deadline: .now() + 10.0) {
        exit(0)
      }
    }
  }

  func post(title: String, subtitle: String, body: String, target: String, threadId: String, herdrPath: String) {
    center.requestAuthorization(options: [.alert, .sound]) { granted, error in
      guard granted else {
        fallbackOsascript(title: title, subtitle: subtitle, body: body)
        fail("notification permission denied (\(error?.localizedDescription ?? "disabled")); allow Herdr in System Settings > Notifications", code: 2)
      }

      let content = UNMutableNotificationContent()
      content.title = title
      if !subtitle.isEmpty {
        content.subtitle = subtitle
      }
      content.body = body.isEmpty ? (subtitle.isEmpty ? title : subtitle) : body
      if !threadId.isEmpty {
        content.threadIdentifier = threadId
      }
      content.userInfo = [
        "target": target,
        "herdr": herdrPath,
      ]

      let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
      self.center.add(request) { err in
        if let err {
          fail("failed to post notification: \(err.localizedDescription)", code: 1)
        }
        // Small grace delay ensures Notification Center accepts delivery cleanly before exit.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
          exit(0)
        }
      }
    }
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    completionHandler([.banner, .list])
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    let info = response.notification.request.content.userInfo
    completionHandler()

    guard response.actionIdentifier == UNNotificationDefaultActionIdentifier else {
      exit(0)
    }

    if let target = info["target"] as? String, !target.isEmpty {
      focusAgent(target: target, herdrPath: info["herdr"] as? String ?? "")
    }

    guard let appURL = NSWorkspace.shared.urlForApplication(withBundleIdentifier: herdrBundleId) else {
      exit(0)
    }
    let config = NSWorkspace.OpenConfiguration()
    config.activates = true
    NSWorkspace.shared.openApplication(at: appURL, configuration: config) { _, _ in
      exit(0)
    }
  }

  func focusAgent(target: String, herdrPath: String) {
    let candidates = ([herdrPath] + fallbackHerdrPaths).filter { !$0.isEmpty }
    guard let bin = candidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else {
      return
    }
    let proc = Process()
    proc.executableURL = URL(fileURLWithPath: bin)
    proc.arguments = ["do", "agent.focus", target]
    guard (try? proc.run()) != nil else { return }
    proc.waitUntilExit()
  }
}

let app = NSApplication.shared
let delegate = NotifyApp()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
