import Foundation
import Security

enum GuestProtocolError: LocalizedError {
    case invitation
    case screen
    case connection

    var errorDescription: String? {
        switch self {
        case .invitation: return "This here-play invitation is invalid. Ask the host for a fresh one."
        case .screen: return "The host sent a screen this app cannot display."
        case .connection: return "Could not verify or reach the host. Check the Wi-Fi network and invitation."
        }
    }
}

struct Invitation {
    let url: URL
    let address: String
    let sessionID: String
    let token: String
    let certificate: SecCertificate

    init(_ text: String) throws {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.utf8.count <= 2048 else { throw GuestProtocolError.invitation }
        let fields = trimmed.split(separator: ":", omittingEmptySubsequences: false).map(String.init)
        guard fields.count == 7, fields[0] == "hereplay", fields[1] == "1",
              Self.isLocalIPv4(fields[2]), let port = Int(fields[3]), (1...65535).contains(port),
              isIdentifier(fields[4], length: 16), isIdentifier(fields[5], length: 32),
              let der = Self.base64URL(fields[6]),
              let certificate = SecCertificateCreateWithData(nil, der as CFData),
              let url = URL(string: "wss://\(fields[2]):\(port)/session/\(fields[4])")
        else { throw GuestProtocolError.invitation }
        self.url = url
        self.address = fields[2]
        self.sessionID = fields[4]
        self.token = fields[5]
        self.certificate = certificate
    }

    func matchesHost(of previous: Invitation) -> Bool {
        guard sessionID == previous.sessionID,
              let oldKey = SecCertificateCopyKey(previous.certificate),
              let newKey = SecCertificateCopyKey(certificate),
              let oldData = SecKeyCopyExternalRepresentation(oldKey, nil),
              let newData = SecKeyCopyExternalRepresentation(newKey, nil)
        else { return false }
        return oldData == newData
    }

    private static func isLocalIPv4(_ value: String) -> Bool {
        let fields = value.split(separator: ".", omittingEmptySubsequences: false)
        let octets = fields.compactMap { UInt8($0) }
        guard fields.count == 4, octets.count == 4,
              octets.map(String.init).joined(separator: ".") == value
        else { return false }
        return octets[0] == 10
            || (octets[0] == 172 && (16...31).contains(octets[1]))
            || (octets[0] == 192 && octets[1] == 168)
    }

    private static func base64URL(_ value: String) -> Data? {
        var encoded = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        encoded += String(repeating: "=", count: (4 - encoded.count % 4) % 4)
        return Data(base64Encoded: encoded)
    }
}

func isIdentifier(_ value: String, length: Int) -> Bool {
    value.utf8.count == length && value.utf8.allSatisfy {
        (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0) || $0 == 45 || $0 == 95
    }
}

enum GuestMessage: Decodable {
    case pending(String)
    case approved(String)
    case screen(PlayerScreen, revision: Int)

    private enum Key: String, CodingKey { case type, code, credential, screen, revision }

    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: Key.self)
        switch try fields.decode(String.self, forKey: .type) {
        case "pending":
            let code = try fields.decode(String.self, forKey: .code)
            guard isIdentifier(code, length: 4) else { throw GuestProtocolError.screen }
            self = .pending(code)
        case "approved":
            let credential = try fields.decode(String.self, forKey: .credential)
            guard isIdentifier(credential, length: 32) else { throw GuestProtocolError.screen }
            self = .approved(credential)
        case "screen":
            let revision = try fields.decode(Int.self, forKey: .revision)
            guard (0...Int(Int32.max)).contains(revision) else { throw GuestProtocolError.screen }
            self = .screen(try fields.decode(PlayerScreen.self, forKey: .screen), revision: revision)
        default:
            throw GuestProtocolError.screen
        }
    }
}

struct PlayerScreen: Decodable {
    let components: [Component]
    private enum Key: String, CodingKey { case schema, components }

    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: Key.self)
        guard try fields.decode(Int.self, forKey: .schema) == 1 else { throw GuestProtocolError.screen }
        let components = try fields.decode([Component].self, forKey: .components)
        guard (1...64).contains(components.count) else { throw GuestProtocolError.screen }
        self.components = components
    }

    enum Component: Decodable {
        case heading(String)
        case text(String)
        case die(Int)
        case score(label: String, value: Int)
        case button(label: String, action: String)

        private enum Key: String, CodingKey { case type, text, value, label, action }

        init(from decoder: Decoder) throws {
            let fields = try decoder.container(keyedBy: Key.self)
            func text(_ key: Key) throws -> String {
                let value = try fields.decode(String.self, forKey: key)
                guard (1...200).contains(value.utf16.count) else { throw GuestProtocolError.screen }
                return value
            }
            switch try fields.decode(String.self, forKey: .type) {
            case "heading": self = .heading(try text(.text))
            case "text": self = .text(try text(.text))
            case "die":
                let value = try fields.decode(Int.self, forKey: .value)
                guard (1...6).contains(value) else { throw GuestProtocolError.screen }
                self = .die(value)
            case "score":
                let value = try fields.decode(Int.self, forKey: .value)
                guard (-9_007_199_254_740_991...9_007_199_254_740_991).contains(value) else {
                    throw GuestProtocolError.screen
                }
                self = .score(label: try text(.label), value: value)
            case "button":
                let action = try fields.decode(String.self, forKey: .action)
                guard (1...48).contains(action.utf8.count), action.utf8.allSatisfy({
                    (97...122).contains($0) || (48...57).contains($0) || $0 == 45
                }) else { throw GuestProtocolError.screen }
                self = .button(label: try text(.label), action: action)
            default:
                throw GuestProtocolError.screen
            }
        }
    }
}
