import AVFoundation
import SwiftUI
import VisionKit

@main
struct HereplayApp: App {
    var body: some Scene {
        WindowGroup { GuestView() }
    }
}

private struct GuestView: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var guest = GuestSession()
    @State private var showScanner = false
    @State private var scanError: String?
    @State private var invitationText = ""

    private let paper = Color(red: 0.96, green: 0.95, blue: 0.91)
    private let green = Color(red: 0.19, green: 0.29, blue: 0.21)
    private let orange = Color(red: 0.80, green: 0.29, blue: 0.16)

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                HStack {
                    Text("here-play").font(.system(.title3, weight: .heavy))
                    Label("Guest", systemImage: "person.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color(red: 0.54, green: 0.24, blue: 0.16))
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(Color(red: 0.97, green: 0.90, blue: 0.86), in: Capsule())
                    Spacer()
                    if guest.canReconnect {
                        Button("Leave", role: .destructive) { guest.leave() }
                    }
                }
                Divider()
                content
            }
            .frame(maxWidth: 460)
            .padding(24)
            .frame(maxWidth: .infinity)
        }
        .background(paper.ignoresSafeArea())
        .foregroundStyle(green)
        .tint(green)
        .preferredColorScheme(.light)
        .sheet(isPresented: $showScanner) {
            NavigationStack {
                InvitationScanner { invitation in
                    showScanner = false
                    guest.join(invitation)
                } failed: {
                    showScanner = false
                    scanError = "The camera is unavailable. Paste an invitation to join."
                }
                .navigationTitle("Scan invitation")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { showScanner = false }
                    }
                }
            }
        }
        .onChange(of: scenePhase) { phase in
            if phase == .background { guest.suspend() }
        }
    }

    @ViewBuilder private var content: some View {
        switch guest.phase {
        case .ready:
            joinForm
        case .connecting:
            ProgressView("Verifying the host…").accessibilityIdentifier("connecting")
        case .pending(let code):
            VStack(alignment: .leading, spacing: 12) {
                Text("Waiting for host approval").font(.title2.bold())
                Text(code).font(.system(size: 46, weight: .bold, design: .monospaced))
                    .accessibilityIdentifier("approval-code")
                Text("Show this code to the host.")
            }
            .padding(24)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.white, in: RoundedRectangle(cornerRadius: 18))
        case .playing(let screen):
            if scenePhase == .active {
                VStack(alignment: .leading, spacing: 14) {
                    Label("Connected", systemImage: "checkmark.circle").font(.footnote.weight(.semibold))
                    ScreenView(screen: screen, action: guest.act)
                }
            }
        case .disconnected(let detail):
            Text(detail).font(.body)
            if guest.canReconnect {
                Button(action: guest.reconnect) {
                    Text("Reconnect").foregroundStyle(.white)
                }
                .buttonStyle(.borderedProminent)
            }
            joinForm
        }
    }

    private var joinForm: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Join a game").font(.system(.largeTitle, weight: .heavy))
            Text("Connect to the same Wi-Fi as the host. On a phone with mobile data, stay connected to the host’s hotspot.")
                .foregroundStyle(green.opacity(0.8))
            if DataScannerViewController.isSupported {
                Button { Task { await scan() } } label: {
                    Label("Scan invitation", systemImage: "qrcode.viewfinder")
                        .frame(maxWidth: .infinity)
                        .foregroundStyle(.white)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            if let scanError { Text(scanError).foregroundStyle(orange) }
            TextField("here-play invitation", text: $invitationText)
                .accessibilityIdentifier("invitation")
                .textFieldStyle(.roundedBorder)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.join)
                .onSubmit(join)
            Button(action: join) {
                Text("Join").foregroundStyle(.white)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .disabled(invitationText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            PasteButton(payloadType: String.self) { items in
                guard let invitation = items.first else { return }
                invitationText = ""
                guest.join(invitation)
            }
            .accessibilityLabel("Paste invitation")
        }
    }

    private func join() {
        let text = invitationText
        invitationText = ""
        guest.join(text)
    }

    private func scan() async {
        scanError = nil
        let authorized = await AVCaptureDevice.requestAccess(for: .video)
        if authorized && DataScannerViewController.isAvailable {
            showScanner = true
        } else {
            scanError = "Allow camera access in Settings or paste an invitation to join."
        }
    }
}

private struct ScreenView: View {
    let screen: PlayerScreen
    let action: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ForEach(Array(screen.components.enumerated()), id: \.offset) { _, component in
                switch component {
                case .heading(let text):
                    Text(verbatim: text).font(.largeTitle.weight(.heavy)).accessibilityAddTraits(.isHeader)
                case .text(let text):
                    Text(verbatim: text)
                case .die(let value):
                    Image(systemName: "die.face.\(value).fill")
                        .font(.system(size: 54))
                        .accessibilityLabel("Rolled \(value)")
                case .score(let label, let value):
                    HStack {
                        Text(verbatim: label)
                        Spacer()
                        Text(value, format: .number).monospacedDigit().fontWeight(.bold)
                    }
                case .button(let label, let id):
                    Button { action(id) } label: {
                        Text(verbatim: label).frame(maxWidth: .infinity).foregroundStyle(.white)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.large)
                }
            }
        }
        .padding(24)
        .background(.white, in: RoundedRectangle(cornerRadius: 18))
    }
}
