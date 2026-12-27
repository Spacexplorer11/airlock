import Darwin
import Foundation

/// Something dev-related that is still working: a compile, a test run, an install, or a script
/// that has not started serving yet.
struct Job {
    let name: String
    let pid: pid_t
    /// The app the job runs in, such as Terminal or Xcode.
    let owner: pid_t
    let started: Date
}

enum Jobs {
    /// Scripts still going after this long are treated as programs, not as something to wait for.
    static let scriptLimit: TimeInterval = 30 * 60

    enum Kind: Equatable {
        /// Counts wherever it runs, including Xcode.
        case build(String)
        /// Counts only in the foreground of a terminal, because editors and agents keep many
        /// node and python helpers running in the background.
        case script(String)
    }

    static func running() -> [Job] {
        let processes = userProcesses()
        let groups = Dictionary(grouping: processes) { $0.kp_eproc.e_pgid }
        var jobs: [Job] = []
        for process in processes {
            let pid = process.kp_proc.p_pid
            guard let arguments = arguments(of: pid), let kind = classify(arguments), !isUnattended(pid) else { continue }
            let start = process.kp_proc.p_un.__p_starttime
            let started = Date(timeIntervalSince1970: Double(start.tv_sec) + Double(start.tv_usec) / 1e6)
            let name: String
            switch kind {
            case .build(let tool):
                name = tool
            case .script(let script):
                guard isInTerminalForeground(process), -started.timeIntervalSinceNow < scriptLimit else { continue }
                name = script
            }
            // A dev server is up once anything in its process group accepts connections.
            let group = groups[process.kp_eproc.e_pgid] ?? []
            if group.contains(where: { isListening($0.kp_proc.p_pid) }) { continue }
            jobs.append(Job(name: name, pid: pid, owner: responsiblePID(pid), started: started))
        }
        return jobs.sorted { $0.started < $1.started }
    }

    /// The job's command followed by whatever launched it, for the log.
    static func trace(_ job: Job) -> String {
        var steps: [String] = []
        var pid = job.pid
        while pid > 1, steps.count < 8, let process = process(pid) {
            var name = process.kp_proc.p_comm
            let command = arguments(of: pid)?.joined(separator: " ")
                ?? withUnsafeBytes(of: &name) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
            steps.append("[\(pid)] \(command.prefix(300))")
            pid = process.kp_eproc.e_ppid
        }
        return steps.isEmpty ? "[\(job.pid)] already exited" : steps.joined(separator: " <- ")
    }

    // MARK: Classification

    private static let buildTools: Set<String> = [
        "clang", "clang++", "gcc", "g++", "cc", "c++", "ld", "swiftc", "swift-frontend", "swift-driver",
        "swift-build", "swift-test", "swift-run", "swift-package", "xcodebuild", "actool", "ibtool",
        "rustc", "cargo", "go", "make", "gmake", "cmake", "ctest", "ninja", "javac", "kotlinc", "mvn",
        "tsc", "webpack", "esbuild", "pytest", "jest", "vitest",
    ]
    /// xcodebuild also answers questions. Apple's git and clang stubs ask it where the real tool is
    /// after every restart, which takes seconds and builds nothing.
    private static let xcodebuildQueries: Set<String> = [
        "-find", "-find-executable", "-find-library", "-version", "-list", "-showsdks", "-showBuildSettings",
    ]
    private static let packageManagers: Set<String> = [
        "npm", "pnpm", "yarn", "bun", "pip", "pip3", "uv", "poetry", "brew", "brew.rb",
    ]
    private static let packageCommands: Set<String> = [
        "install", "i", "ci", "add", "update", "upgrade", "sync", "build", "test",
    ]
    private static let runtimes: Set<String> = [
        "node", "bun", "deno", "python", "ruby", "npm", "pnpm", "yarn", "npx", "bunx", "uv",
    ]

