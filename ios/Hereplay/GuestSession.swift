import Foundation
import Security
import SwiftUI

/// Trust is limited to the local address and leaf certificate in this invitation.
private final class HostTrust: NSObject, URLSessionTaskDelegate {
    let invitation: Invitation

    init(invitation: Invitation) { self.invitation = invitation }

    func urlSession(
        _ session: URLSession,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        let protection = challenge.protectionSpace
        guard protection.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              protection.host == invitation.address, let trust = protection.serverTrust,
              SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, invitation.address as CFString)) == errSecSuccess,
              SecTrustSetAnchorCertificates(trust, [invitation.certificate] as CFArray) == errSecSuccess,
              SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess,
              SecTrustEvaluateWithError(trust, nil),
              let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
              let leaf = chain.first,
              SecCertificateCopyData(leaf) == SecCertificateCopyData(invitation.certificate)
        else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }
        completionHandler(.useCredential, URLCredential(trust: trust))
    }

    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

@MainActor
final class GuestSession: ObservableObject {
    enum Phase {
        case ready
        case connecting
        case pending(String)
        case playing(PlayerScreen)
        case disconnected(String)
    }

    @Published private(set) var phase: Phase = .ready
    private var invitation: Invitation?
    private var credential: String?
    private var revision = -1
    private var socket: URLSessionWebSocketTask?
    private var session: URLSession?
    private var receiver: Task<Void, Never>?
    private var connectionTimeout: Task<Void, Never>?
    private var heartbeat: Task<Void, Never>?
    private var awaitingPong = false

    var canReconnect: Bool { invitation != nil }

    func join(_ text: String) {
        leave()
        do {
            invitation = try Invitation(text)
            reconnect()
        } catch {
            phase = .disconnected(GuestProtocolError.invitation.localizedDescription)
        }
    }

    func reconnect() {
        guard let invitation, socket == nil else { return }
        let config = URLSessionConfiguration.ephemeral
        config.allowsCellularAccess = false
        config.timeoutIntervalForRequest = 10
        config.httpShouldSetCookies = false
        config.urlCache = nil
        let session = URLSession(configuration: config, delegate: HostTrust(invitation: invitation), delegateQueue: nil)
        let socket = session.webSocketTask(with: invitation.url)
        socket.maximumMessageSize = 32_768
        self.session = session
        self.socket = socket
        revision = -1
        phase = .connecting

        let join = Join(schema: 1, token: credential == nil ? invitation.token : nil, credential: credential)
        socket.resume()
        receiver = Task { [weak self] in
            do {
                try await Self.send(join, on: socket)
                while !Task.isCancelled {
                    let message = try await socket.receive()
                    guard let self, self.socket === socket else { return }
                    guard case let .string(text) = message else { throw GuestProtocolError.screen }
                    let event = try JSONDecoder().decode(GuestMessage.self, from: Data(text.utf8))
                    try self.receive(event)
                }
            } catch {
                guard let self, self.socket === socket else { return }
                let detail = self.disconnectMessage(socket: socket, error: error)
                self.disconnect(detail)
            }
        }

        connectionTimeout = Task { [weak self] in
            try? await Task.sleep(for: .seconds(12))
            guard !Task.isCancelled, let self, self.socket === socket else { return }
            self.disconnect(GuestProtocolError.connection.localizedDescription)
        }

        heartbeat = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(5))
                guard !Task.isCancelled, let self, self.socket === socket else { return }
                if self.awaitingPong {
                    self.disconnect("The connection dropped. Reconnect when the host is reachable.")
                    return
                }
                self.awaitingPong = true
                socket.sendPing { [weak self] error in
                    Task { @MainActor in
                        guard let self, self.socket === socket else { return }
                        if error == nil { self.awaitingPong = false }
                        else { self.disconnect("The connection dropped. Reconnect when the host is reachable.") }
                    }
                }
            }
        }
    }

    func reconnect(using text: String) {
        guard let invitation else { return }
        do {
            let updated = try Invitation(text)
            guard updated.matchesHost(of: invitation) else {
                phase = .disconnected("This invitation is for a different game. Ask the host for the updated invitation.")
                return
            }
            disconnect("Reconnecting…")
            self.invitation = updated
            reconnect()
        } catch {
            phase = .disconnected(GuestProtocolError.invitation.localizedDescription)
        }
    }

    func act(_ action: String) {
        guard let socket, case let .playing(screen) = phase, screen.components.contains(where: {
            if case .button(_, action: let offered) = $0 { return offered == action }
            return false
        }) else { return }
        let move = Move(action: action, revision: revision)
        Task {
            do { try await Self.send(move, on: socket) }
            catch {
                guard self.socket === socket else { return }
                disconnect("The connection dropped. Reconnect to continue.")
            }
        }
    }

    func suspend() {
        guard socket != nil else { return }
        disconnect("Reconnect to return to your seat.")
    }

    func leave() {
        if let oldSocket = socket, let oldSession = session {
            clearConnection()
            if credential != nil {
                Task {
                    try? await Self.send(Leave(), on: oldSocket)
                    oldSocket.cancel(with: .normalClosure, reason: nil)
                    oldSession.finishTasksAndInvalidate()
                }
            } else {
                oldSocket.cancel(with: .normalClosure, reason: nil)
                oldSession.finishTasksAndInvalidate()
            }
        }
        invitation = nil
        credential = nil
        phase = .ready
    }

    private func receive(_ event: GuestMessage) throws {
        connectionTimeout?.cancel()
        switch event {
        case .pending(let code):
            guard credential == nil else { throw GuestProtocolError.screen }
            phase = .pending(code)
        case .approved(let newCredential):
            guard case .pending = phase else { throw GuestProtocolError.screen }
            credential = newCredential
        case .screen(let screen, let incomingRevision):
            guard credential != nil else { throw GuestProtocolError.screen }
            guard incomingRevision >= revision else { return }
            revision = incomingRevision
            phase = .playing(screen)
        }
    }

    private func disconnect(_ detail: String) {
        let oldSocket = socket
        let oldSession = session
        clearConnection()
        oldSocket?.cancel(with: .normalClosure, reason: nil)
        oldSession?.finishTasksAndInvalidate()
        phase = .disconnected(detail)
    }

    private func clearConnection() {
        socket = nil
        session = nil
        receiver?.cancel()
        receiver = nil
        heartbeat?.cancel()
        heartbeat = nil
        awaitingPong = false
        connectionTimeout?.cancel()
        connectionTimeout = nil
    }

    private func disconnectMessage(socket: URLSessionWebSocketTask, error: Error) -> String {
        if error is GuestProtocolError || error is DecodingError { return GuestProtocolError.screen.localizedDescription }
        if socket.closeCode == .policyViolation { return "The host declined or closed the invitation." }
        if case .connecting = phase { return GuestProtocolError.connection.localizedDescription }
        return "Disconnected from the host."
    }

    private static func send(_ value: some Encodable, on socket: URLSessionWebSocketTask) async throws {
        let data = try JSONEncoder().encode(value)
        try await socket.send(.string(String(decoding: data, as: UTF8.self)))
    }

    private struct Join: Encodable {
        let type = "join"
        let schema: Int
        let token: String?
        let credential: String?
    }

    private struct Move: Encodable {
        let type = "action"
        let action: String
        let revision: Int
    }

    private struct Leave: Encodable { let type = "leave" }
}
