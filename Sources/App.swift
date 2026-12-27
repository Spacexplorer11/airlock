import ServiceManagement
import SwiftUI

@main
struct AirlockApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        MenuBarExtra("Airlock", systemImage: "hourglass") {
            MenuView(watcher: delegate.watcher, chess: delegate.chess)
        }
    }
}

private struct MenuView: View {
    @ObservedObject var watcher: Watcher
    @ObservedObject var chess: ChessPause

    var body: some View {
        Text(status)
        Divider()
        Button("Quit Airlock") { NSApp.terminate(nil) }
    }

    private var status: String {
        if chess.isPlaying { return "Breaks wait for your chess game" }
        return watcher.waitingFor.map { "Waiting for \($0)" } ?? "Watching for builds"
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let chess = ChessPause()
    private(set) lazy var watcher = Watcher(chess: chess)

    func applicationDidFinishLaunching(_ notification: Notification) {
        Log.write("Airlock opened")
        LookAway.requestPermission()
        watcher.start()
        chess.start()
        do { try SMAppService.mainApp.register() } catch { Log.write("Could not open at login: \(error)") }
    }

    func applicationWillTerminate(_ notification: Notification) {
        chess.gameEnded()
        Log.write("Airlock quit")
    }
}