    static func classify(_ raw: [String]) -> Kind? {
        // npm replaces its arguments with one string, such as "npm install".
        var words = raw.first.map { $0.hasPrefix("np") ? $0.split(separator: " ").map(String.init) : [$0] } ?? []
        words += raw.dropFirst()
        words.removeAll(where: \.isEmpty)
        guard let first = words.first else { return nil }

        let isBackgroundOrEndless = words.contains {
            ["--watch", "watch", "-index-file"].contains($0) || $0.hasPrefix("--service") || $0.contains("index-build")
        }
        if isBackgroundOrEndless { return nil }

        var tool = basename(first)
        if tool.lowercased().hasPrefix("python") { tool = "python" }
        var rest = Array(words.dropFirst())

        if tool == "java" {
            return words.contains { $0.contains("GradleWrapperMain") || $0.contains("maven") } ? .build("gradle") : nil
        }
        if let kind = build(tool, rest) { return kind }
        guard runtimes.contains(tool) else { return nil }

        // Look at what the runtime runs: "node …/bin/tsc", "python -m pytest", "bun run build".
        if rest.first == "-m" || rest.first == "run" { rest.removeFirst() }
        guard let index = rest.firstIndex(where: { !$0.hasPrefix("-") }) else { return nil }
        let script = basename(rest[index])
        if let kind = build(script, Array(rest[(index + 1)...])) { return kind }
        if packageManagers.contains(tool), packageCommands.contains(script) { return .build("\(tool) \(script)") }
        return .script("\(tool) \(script)")
    }

    /// Whether a process is, or was launched by, something people leave running in the background: a
    /// coding agent or routine updating. Launched ones include compilers under "brew upgrade".
    private static func isUnattended(_ pid: pid_t) -> Bool {
        var pid = pid
        while pid > 1, let process = process(pid) {
            if let arguments = arguments(of: pid), isAgent(arguments) || isUpkeep(arguments) { return true }
            pid = process.kp_eproc.e_ppid
        }
        return false
    }

    /// Command names, in the case they are typed. Desktop apps such as Claude and Cursor are left out,
    /// because you can type commands in their terminals yourself. "agent" is Cursor's.
    private static let knownAgents: Set<String> = [
        "agent", "aider", "amp", "claude", "codex", "copilot", "cursor-agent", "gemini", "goose", "opencode",
    ]
    /// The known agents and any the user added with the `defaults` command in the README.
    private static var agents: Set<String> {
        knownAgents.union(UserDefaults.standard.stringArray(forKey: "agents") ?? [])
    }

    static func isAgent(_ arguments: [String]) -> Bool {
        guard let first = arguments.first else { return false }
        if agents.contains(basename(first)) { return true }
        // Some are scripts: "node …/bin/codex", "python …/bin/aider".
        let runtime = basename(first).lowercased()
        guard runtimes.contains(runtime) || runtime.hasPrefix("python"),
              let script = arguments.dropFirst().first(where: { !$0.hasPrefix("-") }) else { return false }
        return agents.contains(basename(script))
    }

    static func isUpkeep(_ arguments: [String]) -> Bool {
        if arguments.contains(where: { ["install-update", "npm@latest"].contains($0) || $0.hasSuffix(" npm@latest") }) { return true }
        guard let brew = arguments.firstIndex(where: { ["brew", "brew.rb", "brew.sh"].contains(basename($0)) }),
              let command = arguments[(brew + 1)...].first(where: { !$0.hasPrefix("-") }) else { return false }
        return ["update", "update-report", "upgrade", "cleanup"].contains(command)
    }

    private static func build(_ tool: String, _ rest: [String]) -> Kind? {
        let tool = tool.hasSuffix(".js") ? String(tool.dropLast(3)) : tool
        if tool == "xcodebuild", !xcodebuildQueries.isDisjoint(with: rest) { return nil }
        if buildTools.contains(tool) { return .build(tool) }
        if packageManagers.contains(tool), let command = rest.first(where: { !$0.hasPrefix("-") }),
           packageCommands.contains(command) {
            return .build("\(tool == "brew.rb" ? "brew" : tool) \(command)")
        }
        return nil
    }

    private static func basename(_ path: String) -> String { (path as NSString).lastPathComponent }

    // MARK: Process details

