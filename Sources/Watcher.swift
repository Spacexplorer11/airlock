import AppKit

/// Starts a LookAway break when you leave an app that is still building, and ends it with the build.
@MainActor
final class Watcher: ObservableObject {
    private struct Hold {
        let owner: pid_t
        let name: String
        let end: Date
        var lastStart: Date
        var quietChecks = 0
    }

    static let breakLength: TimeInterval = 30 * 60

    @Published private(set) var waitingFor: String?
    private var hold: Hold? { didSet { waitingFor = hold?.name } }
    private var frontApp: pid_t?
    /// Apps whose job outlasted a full break. They get no second one until that job ends.
    private var spent: Set<pid_t> = []
    private var timer: Timer?
    private let chess: ChessPause

    init(chess: ChessPause) {
        self.chess = chess
    }

    func start() {
        frontApp = NSWorkspace.shared.frontmostApplication?.processIdentifier
        NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main
        ) { [weak self] note in
            guard let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication else { return }
            MainActor.assumeIsolated { self?.switched(to: app) }
        }
    }

    private func switched(to app: NSRunningApplication) {
        let pid = app.processIdentifier
        // The break screen itself takes focus and then hands it back.
        guard app.bundleIdentifier != LookAway.bundleID, pid != getpid(), pid != frontApp else { return }
        frontApp = pid
        // A dev server or build that opens an app does so just as it finishes. Give it a moment.
        checkAgain(after: 0.4)
    }

    private func checkAgain(after delay: TimeInterval) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            MainActor.assumeIsolated { self?.holdIfBuilding() }
        }
    }

    private func holdIfBuilding() {
        guard hold == nil, !chess.isPlaying, let front = frontApp, LookAway.pid != nil else { return }
        let jobs = Jobs.running()
        spent.formIntersection(jobs.map(\.owner))
        guard let job = jobs.first(where: { $0.owner != front && !spent.contains($0.owner) }) else { return }

        // Skip jobs that finish within a second, so the screen does not flash.
        let age = -job.started.timeIntervalSinceNow
        if age < 1 { return checkAgain(after: 1 - age) }

        if LookAway.isInFront { return Log.write("No break for \(job.name): LookAway is already in front") }

        Log.write("Break: \(job.name) has run for \(Int(age))s in \(appName(job.owner)), and you switched to \(appName(front)). \(Jobs.trace(job))")
        let now = Date()
        guard startBreak(for: job.name, seconds: Self.breakLength) else { return }
        hold = Hold(owner: job.owner, name: job.name, end: now + Self.breakLength, lastStart: now)
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.check() }
        }
    }

    private func check() {
        guard var current = hold else { return }
        guard LookAway.pid != nil else { return release("LookAway quit") }
        if chess.isPlaying {
            if LookAway.isShowingBreak { LookAway.endBreak() }
            chess.pauseAgain()
            return release("a chess game started")
        }
        if Date() >= current.end {
            spent.insert(current.owner)
            return release("\(current.name) outlasted the full break")
        }

        // Builds leave short gaps between compiler processes, so wait for three quiet checks.
        let isRunning = Jobs.running().contains { $0.owner == current.owner }
        current.quietChecks = isRunning ? 0 : current.quietChecks + 1
        if current.quietChecks >= 3 {
            if LookAway.isShowingBreak { LookAway.endBreak() }
            return release("\(current.name) finished")
        }

        // The break was skipped while the job is still going, so put it back.
        if isRunning, !LookAway.isShowingBreak, -current.lastStart.timeIntervalSinceNow > 2 {
            Log.write("Break skipped while \(current.name) is still running, so it is coming back")
            current.lastStart = Date()
            guard startBreak(for: current.name, seconds: current.end.timeIntervalSinceNow) else { return release("LookAway refused the break") }
        }
        hold = current
    }

    private func startBreak(for name: String, seconds: TimeInterval) -> Bool {
        LookAway.startBreak(seconds: max(1, Int(seconds)), message: "\(name) is still running. You'll be back when it's done.")
    }

    private func appName(_ pid: pid_t) -> String {
        NSRunningApplication(processIdentifier: pid)?.localizedName ?? "process \(pid)"
    }

    private func release(_ reason: String) {
        Log.write("Break over: \(reason)")
        hold = nil
        timer?.invalidate()
        timer = nil
    }
}