    private static func userProcesses() -> [kinfo_proc] {
        var mib = [CTL_KERN, KERN_PROC, KERN_PROC_UID, Int32(bitPattern: getuid())]
        var size = 0
        guard sysctl(&mib, 4, nil, &size, nil, 0) == 0 else { return [] }
        size += 64 * MemoryLayout<kinfo_proc>.stride
        var list = [kinfo_proc](repeating: kinfo_proc(), count: size / MemoryLayout<kinfo_proc>.stride)
        size = list.count * MemoryLayout<kinfo_proc>.stride
        guard sysctl(&mib, 4, &list, &size, nil, 0) == 0 else { return [] }
        return Array(list.prefix(size / MemoryLayout<kinfo_proc>.stride))
    }

    private static func process(_ pid: pid_t) -> kinfo_proc? {
        var mib = [CTL_KERN, KERN_PROC, KERN_PROC_PID, pid]
        var info = kinfo_proc()
        var size = MemoryLayout<kinfo_proc>.stride
        guard sysctl(&mib, 4, &info, &size, nil, 0) == 0, size > 0 else { return nil }
        return info
    }

    private static func arguments(of pid: pid_t) -> [String]? {
        var mib = [CTL_KERN, KERN_PROCARGS2, pid]
        var size = 0
        guard sysctl(&mib, 3, nil, &size, nil, 0) == 0, size > 4 else { return nil }
        var buffer = [UInt8](repeating: 0, count: size)
        guard sysctl(&mib, 3, &buffer, &size, nil, 0) == 0, size > 4 else { return nil }
        let count = Int(buffer.withUnsafeBytes { $0.load(as: Int32.self) })
        // Layout: argument count, executable path, zero padding, then the arguments.
        var index = 4
        while index < size, buffer[index] != 0 { index += 1 }
        while index < size, buffer[index] == 0 { index += 1 }
        var result: [String] = []
        while result.count < count, index < size {
            let end = buffer[index..<size].firstIndex(of: 0) ?? size
            result.append(String(decoding: buffer[index..<end], as: UTF8.self))
            index = end + 1
        }
        return result
    }

    private static func isInTerminalForeground(_ process: kinfo_proc) -> Bool {
        let info = process.kp_eproc
        guard info.e_tdev != -1, info.e_pgid == info.e_tpgid, let name = devname(info.e_tdev, S_IFCHR) else { return false }
        let terminal = open("/dev/" + String(cString: name), O_RDONLY | O_NOCTTY | O_NONBLOCK)
        guard terminal >= 0 else { return false }
        defer { close(terminal) }
        var settings = termios()
        guard tcgetattr(terminal, &settings) == 0 else { return false }
        // Interactive programs, such as amp, vim or a REPL, read keys one at a time.
        return settings.c_lflag & tcflag_t(ICANON) != 0
    }

    private static func isListening(_ pid: pid_t) -> Bool {
        let size = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, nil, 0)
        guard size > 0 else { return false }
        var descriptors = [proc_fdinfo](repeating: proc_fdinfo(), count: Int(size) / MemoryLayout<proc_fdinfo>.stride)
        let used = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, &descriptors, size)
        return descriptors.prefix(max(0, Int(used)) / MemoryLayout<proc_fdinfo>.stride).contains { descriptor in
            guard descriptor.proc_fdtype == UInt32(PROX_FDTYPE_SOCKET) else { return false }
            var socket = socket_fdinfo()
            let length = Int32(MemoryLayout<socket_fdinfo>.size)
            guard proc_pidfdinfo(pid, descriptor.proc_fd, PROC_PIDFDSOCKETINFO, &socket, length) == length else { return false }
            return socket.psi.soi_kind == Int32(SOCKINFO_TCP)
                && socket.psi.soi_proto.pri_tcp.tcpsi_state == Int32(TSI_S_LISTEN)
        }
    }

    /// The app macOS holds responsible for a process. Xcode's compilers are not its child
    /// processes, so walking up the parents would miss them.
    private static func responsiblePID(_ pid: pid_t) -> pid_t {
        typealias Lookup = @convention(c) (pid_t) -> pid_t
        let anyImage = UnsafeMutableRawPointer(bitPattern: -2)
        guard let symbol = dlsym(anyImage, "responsibility_get_pid_responsible_for_pid") else { return pid }
        return unsafeBitCast(symbol, to: Lookup.self)(pid)
    }
}
